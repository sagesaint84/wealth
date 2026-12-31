"""Actual Chromium UI, invented balances and intercepted rebalancing APIs only."""
import json

import pytest

from tests.test_account_reorder_runtime import chrome_preview
from tests.test_home_three_tabs_chrome import BOOT, wait_for


REBALANCE_BOOT = r'''
window.__rb={requests:[],stale:false};
window.__rbAccount={id:'rb-a',name:'연금저축 A',broker:'예시',owner:'아빠',cash_krw:0,cash_usd:0};
window.__rbRows=[{id:'one',account_id:'rb-a',name:'1번',quantity:70,current_price:10000,price_krw:10000,market_value_krw:700000,currency:'KRW'},
 {id:'two',account_id:'rb-a',name:'2번',quantity:30,current_price:10000,price_krw:10000,market_value_krw:300000,currency:'KRW'}];
window.__costConfig={revision:0,accounts:{},holdings:{}};
window.__rbConfigs={};
const previousRbFetch=window.fetch;
window.fetch=async function(url,options={}){
 const path=new URL(String(url),location.href).pathname;
 if(path==='/api/trading-costs'){
   if(options.method==='POST'){__costConfig=JSON.parse(options.body);__costConfig.revision++;}
   return Response.json(__costConfig);
 }
 if(!path.startsWith('/api/rebalancing/'))return previousRbFetch.apply(this,arguments);
 const payload=options.body?JSON.parse(options.body):null;
 __rb.requests.push({path,payload});
 if(path.endsWith('/rb-a'))return Response.json({account:__rbAccount,holdings:__rbRows,cash_krw:'0',
   config:__rbConfigs['rb-a'] || {revision:0,targets:[{holding_id:'one',weight:60},{holding_id:'two',weight:40}]},snapshot_at:'2026-12-21T00:00:00Z',snapshot_token:'synthetic'});
 if(path.endsWith('/targets')){const config={revision:1,targets:payload.targets,deposit:payload.deposit};__rbConfigs[payload.account_id]=config;return Response.json(config);}
 if(path.endsWith('/calculate')){
   if(__rb.stale)return Response.json({detail:'잔고·가격이 변경됐습니다. 다시 불러온 뒤 계산하세요.'},{status:409});
   const deposit=Number(payload.deposit),after=deposit===200000?[72,48]:deposit===100000?[66,44]:[60,40];
   const total=1000000+deposit,sell=Math.max(0,70-after[0])*10000;
   return Response.json({mode:sell?'sell_buy':'buy_only',target_reached:true,selection_reason:'합성 계산 결과',
    rows:__rbRows.map((h,i)=>({name:h.name,before_quantity:h.quantity,after_quantity:after[i],
      buy_quantity:Math.max(0,after[i]-h.quantity),sell_quantity:Math.max(0,h.quantity-after[i]),
      trade_amount:Math.abs(after[i]-h.quantity)*10000,before_weight:h.quantity,
      after_weight:after[i]*10000/total*100,target_weight:i===0?60:40})),
    before_total:1000000,after_total:total,sell_amount:sell,buy_amount:deposit+sell,remaining_cash:0,estimated_cost:0,warnings:["verbose-warning-fixture"]});
 }
 throw Error('Unexpected rebalancing preview request');
};
'''


