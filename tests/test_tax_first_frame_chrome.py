"""Synthetic first-frame ownership and tax-layout regression preview."""
import pytest
from tests.test_account_reorder_runtime import chrome_preview
from tests.test_home_three_tabs_chrome import BOOT, wait_for
from tests.test_static_transport_chrome import transport_server


@pytest.mark.parametrize("width", [412, 750, 1280])
def test_tax_layout_and_settings_ownership(chrome_preview, width):
    call, evaluate, _ = chrome_preview
    call("Page.addScriptToEvaluateOnNewDocument", {"source": BOOT + """
      try { sessionStorage.setItem('wealth_invest_tab','tax_accounts'); } catch (_) {}
    """})
    call("Emulation.setDeviceMetricsOverride", {
        "width":width,"height":900,"deviceScaleFactor":1,"mobile":width<500,
    })
    with transport_server(True) as port:
        call("Page.navigate", {"url":f"http://127.0.0.1:{port}/#invest"})
        wait_for(evaluate, "!!document.querySelector('.wealth-invest-tabs') && !!document.querySelector('#settingsAccountIdentity .wealth-settings-card #appCommonFooter')")
        evaluate("window.dispatchEvent(new CustomEvent('wealth:role',{detail:{isAdminUser:true}}))")
        state = evaluate("""(()=>{
          const panel=document.querySelector('#recordsPanel');
          const footer=document.querySelector('#appCommonFooter');
          const settings=document.querySelector('[data-wealth-page=settings]');
          const grid=panel.querySelector('.records-grid');
          return {tax:panel.classList.contains('is-tax-view'),
            visible:!!panel.getClientRects().length,
            columns:getComputedStyle(grid).gridTemplateColumns,
            footerInSettings:settings.contains(footer), settingsHidden:settings.hidden,
            heading:document.querySelector('#recordsHeadingText').textContent};
        })()""")
        assert state["tax"] and state["visible"] and state["heading"] == "절세계좌", state
        assert state["footerInSettings"] and state["settingsHidden"], state
        assert len(state["columns"].split()) == (2 if width > 1100 else 1), state

        for page in ["home", "assets", "income", "settings"]:
            evaluate(f"location.hash='{page}'")
            wait_for(evaluate, f"document.querySelector('[data-wealth-page={page}]')?.hidden === false")
            visibility = evaluate("""(()=>{
              const footer=document.querySelector('#appCommonFooter');
              const card=document.querySelector('#settingsAccountIdentity');
              return {footer:!!footer.getClientRects().length, card:!!card.getClientRects().length};
            })()""")
            assert visibility == {"footer":page == "settings", "card":page == "settings"}, (page, visibility)
