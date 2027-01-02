import base64
import os
from pathlib import Path
import pytest
from tests.test_account_reorder_runtime import chrome_preview, wait_for


@pytest.mark.parametrize('width', [412, 1280])
def test_deposit_mockup(chrome_preview, width):
    call, evaluate, port = chrome_preview
    call('Emulation.setDeviceMetricsOverride', {'width':width,'height':900,'deviceScaleFactor':1,'mobile':width<500})
    call('Page.navigate', {'url':f'http://127.0.0.1:{port}/'})
    wait_for(evaluate, '!!window.WealthTaxProjection')
    result = evaluate("""(() => {
      document.body.innerHTML='<main id="mock" style="max-width:1050px;margin:auto;padding:12px"></main>';
      WealthTaxProjection.mount(document.querySelector('#mock'),[
        {id:'1',name:'아빠 · ISA',owner:'아빠',kind:'isa',balance:60000000},
        {id:'2',name:'엄마 · ISA',owner:'엄마',kind:'isa',balance:60000000},
        {id:'3',name:'아빠 · 연금저축',owner:'아빠',kind:'pension_savings',deductible:true,balance:45000000,annualDeposit:6000000},
        {id:'4',name:'엄마 · IRP',owner:'엄마',kind:'irp',deductible:true,balance:30000000,annualDeposit:3000000}]);
      document.querySelectorAll('[data-account-id]').forEach(x=>{if(!x.checked)x.click()});
      document.querySelectorAll('[data-owner-age]').forEach(x=>{x.value=x.dataset.ownerAge==='아빠'?52:50;x.dispatchEvent(new Event('change'))});
      return {ages:document.querySelectorAll('[data-owner-age]').length, deposits:document.querySelectorAll('[data-deposit-id]').length};
    })()""")
    assert result == {'ages':2,'deposits':4}
    if os.environ.get('WEALTH_SAVE_DEPOSIT_MOCKUP') == '1':
        evaluate('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))')
        folder=Path('docs/mockups/tax-account-deposits')
        folder.mkdir(parents=True,exist_ok=True)
        metrics=call('Page.getLayoutMetrics')['cssContentSize']
        shot=call('Page.captureScreenshot',{'format':'png','captureBeyondViewport':True,'clip':{'x':0,'y':0,'width':width,'height':min(metrics['height'],2000),'scale':1}})
        (folder/f'deposits-{width}.png').write_bytes(base64.b64decode(shot['data']))
