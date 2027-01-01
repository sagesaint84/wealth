"""Net-worth hover highlights the original floating amount list."""
from tests.test_account_reorder_runtime import chrome_preview
from tests.test_home_three_tabs_chrome import BOOT, choose, wait_for
from tests.test_static_transport_chrome import transport_server


def test_networth_amount_list_highlights_segment(chrome_preview):
    call, evaluate, _ = chrome_preview
    call("Page.addScriptToEvaluateOnNewDocument", {"source": BOOT + """
      __planning.history=[{date:'2026-10-02',owner:'모두',assets:1500,debt:100,net_worth:1400,
        components:{real_estate:1000,domestic_stock:500},source:'manual'}];
    """})
    call("Emulation.setDeviceMetricsOverride", {"width":1280,"height":1000,"deviceScaleFactor":1,"mobile":False})
    with transport_server(True) as port:
        call("Page.navigate", {"url": f"http://127.0.0.1:{port}/#home"})
        wait_for(evaluate, '!!window.WealthUnifiedTimeseries')
        choose(evaluate, "history")
        wait_for(evaluate, '!!document.querySelector("#wealthHistoryPlot [data-series-key=domestic_stock]")')
        point=evaluate("""(()=>{
          const bar=document.querySelector('#wealthHistoryPlot [data-series-key=domestic_stock]');
          bar.scrollIntoView({block:'center',inline:'center'});
          const r=bar.getBoundingClientRect();
          return {x:Math.round(r.left+r.width/2),y:Math.round(r.top+r.height/2)};
        })()""")
        call('Input.dispatchMouseEvent', {'type':'mouseMoved',**point})
        wait_for(evaluate, """document.querySelector('#wealthChartAmountTooltip .is-highlighted')?.textContent.includes('국내주식')""")
        assert evaluate("document.querySelectorAll('#wealthChartAmountTooltip .is-highlighted').length") == 1
        assert evaluate("!document.querySelector('.wealth-networth-amount-list')")
        assert evaluate("document.querySelector('#wealthChartAmountTooltip').textContent.includes('500원')")
