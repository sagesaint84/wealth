import base64
import os
from pathlib import Path
import pytest
from tests.test_account_reorder_runtime import chrome_preview, wait_for

@pytest.mark.parametrize('width', [412, 750, 1280])
def test_projection_and_allocation_preview(chrome_preview, width):
    call, evaluate, port = chrome_preview
    call('Emulation.setDeviceMetricsOverride', {'width':width,'height':900,'deviceScaleFactor':1,'mobile':width<500})
    call('Page.navigate', {'url':f'http://127.0.0.1:{port}/'})
    wait_for(evaluate, "!!window.WealthTaxProjection && !!window.WealthRebalancingAllocation")
    result = evaluate("""(() => {
      const p=WealthTaxProjection.project({balance:10000000,monthly:100000,rate:7,years:15,kind:'pension_savings',taxRate:5.5,taxableBase:10000000,contributionShare:100,exemption:0,ordinaryRate:15.4});
      const i=WealthTaxProjection.project({balance:10000000,monthly:0,rate:0,years:2,kind:'isa',taxRate:9.9,taxableBase:0,contributionShare:0,exemption:2000000,ordinaryRate:15.4});
      document.body.innerHTML='<main id="preview" style="max-width:900px;margin:auto;padding:12px"></main>';
      const host=document.querySelector('#preview');
      WealthTaxProjection.mount(host,[{id:'demo',name:'예시 연금저축',kind:'pension_savings',deductible:true,balance:30000000},{id:'isa',name:'예시 ISA',kind:'isa',deductible:false,balance:20000000}]);
      const section=document.createElement('div');host.append(section);
      WealthRebalancingResultView.render(section,{mode:'buy_only',rows:[{name:'예시 ETF A',before_weight:60,after_weight:65,target_weight:65,before_quantity:60,after_quantity:65,buy_quantity:5,sell_quantity:0,trade_amount:50000}],cash_before_weight:40,cash_after_weight:35,cash_target_weight:35,sell_amount:0,buy_amount:50000,estimated_cost:0,remaining_cash:350000,target_reached:true});
      return {p:p[15],i:i[2],width:document.documentElement.scrollWidth,inner:innerWidth};
    })()""")
    timing = evaluate("""(() => {
      const base={balance:0,annual:1000000,monthly:0,rate:10,years:1,kind:'isa',taxRate:9.9,taxableBase:0,contributionShare:0,exemption:2000000,ordinaryRate:15.4};
      const annual=WealthTaxProjection.project({...base,contributionMode:'annual'})[1];
      const monthly=WealthTaxProjection.project({...base,contributionMode:'monthly'})[1];
      return {annual,monthly};
    })()""")
    assert abs(timing['annual']['gross'] - 1100000) < 0.01
    assert abs(timing['annual']['ordinary'] - 1100000) < 0.01
    assert timing['annual']['ordinaryTaxPaid'] == 0
    assert timing['monthly']['gross'] == 0
    deposit_pause = evaluate("""(() => {
      const points=WealthTaxProjection.project({balance:100,annual:100,contributionMode:'annual',
        contributionEndYear:2,rate:0,years:5,kind:'isa',taxRate:0,exemption:0,
        ordinaryRate:0,withdrawalStartYear:4,withdrawalAmount:50,withdrawalMode:'annual'});
      return points.map(point => point.gross);
    })()""")
    assert deposit_pause == pytest.approx([100, 200, 300, 300, 250, 200])
    monthly_pause = evaluate("""(() => {
      const points=WealthTaxProjection.project({balance:0,monthly:10,contributionMode:'monthly',
        contributionEndYear:1,rate:0,years:3,kind:'isa',taxRate:0,exemption:0,ordinaryRate:0});
      return points.map(point => point.gross);
    })()""")
    assert monthly_pause == [0, 120, 120, 120]
    withdrawal_years = evaluate("""(() => {
      const points=WealthTaxProjection.project({balance:100000000,annual:100000000,
        contributionMode:'annual',contributionEndYear:10,rate:7,years:40,kind:'isa',
        taxRate:9.9,exemption:2000000,ordinaryRate:15.4,
        withdrawalStartYear:20,withdrawalAmount:150000000,withdrawalMode:'monthly'});
      return {year21:points[21].gross,year40:points[40].gross,withdrawn:points[40].withdrawn};
    })()""")
    assert withdrawal_years['year21'] == 0 and withdrawal_years['year40'] == 0
    assert withdrawal_years['withdrawn'] > 150000000 * 12
    pooled = evaluate("""(() => {
      const base={rate:0,years:3,kind:'isa',taxRate:0,exemption:0,ordinaryRate:0,
        contributionEndYear:0,withdrawalMode:'monthly',withdrawalAmount:0,withdrawalStartYear:0};
      const result=WealthTaxProjection.projectPool([
        {...base,id:'first',balance:50,withdrawalAmount:100,withdrawalStartYear:1},
        {...base,id:'second',balance:200}
      ],3);
      return {depletedAt:result.depletedAt,unmet:result.unmetWithdrawal,
        first:result.accounts[0].points[1],second:result.accounts[1].points[1]};
    })()""")
    assert pooled['depletedAt'] == {'year': 1, 'month': 3}
    assert pooled['first']['gross'] == 0 and pooled['second']['gross'] == 0
    assert pooled['first']['withdrawn'] == 50 and pooled['second']['withdrawn'] == 200
    assert pooled['unmet'] == pytest.approx(3350)
    axis = evaluate("""(() => [...document.querySelectorAll('.wealth-projection-axis text')].map(x => x.textContent))()""")
    assert len(axis) >= 3 and axis[0] == '0원' and all(label.endswith(('원', '만', '억', '조')) for label in axis)
    assert evaluate("""(() => {
      const mode=document.querySelector('[data-contribution-mode]');
      const annual=!!document.querySelector('[data-field=annual]');
      mode.value='monthly'; mode.dispatchEvent(new Event('change'));
      const monthly=!!document.querySelector('[data-field=monthly]');
      const next=document.querySelector('[data-contribution-mode]');
      next.value='annual'; next.dispatchEvent(new Event('change'));
      return annual && monthly && !!document.querySelector('[data-field=annual]');
    })()""")
    assert abs(result['p']['net'] - result['p']['ordinary']) < 0.01
    assert result['i']['net'] == 10000000
    assert result['width'] <= result['inner']
    assert evaluate("""(() => {const s=document.querySelector('.wealth-projection select');s.value='isa';s.dispatchEvent(new Event('change'));return !!document.querySelector('[data-field=exemption]');})()""")
    assert evaluate("""(() => {const c=document.querySelector('[data-rb-changed]');c.checked=true;c.dispatchEvent(new Event('change'));return [...document.querySelectorAll('[data-delta]')].every(x=>!x.hidden);})()""")
    interaction = evaluate("""(() => {
      const second=document.querySelector('[data-account-id="isa"]');
      second.click();
      const rows=document.querySelectorAll('.wealth-projection-account-results > div');
      const selector=document.querySelector('[data-field="account"]');
      selector.value='isa';selector.dispatchEvent(new Event('change'));
      const start=document.querySelector('[data-field="withdrawalStartYear"]');
      start.value='2';start.dispatchEvent(new Event('change'));
      const amount=document.querySelector('[data-field="withdrawalAmount"]');
      amount.value='1000000';amount.dispatchEvent(new Event('change'));
      const before=WealthTaxProjection.project({balance:20000000,annual:0,rate:7,years:15,kind:'isa',
        taxRate:9.9,exemption:2000000,ordinaryRate:15.4})[15].net;
      const after=WealthTaxProjection.project({balance:20000000,annual:0,rate:7,years:15,kind:'isa',
        taxRate:9.9,exemption:2000000,ordinaryRate:15.4,withdrawalStartYear:2,
        withdrawalAmount:1000000,withdrawalMode:'annual'})[15];
      const svg=document.querySelector('.wealth-projection svg');
      const point=svg.createSVGPoint();point.x=335;point.y=100;
      const client=point.matrixTransform(svg.getScreenCTM());
      svg.dispatchEvent(new PointerEvent('pointermove',{clientX:client.x,clientY:client.y,bubbles:true}));
      return {rows:rows.length,before,after:after.net,withdrawn:after.withdrawn,
        year:Number(document.querySelector('.wealth-projection-year input').value)};
    })()""")
    assert interaction['rows'] == 2 and interaction['after'] < interaction['before'] and interaction['withdrawn'] > 0 and interaction['year'] == 8, interaction
    assert evaluate("""(() => {
      const end=document.querySelector('[data-field="contributionEndYear"]');
      end.value='5';end.dispatchEvent(new Event('change'));
      const selector=document.querySelector('[data-field="account"]');
      selector.value='demo';selector.dispatchEvent(new Event('change'));
      selector.value='isa';selector.dispatchEvent(new Event('change'));
      return document.querySelector('[data-field="contributionEndYear"]').value === '5';
    })()""")
    if os.environ.get('WEALTH_SAVE_PROJECTION_PREVIEWS') == '1':
        evaluate("""(() => {
          const set=(name,value) => {const input=document.querySelector('[data-field="'+name+'"]');input.value=value;input.dispatchEvent(new Event('change'));};
          set('annual','1000000');set('withdrawalStartYear','10');
          set('withdrawalAmount','1000000');
        })()""")
        assert evaluate("document.querySelector('[data-field=annual]').value") == '1000000'
        evaluate("new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))")
        folder=Path('docs/mockups/tax-projection-deposit-period')
        folder.mkdir(parents=True,exist_ok=True)
        metrics=call('Page.getLayoutMetrics')['cssContentSize']
        shot=call('Page.captureScreenshot',{'format':'png','captureBeyondViewport':True,'clip':{'x':0,'y':0,'width':width,'height':min(metrics['height'],2400),'scale':1}})
        (folder/f'projection-{width}.png').write_bytes(base64.b64decode(shot['data']))
    scope = evaluate("""(() => {
      const slider=document.querySelector('.wealth-projection-year input');
      slider.value='15';slider.dispatchEvent(new Event('input'));
      const amount=() => document.querySelector('.wealth-projection-stats strong').textContent;
      const combined=amount();
      document.querySelector('[data-view-toggle]').click();
      const edited=amount();
      const label=document.querySelector('[data-view-label]').textContent;
      document.querySelector('[data-view-toggle]').click();
      return {combined,edited,label,restored:amount()};
    })()""")
    assert scope['combined'] != scope['edited'] and scope['combined'] == scope['restored']
    assert '예시 ISA 단독' in scope['label']
    if os.environ.get('WEALTH_SAVE_ACCOUNT_VIEW_PREVIEWS') == '1':
        evaluate("""(() => {
          const set=(name,value) => {const input=document.querySelector('[data-field="'+name+'"]');input.value=value;input.dispatchEvent(new Event('change'));};
          set('years','40');set('balance','60000000');set('annual','70000000');
          set('contributionEndYear','10');set('withdrawalStartYear','20');
          const mode=document.querySelector('[data-withdrawal-mode]');
          mode.value='monthly';mode.dispatchEvent(new Event('change'));
          set('withdrawalAmount','100000000');
        })()""")
        evaluate("new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))")
        folder=Path('docs/mockups/tax-projection-account-view')
        folder.mkdir(parents=True,exist_ok=True)
        metrics=call('Page.getLayoutMetrics')['cssContentSize']
        shot=call('Page.captureScreenshot',{'format':'png','captureBeyondViewport':True,'clip':{'x':0,'y':0,'width':width,'height':min(metrics['height'],2400),'scale':1}})
        (folder/f'combined-{width}.png').write_bytes(base64.b64decode(shot['data']))
        evaluate("document.querySelector('[data-view-toggle]').click()")
        assert evaluate("document.querySelector('.wealth-projection-stats strong').textContent") == '0원'
        evaluate("new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))")
        shot=call('Page.captureScreenshot',{'format':'png','captureBeyondViewport':True,'clip':{'x':0,'y':0,'width':width,'height':min(metrics['height'],2400),'scale':1}})
        (folder/f'account-{width}.png').write_bytes(base64.b64decode(shot['data']))
    pool_ui = evaluate("""(() => {
      const selector=document.querySelector('[data-field="account"]');
      selector.value='isa';selector.dispatchEvent(new Event('change'));
      const set=(name,value) => {const input=document.querySelector('[data-field="'+name+'"]');input.value=value;input.dispatchEvent(new Event('change'));};
      set('years','15');set('annual','0');set('withdrawalStartYear','2');
      const mode=document.querySelector('[data-withdrawal-mode]');
      mode.value='monthly';mode.dispatchEvent(new Event('change'));
      set('withdrawalAmount','100000000');
      const slider=document.querySelector('.wealth-projection-year input');
      slider.value='15';slider.dispatchEvent(new Event('input'));
      return {total:document.querySelector('.wealth-projection-stats strong').textContent,
        depleted:document.querySelector('[data-depletion]').textContent,
        accounts:[...document.querySelectorAll('.wealth-projection-account-results strong')].map(x=>x.textContent)};
    })()""")
    assert pool_ui['total'] == '0원' and '2년 1월' in pool_ui['depleted']
    assert pool_ui['accounts'] == ['0원', '0원']
    if os.environ.get('WEALTH_SAVE_POOL_PREVIEWS') == '1':
        evaluate("new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))")
        folder=Path('docs/mockups/tax-projection-pool-withdrawal')
        folder.mkdir(parents=True,exist_ok=True)
        metrics=call('Page.getLayoutMetrics')['cssContentSize']
        shot=call('Page.captureScreenshot',{'format':'png','captureBeyondViewport':True,'clip':{'x':0,'y':0,'width':width,'height':min(metrics['height'],2400),'scale':1}})
        (folder/f'pool-{width}.png').write_bytes(base64.b64decode(shot['data']))
    evaluate("""(() => {const s=document.querySelector('.wealth-projection select');s.value='demo';s.dispatchEvent(new Event('change'));document.querySelector('[data-rb-changed]').click();})()""")


