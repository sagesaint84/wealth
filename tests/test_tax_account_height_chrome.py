"""Tax account list uses the available desktop viewport without shrinking cards."""
import base64
import os
from pathlib import Path

import pytest

from tests.test_account_reorder_runtime import chrome_preview, wait_for
from tests.test_defaults_interest_chrome import prepare
from tests.test_workflow_ux_chrome import FRAMES


@pytest.mark.parametrize('width,height', [(1280, 1080), (390, 844)])
def test_tax_account_list_uses_available_height(chrome_preview, width, height):
    call, evaluate = prepare(chrome_preview, width)
    call('Emulation.setDeviceMetricsOverride', {
        'width': width, 'height': height, 'deviceScaleFactor': 1, 'mobile': width < 500
    })
    evaluate(r"""(()=>{
      currentOwner='모두';
      const accounts=['isa','irp','pension_savings'].map((type,i)=>({
        id:'sample-'+i,name:'예시 계좌 '+i,broker:'예시증권',owner:'모두',
        account_type:type,cash_krw:1000,cash_usd:0
      }));
      dashboard.accounts.push(...accounts);
      rawDashboard.holdings=accounts.map((a,i)=>({id:'sample-h'+i,account_id:a.id,
        name:'예시 종목 '+i,code:'DEMO'+i,currency:'KRW',quantity:1,
        current_price:1100,avg_price:1000,market_value_krw:1100,cost_value_krw:1000,
        profit_krw:100,owner:'모두'}));
      dashboard.holdings=rawDashboard.holdings;
      location.hash='invest';window.dispatchEvent(new Event('hashchange'));
      document.querySelector('[data-invest=tax_accounts]').click();
      renderTaxAccountHoldings('모두');
      document.querySelector('[data-tax-filter=all]').click();
    })()""")
    wait_for(evaluate, "document.querySelectorAll('.tax-card').length>=7")
    evaluate(FRAMES)
    geometry = evaluate("""(()=>{
      const list=document.querySelector('#recordsPanel .record-list');
      const card=list.querySelector('.tax-card');
      return {max:getComputedStyle(list).maxHeight, height:list.clientHeight,
        cardShrink:getComputedStyle(card).flexShrink, width:innerWidth};
    })()""")
    assert geometry['cardShrink'] == '0'
    if width > 1100:
        assert geometry['height'] >= 600
    else:
        assert geometry['max'] == 'none'
    if width == 1280 and os.environ.get('WEALTH_TAX_SCREENSHOT'):
        Path(os.environ['WEALTH_TAX_SCREENSHOT']).write_bytes(
            base64.b64decode(call('Page.captureScreenshot', {'format':'png'})['data']))