@pytest.mark.parametrize('width',[412,750])
def test_mobile_holdings_do_not_cover_rebalancing(chrome_preview,width):
    call,evaluate,port=chrome_preview
    call('Page.addScriptToEvaluateOnNewDocument',{'source':BOOT+REBALANCE_BOOT})
    call('Emulation.setDeviceMetricsOverride',{'width':width,'height':900,'deviceScaleFactor':1,'mobile':True})
    call('Page.navigate',{'url':f'http://127.0.0.1:{port}/#invest'})
    wait_for(evaluate,'!!document.querySelector("[data-invest=holdings]") && !!window.__planning && !!window.WealthStartup?.canRead() && typeof dashboard!=="undefined" && !!dashboard')
    evaluate("""(()=>{const rows=Array.from({length:8},(_,i)=>({...__rbRows[i%2],id:'row-'+i,name:'종목 '+i,
      code:String(100000+i),market:'KRX',owner:'아빠',account_name:'예시 연금계좌'}));
      window.dispatchEvent(new CustomEvent('wealth:portfolio',{detail:{accounts:[__rbAccount],holdings:rows,owner:'아빠',fxRates:{USD:1400}}}));
      document.querySelector('[data-invest=holdings]').click();
      dashboard.accounts=[__rbAccount];const select=document.querySelector('#holdingAccount');
      select.add(new Option('예시 연금계좌','rb-a'));select.value='rb-a';select.dispatchEvent(new Event('change',{bubbles:true}));
      renderHoldings({accounts:[__rbAccount],holdings:rows},true);})()""")
    wait_for(evaluate,'document.querySelectorAll("#holdingsBody tr").length===8 && !document.querySelector("#rebalancingPanel fieldset").disabled')
    assert evaluate("""(()=>{const cards=[...document.querySelectorAll('#holdingsBody tr')],panel=document.querySelector('#rebalancingPanel');
      return cards.at(-1).getBoundingClientRect().bottom <= panel.getBoundingClientRect().top;})()""")
    evaluate("document.querySelector('#rebalancingPanel .wealth-money-editor').scrollIntoView({block:'center'})")
    assert evaluate("""(()=>{const e=document.querySelector('#rebalancingPanel .wealth-money-editor'),r=e.getBoundingClientRect();
      return e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));})()""")


@pytest.mark.parametrize('width',[412,750,1280])
@pytest.mark.parametrize('deposit,quantities',[(0,[10,10]),(100000,[4,14]),(200000,[2,18])])
def test_single_tab_auto_plan_and_input_invalidation(chrome_preview,width,deposit,quantities):
    call,evaluate,port=chrome_preview
    call('Page.addScriptToEvaluateOnNewDocument',{'source':BOOT+REBALANCE_BOOT})
    call('Emulation.setDeviceMetricsOverride',{'width':width,'height':1000,'deviceScaleFactor':1,'mobile':width<750})
    call('Page.navigate',{'url':f'http://127.0.0.1:{port}/#invest'})
    wait_for(evaluate,'!!document.querySelector("[data-invest=holdings]") && !!window.__planning && typeof dashboard!=="undefined" && !!dashboard')
    evaluate("window.dispatchEvent(new CustomEvent('wealth:portfolio',{detail:{accounts:[__rbAccount],holdings:__rbRows,owner:'아빠',fxRates:{USD:1400}}}))")
    evaluate('document.querySelector("[data-invest=holdings]").click()')
    evaluate("""(()=>{dashboard.accounts=[__rbAccount];const select=document.querySelector('#holdingAccount');
      select.add(new Option('예시 연금계좌','rb-a'));select.value='rb-a';
      select.dispatchEvent(new Event('change',{bubbles:true}));})()""")
    wait_for(evaluate,'document.querySelectorAll("#rebalancingPanel [data-weight]").length===2 && !document.querySelector("#rebalancingPanel fieldset").disabled')
    wait_for(evaluate, "!!document.querySelector('#rebalancingPanel .wealth-money-editor')")
    evaluate("document.querySelector('#rebalancingPanel .wealth-money-editor').scrollIntoView({block:'center'})")
    assert evaluate("""(()=>{const e=document.querySelector('#rebalancingPanel .wealth-money-editor'),r=e.getBoundingClientRect();
      return r.width>0 && r.height>0 && e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));})()""")
    if width <= 520:
        assert evaluate("""(()=>{const deposit=document.querySelector('.wealth-rb-deposit'),
          summary=deposit.parentElement,editor=deposit.querySelector('.wealth-money-editor');
          return deposit.getBoundingClientRect().top < summary.firstElementChild.getBoundingClientRect().top
            && editor.getBoundingClientRect().height >= 44
            && editor.getBoundingClientRect().bottom < document.querySelector('.wealth-nav').getBoundingClientRect().top;
        })()"""), evaluate("""JSON.stringify({deposit:document.querySelector('.wealth-rb-deposit').getBoundingClientRect().toJSON(),
          first:document.querySelector('.wealth-rb-summary > div').getBoundingClientRect().toJSON(),
          editor:document.querySelector('.wealth-rb-deposit .wealth-money-editor').getBoundingClientRect().toJSON(),
          nav:document.querySelector('.wealth-nav').getBoundingClientRect().toJSON(),width:innerWidth})""")
    assert evaluate("document.querySelector('#rebalancingPanel [data-rb=account-label]').textContent === document.querySelector('#holdingAccount').selectedOptions[0].textContent.trim()")
    assert not evaluate("document.querySelector('#rebalancingPanel [data-rb=account-label]').hidden")
    evaluate(f"""(()=>{{const form=document.querySelector('#rebalancingPanel form');
      form.elements.deposit.value={json.dumps(str(deposit))};
      form.elements.deposit.dispatchEvent(new Event('input',{{bubbles:true}}));
      form.requestSubmit();}})()""")
    wait_for(evaluate,'!document.querySelector("#rebalancingPanel [data-rb=result]").hidden')
    text=evaluate('document.querySelector("#rebalancingPanel [data-rb=result]").textContent')
    for quantity in quantities:assert str(quantity)+'주' in text
    assert 'verbose-warning-fixture' not in text
    assert '모의 계산' not in text
    assert evaluate("document.querySelector('#rebalancingPanel [data-rb=total]').hidden")
    evaluate("(()=>{const e=document.querySelector('#rebalancingPanel [data-weight]');e.value='20';e.dispatchEvent(new Event('input',{bubbles:true}));})()")
    assert not evaluate("document.querySelector('#rebalancingPanel [data-rb=total]').hidden")

    assert evaluate('__rb.requests.filter(r=>r.path.endsWith("/calculate")).at(-1).payload.deposit')==str(deposit)
    assert evaluate('document.documentElement.scrollWidth<=innerWidth+1')
    assert evaluate('__tabs.errors')==[]
    assert evaluate('document.querySelectorAll("#rebalancingPanel input[type=checkbox]").length')==0
    assert not evaluate('document.querySelector("#rebalancingPanel").textContent.includes("조회 시각")')
    assert evaluate("[...document.querySelectorAll('#rebalancingPanel input[type=number]')].every(input=>input.matches('.wealth-ui-input[data-ui=input]'))")
    assert evaluate("getComputedStyle(document.querySelector('#rebalancingPanel input[name=deposit]')).backgroundColor===getComputedStyle(document.querySelector('#holdingAccount')).backgroundColor")
    assert evaluate("!!document.querySelector('#rebalancingPanel [data-rb=costs]')")
    assert evaluate('__rb.requests.filter(r=>r.path.endsWith("/calculate")).at(-1).payload.use_saved_costs===true')
    evaluate("document.querySelector('#rebalancingPanel [data-weight]').dispatchEvent(new Event('input',{bubbles:true}))")
    assert evaluate('document.querySelector("#rebalancingPanel [data-rb=result]").hidden')

