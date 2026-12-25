import pytest

from tests.test_account_reorder_runtime import chrome_preview, wait_for


@pytest.mark.parametrize("width", [390, 1280])
def test_actual_dividend_keeps_api_comparison_hidden_until_explicit_refresh(chrome_preview, width):
    call, evaluate, port = chrome_preview
    call("Emulation.setDeviceMetricsOverride", {"width": width, "height": 900,
         "deviceScaleFactor": 1, "mobile": width < 500})
    call("Page.addScriptToEvaluateOnNewDocument", {"source": """
      const originalFetch = window.fetch;
      window.fetch = function(input, ...args) {
        if (String(input).includes('/api/toss/income-forecast')) return Promise.resolve(
          new Response(JSON.stringify({status:'ok',items:[],live_wts_comparison:{
            from_date:'2026-11-26',to_date:'2026-12-25',candidate_matches:1,api_only:0,wts_only:0,
            rows:[{date:'2026-12-24',code:'005930',currency:'KRW',type:'DIVIDEND',
              amount:'1200',status:'일치 후보',count:1}],row_count:1}}),{status:200}));
        return originalFetch.call(this,input,...args);
      };
    """})
    call("Page.navigate", {"url": f"http://127.0.0.1:{port}/#dividend"})
    wait_for(evaluate, "!!document.querySelector('#incomeTabs [data-income=dividend]') && !!window.setIncomeTab")
    evaluate("document.querySelector('#incomeTabs [data-income=dividend]').click()")
    wait_for(evaluate, "getComputedStyle(document.getElementById('tossWtsIncomeSection')).display === 'flex'")
    assert evaluate("getComputedStyle(document.getElementById('btnTabIncomeTossApi')).display === 'none'")
    assert evaluate("getComputedStyle(document.getElementById('tossIncomeApiCard')).display === 'none'")
    evaluate("document.getElementById('btnTabIncomeTossApi').click()")
    evaluate("document.getElementById('btnRefreshIncomeTossApi').click()")
    wait_for(evaluate, "document.getElementById('tossIncomeForecastDetail')?.textContent.includes('일치 후보')")
    assert evaluate("!!document.querySelector('#tossIncomeForecastDetail table tbody tr')")
    assert not evaluate("document.getElementById('tossIncomeForecastDetail').hidden")
    assert not evaluate("document.documentElement.scrollWidth > innerWidth")

    evaluate("document.getElementById('btnTabIncomeToss').click()")
    assert evaluate("getComputedStyle(document.getElementById('tossWtsIncomeSection')).display === 'flex'")
    assert evaluate("getComputedStyle(document.getElementById('tossIncomeApiCard')).display === 'none'")
    evaluate("document.getElementById('btnTabIncomeTossApi').click()")
    assert evaluate("getComputedStyle(document.getElementById('tossIncomeApiCard')).display !== 'none'")
    assert evaluate("document.getElementById('btnTabIncomeTossApi').getAttribute('aria-pressed') === 'true'")
    assert evaluate("getComputedStyle(document.getElementById('tossWtsIncomeSection')).display === 'none'")
