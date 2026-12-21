"""Shared header period controls in the actual application DOM."""
from tests.test_account_reorder_runtime import chrome_preview
from tests.test_home_three_tabs_chrome import BOOT, wait_for
from tests.test_static_transport_chrome import transport_server


def test_header_controls_follow_visible_screen(chrome_preview):
    call, evaluate, _ = chrome_preview
    call('Page.addScriptToEvaluateOnNewDocument', {'source': BOOT})
    with transport_server(True) as port:
        call('Page.navigate', {'url': f'http://127.0.0.1:{port}/#home'})
        wait_for(evaluate, '!!document.getElementById("homeTab-history")')
        evaluate('document.getElementById("homeTab-history").click()')
        wait_for(evaluate, 'document.querySelector("#wealthPeriodHeader button") && !document.querySelector("#wealthPeriodHeader").hidden')
        evaluate('document.querySelector("#wealthPeriodHeader button:nth-child(2)").click()')
        wait_for(evaluate, 'document.querySelector("#wealthPeriodHeader button:nth-child(2)").getAttribute("aria-pressed")==="true"')
        evaluate('document.querySelector("[data-wealth-view=invest]").click()')
        wait_for(evaluate, '!document.querySelector("[data-wealth-page=invest]").hidden')
        evaluate('document.querySelector("[data-invest=records]").click()')
        wait_for(evaluate, 'document.querySelector("#recordPeriodTabs.wealth-period-source") && !document.querySelector("#wealthPeriodHeader").hidden')
        assert evaluate('document.querySelector("#wealthPeriodHeader button[aria-pressed=true]").textContent') == '주간'
        evaluate('document.querySelector("[data-invest=heatmap]").click()')
        wait_for(evaluate, 'document.querySelector("#heatmapPeriodTabs.wealth-period-source")')
        evaluate('document.querySelector("#wealthPeriodHeader button:nth-child(3)").click()')
        wait_for(evaluate, 'document.querySelector("#heatmapPeriodTabs [data-period=\\"1M\\"]").classList.contains("active")')
        evaluate('document.querySelector("[data-wealth-view=income]").click()')
        evaluate('document.querySelector("#incomeTabs [data-income=pnl]").click()')
        wait_for(evaluate, 'document.querySelector("[data-date-scope=pnl] .wealth-period-source")')
        evaluate('document.querySelector("#wealthPeriodHeader button:nth-child(2)").click()')
        wait_for(evaluate, 'document.querySelector("[data-date-scope=pnl] [data-mode=\\"1W\\"]").classList.contains("active")')
        assert evaluate('__tabs.errors') == []
