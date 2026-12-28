"""Check comparison visibility and deadline presentation in the existing preview."""
import pytest

from tests.test_account_reorder_runtime import chrome_preview, wait_for


@pytest.mark.parametrize("width", [390, 1280])
def test_deadline_comparison_visible(chrome_preview, width):
    call, evaluate, port = chrome_preview
    call("Emulation.setDeviceMetricsOverride", {"width": width, "height": 900,
         "deviceScaleFactor": 1, "mobile": width < 500})
    call("Page.addScriptToEvaluateOnNewDocument", {"source": """
      const originalFetch = window.fetch;
      window.fetch = function(input, ...args) {
        if (String(input).includes('/api/toss/income-forecast')) return Promise.resolve({
          ok:true, status:200, json:async()=>({status:'ok',items:[],
            live_wts_comparison:{from_date:'2026-11-26',to_date:'2026-12-25',
              candidate_matches:2,api_only:1,wts_only:0,differences:[]}})
        });
        return originalFetch.call(this,input,...args);
      };
    """})
    call("Page.navigate", {"url": f"http://127.0.0.1:{port}/#dividend"})
    wait_for(evaluate, "!!window.WealthDividendForecastModel && !!document.getElementById('btnRefreshIncomeTossApi') && currentIncomeTab==='dividend' && !setIncomeTab.pendingTarget")
    evaluate("document.querySelector('#dividendModeTabs [data-div-mode=actual]').click(); document.getElementById('btnTabIncomeTossApi').click(); document.getElementById('btnRefreshIncomeTossApi').click()")
    wait_for(evaluate, "document.getElementById('tossIncomeForecastDetail').textContent.includes('일치 후보 2건')")
    assert evaluate("!document.getElementById('tossIncomeForecastDetail').hidden")
    result = evaluate("""(() => {
      const data={holding_dividends:[{code:'A',quantity:5,currency:'KRW',forecast_source:{
        structured_decision_disclosure:{structured_verification:true,confirmed_amount:true,
          confirmed_payment_date:false,record_date:'2026-12-01',ordinary_cash_dps_krw:20,
          payment_window:{start:'2026-12-01',end:'2026-12-30'}}}}],monthly_schedule:[]};
      return WealthDividendForecastModel.futureSchedule(data,'2026-12-25')[0].items[0];
    })()""")
    assert result["estimated_payment_date"] == "2026-12-30"
    assert not evaluate("document.documentElement.scrollWidth > innerWidth")