def test_saved_deposit_restores_on_reload(chrome_preview):
    call,evaluate,port=chrome_preview
    call('Page.addScriptToEvaluateOnNewDocument',{'source':BOOT+REBALANCE_BOOT})
    call('Page.navigate',{'url':f'http://127.0.0.1:{port}/#invest'})
    wait_for(evaluate,'!!document.querySelector("[data-invest=holdings]") && typeof dashboard!=="undefined" && !!dashboard')
    evaluate("window.dispatchEvent(new CustomEvent('wealth:portfolio',{detail:{accounts:[__rbAccount],holdings:__rbRows,owner:'아빠',fxRates:{USD:1400}}}))")
    evaluate('document.querySelector("[data-invest=holdings]").click()')
    evaluate("""(()=>{dashboard.accounts=[__rbAccount];const select=document.querySelector('#holdingAccount');
      select.add(new Option('예시 연금계좌','rb-a'));select.value='rb-a';select.dispatchEvent(new Event('change',{bubbles:true}));})()""")
    wait_for(evaluate,'document.querySelectorAll("#rebalancingPanel [data-weight]").length===2 && !document.querySelector("#rebalancingPanel fieldset").disabled')
    evaluate("""(()=>{const e=document.querySelector('#rbDeposit');e.value='20000000';
      e.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#rebalancingPanel [data-rb=save]').click();})()""")
    wait_for(evaluate,"__rbConfigs['rb-a']?.deposit==='20000000' && !document.querySelector('#rebalancingPanel fieldset').disabled")
    evaluate("document.querySelector('#rebalancingPanel [data-rb=reload]').click()")
    wait_for(evaluate,"document.querySelector('#rbDeposit').value==='20000000' && !document.querySelector('#rebalancingPanel fieldset').disabled")
    assert evaluate("document.querySelector('#rebalancingPanel [data-rb=grand]').textContent.includes('21,000,000')")
