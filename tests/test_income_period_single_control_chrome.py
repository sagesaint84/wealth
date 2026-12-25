"""Income charts expose the shared period selector only."""
import base64
import os
from pathlib import Path

import pytest

from tests.test_account_reorder_runtime import chrome_preview
from tests.test_home_three_tabs_chrome import BOOT, wait_for
from tests.test_static_transport_chrome import transport_server


@pytest.mark.parametrize('width', [1280, 390])
def test_income_period_controls_are_not_duplicated(chrome_preview, width):
    call, evaluate, _ = chrome_preview
    call('Emulation.setDeviceMetricsOverride', {
        'width': width, 'height': 900, 'deviceScaleFactor': 1, 'mobile': width < 500
    })
    call('Page.addScriptToEvaluateOnNewDocument', {'source': BOOT})
    with transport_server(True) as port:
        call('Page.navigate', {'url': f'http://127.0.0.1:{port}/#income'})
        wait_for(evaluate, 'typeof window.setIncomeTab==="function" && !!window.WealthDateScope?.get("pnl") && !document.querySelector("[data-wealth-page=income]").hidden')
        for kind in ('pnl', 'dividend'):
            evaluate(f'window.setIncomeTab("{kind}")')
            wait_for(evaluate, f'document.querySelector("#incomeTabs [data-income={kind}]").classList.contains("active")')
            wait_for(evaluate, f'document.querySelector("[data-date-scope={kind}] .wealth-period-source")')
            evaluate('document.querySelector("#wealthPeriodHeader button:nth-child(2)").click()')
            wait_for(evaluate, f'WealthDateScope.get("{kind}").mode==="1W"')
            assert evaluate(f"""(()=>{{
              const header=document.querySelector('#wealthPeriodHeader');
              const secondary=document.querySelector('.wealth-unified-periods[data-kind="{kind}"]');
              return !!header.getClientRects().length && (!secondary || getComputedStyle(secondary).display==='none');
            }})()""")
            assert evaluate('document.querySelector("#wealthPeriodHeader button[aria-pressed=true]").textContent') == '주간'
            if width == 1280 and os.environ.get('WEALTH_PERIOD_SCREENSHOT'):
                Path(os.environ['WEALTH_PERIOD_SCREENSHOT']).joinpath(kind+'.png').write_bytes(
                    base64.b64decode(call('Page.captureScreenshot', {'format':'png'})['data']))
        assert not evaluate('__tabs.errors')
