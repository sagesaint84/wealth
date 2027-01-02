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
    assert abs(timing['annual']['ordinary'] - 1084600) < 0.01
    assert timing['monthly']['gross'] == 0
    deposit_pause = evaluate("""(() => {
      const points=WealthTaxProjection.project({balance:100,annual:100,contributionMode:'annual',
        contributionEndYear:2,rate:0,years:5,kind:'isa',taxRate:0,exemption:0,
        ordinaryRate:0,withdrawalStartYear:4,withdrawalAmount:50,withdrawalMode:'annual'});
      return points.map(point => point.gross);
    })()""")
    assert deposit_pause == [100, 200, 300, 300, 250, 200]
    monthly_pause = evaluate("""(() => {
      const points=WealthTaxProjection.project({balance:0,monthly:10,contributionMode:'monthly',
        contributionEndYear:1,rate:0,years:3,kind:'isa',taxRate:0,exemption:0,ordinaryRate:0});
      return points.map(point => point.gross);
    })()""")
    assert monthly_pause == [0, 120, 120, 120]
    axis = evaluate("""(() => [...document.querySelectorAll('.wealth-projection-axis text')].map(x => x.textContent))()""")
    assert len(axis) >= 4 and axis[0] == '0원' and all(label.endswith(('원', '만', '억', '조')) for label in axis)
    assert evaluate("""(() => {
      const mode=document.querySelector('[data-contribution-mode]');
      const annual=!!document.querySelector('[data-field=annual]');
      mode.value='monthly'; mode.dispatchEvent(new Event('change'));
      const monthly=!!document.querySelector('[data-field=monthly]');
      const next=document.querySelector('[data-contribution-mode]');
      next.value='annual'; next.dispatchEvent(new Event('change'));
      return annual && monthly && !!document.querySelector('[data-field=annual]');
    })()""")
    assert result['p']['net'] > result['p']['ordinary']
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
    evaluate("""(() => {const s=document.querySelector('.wealth-projection select');s.value='demo';s.dispatchEvent(new Event('change'));document.querySelector('[data-rb-changed]').click();})()""")
