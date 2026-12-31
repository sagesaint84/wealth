"""Synthetic desktop and mobile history workspace layout."""
import base64
import os
from pathlib import Path

import pytest

from tests.test_account_reorder_runtime import chrome_preview
from tests.test_home_three_tabs_chrome import BOOT, choose, wait_for
from tests.test_static_transport_chrome import transport_server


@pytest.mark.parametrize("width,height", [(1920, 1200), (1280, 900), (412, 900), (750, 900)])
def test_history_workspace_uses_available_screen(chrome_preview, width, height):
    call, evaluate, _ = chrome_preview
    call("Page.addScriptToEvaluateOnNewDocument", {"source": BOOT.replace("return nativeFetch.apply(this,arguments);", """if(path==='/api/asset-records')return Promise.resolve(response({records:[{date:'2026-10-01',owner:'모두',total_value_krw:1234567,day_profit_krw:1},{date:'2026-10-02',owner:'모두',total_value_krw:1250000,day_profit_krw:23433}]}));return nativeFetch.apply(this,arguments);""")})
    call("Emulation.setDeviceMetricsOverride", {
        "width": width, "height": height, "deviceScaleFactor": 1, "mobile": width < 500,
    })
    with transport_server(True) as port:
        call("Page.navigate", {"url": f"http://127.0.0.1:{port}/#home"})
        wait_for(evaluate, '!!window.WealthUnifiedTimeseries && !!document.querySelector("#wealthHistoryPlot")')
        choose(evaluate, "history")
        wait_for(evaluate, 'document.querySelector("#wealthHistoryPlot .wealth-unified-chart-shell svg")')
        for view in ("home", "stock"):
            if view == "stock":
                evaluate('location.hash="invest"')
                wait_for(evaluate, 'document.querySelector(\'[data-invest="records"]\')')
                evaluate('document.querySelector(\'[data-invest="records"]\').click()')
                wait_for(evaluate, 'document.querySelector("#assetChart .wealth-unified-chart-shell svg")')
            geometry = evaluate("""(()=>{
              const shell=document.querySelector('.shell');
              const chart=document.querySelector(LOCATION+' .wealth-unified-chart');
              const r=chart.getBoundingClientRect();
              return {shell:shell.getBoundingClientRect().width,chart:r.height,
                scroll:document.documentElement.scrollWidth};
            })()""".replace("LOCATION", repr("#wealthHistoryPlot" if view == "home" else "#assetChart")))
            assert geometry["scroll"] <= width + 1, geometry
            if width > 1720:
                assert 1700 <= geometry["shell"] <= 1721 and geometry["chart"] > 500, geometry
            if width < 800:
                assert geometry["chart"] <= 293, geometry
            if os.environ.get("WEALTH_HISTORY_LAYOUT_PNG"):
                out = Path(os.environ["WEALTH_HISTORY_LAYOUT_PNG"])
                out.mkdir(parents=True, exist_ok=True)
                data = call("Page.captureScreenshot", {"format": "png"})["data"]
                (out / f"{view}-{width}.png").write_bytes(base64.b64decode(data))
