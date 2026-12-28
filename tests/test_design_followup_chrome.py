"""Shared layout checks with invented read-only data and existing Chrome harness."""
import contextlib
import io

import pytest

from tests.test_account_reorder_runtime import chrome_preview, wait_for
from tests.test_market_signals_holdings_chrome import start


@pytest.mark.parametrize("width,theme", [(412,"purple"),(750,"white"),(1280,"oled")])
def test_shared_design_followup(chrome_preview,width,theme):
    call,evaluate,_ = chrome_preview
    call("Page.addScriptToEvaluateOnNewDocument", {"source":f"localStorage.setItem('app_theme',{theme!r});"})
    with contextlib.redirect_stdout(io.StringIO()):
        start(chrome_preview,width,route="home")
    assert evaluate("WealthFormat.createCurrencyFormatter('KRW',String)(1234567)") == "1,234,567원"
    assert evaluate("WealthFormat.createCurrencyFormatter('KRW',String)(null)") == "—"
    assert evaluate("WealthFormat.formatWon(-1234567)") == "-1,234,567원"
    assert evaluate("WealthFormat.createCurrencyFormatter('USD',String)(12.5)") == "US$12.50"
    assert evaluate("document.querySelector('.wealth-refresh-actions').tagName") == "DETAILS"
    evaluate("document.querySelector('.wealth-refresh-actions > summary').click()")
    assert evaluate("document.getElementById('refreshButton').getBoundingClientRect().width>0")
    assert evaluate("document.getElementById('syncAccountsButton').getBoundingClientRect().width>0")
    evaluate("document.querySelector('.wealth-refresh-actions summary').dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))")
    assert not evaluate("document.querySelector('.wealth-refresh-actions').open")
    before=evaluate("__signalsFixture.writes.length")
    evaluate("location.hash='#settings'")
    wait_for(evaluate,"document.querySelector('.wealth-workspace').dataset.activeView==='settings'")
    assert evaluate("getComputedStyle(document.getElementById('wealthPeriodHeader')).display")=="none"
    assert evaluate("document.getElementById('wealthPageTitle').textContent")==""
    assert evaluate("document.querySelector('.wealth-page-head').hidden")
    assert evaluate("document.title")=="Wealth · 설정"
    evaluate("document.querySelector('[data-settings-tab=design]').click()")
    evaluate("document.getElementById('designTitleSize').value='large'")
    call("Emulation.setDeviceMetricsOverride",{"width":width-20,"height":900,"deviceScaleFactor":1,"mobile":width<768})
    assert evaluate("document.getElementById('designTitleSize').value")=="large"
    assert evaluate("__signalsFixture.writes.length")==before
    assert evaluate("document.documentElement.scrollWidth<=innerWidth")
    evaluate("""window.__auditHost=document.createElement('div');
      __auditHost.style.width='500px';document.body.append(__auditHost);
      WealthUnifiedTimeseries.renderForecast(__auditHost,[{period:'2026-12',total_krw:0}],12,()=>window.__auditPicked=true);""")
    assert evaluate("__auditHost.dataset.chartZero")=="true"
    assert evaluate("__auditHost.querySelector('.wealth-zero-axis').textContent")=="0원"
    assert evaluate("__auditHost.querySelector('[data-bucket-key]')!==null")
    assert evaluate("[...__auditHost.querySelectorAll('svg text')].every(n=>Number(n.getAttribute('y'))<180)")
    evaluate("__auditHost.remove()")
    assert not [e for e in evaluate.load_errors if e["method"]=="Runtime.exceptionThrown"]
