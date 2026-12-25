import pytest

from tests.test_account_reorder_runtime import chrome_preview, wait_for


@pytest.mark.parametrize("width", [390, 1280])
def test_toss_period_controls_and_results(chrome_preview, width):
    call, evaluate, port = chrome_preview
    call("Emulation.setDeviceMetricsOverride", {"width": width, "height": 900,
         "deviceScaleFactor": 1, "mobile": width < 500})
    call("Page.addScriptToEvaluateOnNewDocument", {"source": """
      const originalFetch = window.fetch;
      window.fetch = function(input, ...args) {
        const url = String(input);
        let data;
        if (url.includes('/realized-period-accounts')) data = {
          accounts:[{id:'synthetic',label:'예시',owner:'모두'}],
          from_date:'2026-12-01',to_date:'2026-12-25'};
        if (url.includes('/realized-period-comparison')) data = {status:'ok',cost_available:false,
          comparisons:[{date:'2026-12-10',market:'kr',code:'005930',api_quantity:'3',
            wts_quantity:'3',api_pnl:null,wts_pnl:'1200',difference:null,status:'매입 원가 확인 필요'}]};
        return data ? Promise.resolve(new Response(JSON.stringify(data),{status:200})) : originalFetch.call(this,input,...args);
      };
    """})
    call("Page.navigate", {"url": f"http://127.0.0.1:{port}/#pnl"})
    wait_for(evaluate, "!!document.getElementById('btnTabBrokerTossApi') && document.readyState==='complete'")
    evaluate("document.getElementById('btnTabBrokerTossApi').click()")
    wait_for(evaluate, "document.getElementById('tossPeriodFrom').value==='2026-12-01'")
    evaluate("document.getElementById('btnFetchTossApiShadow').click()")
    wait_for(evaluate, "document.getElementById('tossApiShadowTableBody').textContent.includes('매입 원가 확인 필요')")
    assert evaluate("document.getElementById('tossApiShadowSummary').textContent.includes('2026-12-01')")
    assert not evaluate("document.documentElement.scrollWidth > innerWidth")
