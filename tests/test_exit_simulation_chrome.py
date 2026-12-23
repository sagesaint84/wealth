"""Synthetic exit calculator layout and quantity interaction."""
import base64
import os
from pathlib import Path

import pytest

from tests.test_account_reorder_runtime import chrome_preview
from tests.test_home_three_tabs_chrome import BOOT, wait_for
from tests.test_rebalancing_chrome import REBALANCE_BOOT


@pytest.mark.parametrize("width", [412, 750, 1280])
def test_exit_simulation_screen(chrome_preview, width):
    call, evaluate, port = chrome_preview
    source=BOOT+REBALANCE_BOOT+"""
__rbRows[0].avg_price=8000;__rbRows[1].avg_price=12000;
"""
    call("Page.addScriptToEvaluateOnNewDocument", {"source":source})
    call("Emulation.setDeviceMetricsOverride", {"width":width,"height":1000,"deviceScaleFactor":1,"mobile":width<500})
    call("Page.navigate", {"url":f"http://127.0.0.1:{port}/#invest"})
    wait_for(evaluate,'!!window.WealthExitSimulationController && !!document.querySelector("[data-invest=holdings]") && typeof dashboard!=="undefined" && !!dashboard')
    evaluate("""(()=>{
      window.dispatchEvent(new CustomEvent('wealth:portfolio',{detail:{accounts:[__rbAccount],holdings:__rbRows,owner:'아빠',fxRates:{USD:1400}}}));
      document.querySelector('[data-invest=holdings]').click();
      dashboard.accounts=[__rbAccount];const s=document.querySelector('#holdingAccount');
      s.add(new Option('예시 연금계좌','rb-a'));s.value='rb-a';s.dispatchEvent(new Event('change',{bubbles:true}));
    })()""")
    wait_for(evaluate,'document.querySelectorAll("#exitSimulationPanel [data-ex-qty]").length===2')
    evaluate("""(()=>{const inputs=document.querySelectorAll('#exitSimulationPanel [data-ex-qty]');
      inputs[0].value=10;inputs[0].dispatchEvent(new Event('input',{bubbles:true}));
      inputs[1].value=5;inputs[1].dispatchEvent(new Event('input',{bubbles:true}));})()""")
    assert evaluate("document.querySelector('#exitSimulationPanel [data-ex=gain]').textContent")=='+20,000원'
    assert evaluate("document.querySelector('#exitSimulationPanel [data-ex=loss]').textContent")=='−10,000원'
    assert not evaluate("document.querySelector('#exitSimulationPanel [data-ex=comparison]').hidden")
    assert evaluate("document.querySelectorAll('#exitSimulationPanel .wealth-ex-pnl-row').length")==2
    assert evaluate("document.querySelectorAll('#exitSimulationPanel .wealth-ex-pnl-fill.is-gain').length")==1
    assert evaluate("document.querySelectorAll('#exitSimulationPanel .wealth-ex-pnl-fill.is-loss').length")==1
    assert evaluate("document.querySelector('#exitSimulationPanel .wealth-ex-pnl-fill.is-gain').style.width")=='50%'
    assert evaluate("""getComputedStyle(document.querySelector('#rebalancingPanel [data-rb=costs]')).fontSize===getComputedStyle(document.querySelector('#exitSimulationPanel [data-ex=costs]')).fontSize""")
    evaluate("""document.querySelector('#exitSimulationPanel [data-ex=costs]').click()""")
    wait_for(evaluate,"document.querySelector('.wealth-cost-dialog').open")
    if os.environ.get("WEALTH_COST_PREVIEW") and width==1280:
        out=Path(os.environ["WEALTH_COST_PREVIEW"]);out.mkdir(parents=True,exist_ok=True)
        (out/"settings-1280.png").write_bytes(base64.b64decode(call("Page.captureScreenshot",{"format":"png"})["data"]))

    evaluate("""(()=>{const d=document.querySelector('.wealth-cost-dialog');
      const tax=d.querySelector('[data-defaults] [data-rate=tax]');tax.value='1';
      d.querySelector('form').requestSubmit();})()""")
    wait_for(evaluate,"!document.querySelector('.wealth-cost-dialog').open")
    assert evaluate("document.querySelector('#exitSimulationPanel [data-ex=cost]').textContent")=='1,500원'
    assert evaluate('document.documentElement.scrollWidth<=innerWidth+1')
    if os.environ.get("WEALTH_EXIT_PREVIEW"):
        out=Path(os.environ["WEALTH_EXIT_PREVIEW"]);out.mkdir(parents=True,exist_ok=True)
        evaluate("document.querySelector('#exitSimulationPanel').scrollIntoView({block:'start'})")
        data=call("Page.captureScreenshot",{"format":"png"})["data"]
        (out/f"screen-{width}.png").write_bytes(base64.b64decode(data))