def test_projection_owner_basis_and_realized_gain(chrome_preview):
    call, evaluate, port = chrome_preview
    call('Page.navigate', {'url':f'http://127.0.0.1:{port}/'})
    wait_for(evaluate, "!!window.WealthTaxProjection")
    result = evaluate("""(() => {
      const base={kind:'pension_savings',rate:0,years:2,balance:100000000,
        contributionEndYear:0,withdrawalStartYear:1,withdrawalMode:'annual',
        withdrawalAmount:8000000,taxRate:5.5,contributionShare:100,ordinaryRate:22};
      const same=WealthTaxProjection.projectPool([
        {...base,id:'dad1',owner:'아빠'}, {...base,id:'dad2',owner:'아빠'}],1);
      const split=WealthTaxProjection.projectPool([
        {...base,id:'dad',owner:'아빠'}, {...base,id:'mom',owner:'엄마'}],1);
      const freePoints=WealthTaxProjection.project({...base,balance:20000000,
        nonDeductedPrincipal:8000000,withdrawalAmount:8000000});
      const gain=WealthTaxProjection.project({...base,balance:100000000,
        rate:10,withdrawalStartYear:2,withdrawalAmount:10000000});
      return {sameTax:same.accounts.reduce((n,x)=>n+x.points[1].pensionTaxPaid,0),
        splitTax:split.accounts.reduce((n,x)=>n+x.points[1].pensionTaxPaid,0),
        free1:freePoints[1],free2:freePoints[2],gain1:gain[1], gain2:gain[2]};
    })()""")
    assert result['sameTax'] > result['splitTax']
    assert result['free1']['pensionTaxPaid'] == pytest.approx(0, abs=0.01)
    assert result['free1']['pensionFreeBasis'] == pytest.approx(0)
    assert result['free2']['pensionTaxPaid'] > 0
    assert result['gain1']['ordinaryTaxPaid'] == 0
    assert result['gain2']['ordinaryTaxPaid'] > 0
    assert result['gain2']['ordinaryWithdrawn'] > 10000000
    assert result['gain2']['ordinaryWithdrawn'] - result['gain2']['ordinaryTaxPaid'] == pytest.approx(10000000, abs=0.01)
    ages = evaluate("""(() => {
      const base={balance:100000000,rate:0,years:1,kind:'pension_savings',
        withdrawalStartYear:1,withdrawalMode:'annual',withdrawalAmount:10000000};
      return [60,70,80].map(age=>WealthTaxProjection.project({...base,age})[1].pensionTaxPaid);
    })()""")
    assert ages[0] > ages[1] > ages[2]
    rollover = evaluate("""(() => {
      const base={owner:'dad',rate:0,years:3,contributionEndYear:0};
      return WealthTaxProjection.projectPool([
        {...base,id:'isa',kind:'isa',balance:50000000,rollover:true,taxRate:9.9,exemption:2000000},
        {...base,id:'pension',kind:'pension_savings',balance:0}
      ],3).accounts.map(a=>a.points[3]);
    })()""")
    assert rollover[0]['gross'] == 0
    assert rollover[1]['gross'] == 50000000
    assert rollover[1]['pensionFreeBasis'] == 47000000
