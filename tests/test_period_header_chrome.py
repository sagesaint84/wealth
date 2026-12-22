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
        assert evaluate('document.querySelectorAll("#wealthPeriodHeader button").length') == 6
        evaluate('document.querySelector("#wealthPeriodHeader button:nth-child(5)").click()')
        wait_for(evaluate, 'document.querySelector("#heatmapPeriodTabs [data-period=TOTAL]").classList.contains("active")')
        assert evaluate('document.querySelector("#wealthPeriodHeader button:nth-child(5)").textContent') == '전체'
        evaluate('document.querySelector("#wealthPeriodHeader button:nth-child(3)").click()')
        wait_for(evaluate, 'document.querySelector("#heatmapPeriodTabs [data-period=\\"1M\\"]").classList.contains("active")')
        evaluate('document.querySelector("[data-wealth-view=income]").click()')
        evaluate('document.querySelector("#incomeTabs [data-income=pnl]").click()')
        wait_for(evaluate, 'document.querySelector("[data-date-scope=pnl] .wealth-period-source")')
        evaluate('document.querySelector("#wealthPeriodHeader button:nth-child(2)").click()')
        wait_for(evaluate, 'document.querySelector("[data-date-scope=pnl] [data-mode=\\"1W\\"]").classList.contains("active")')
        assert evaluate('document.querySelector("#wealthPeriodHeader").textContent.includes("조회 기간")') is False
        evaluate('document.querySelector("#wealthPeriodHeader button:nth-child(6)").click()')
        wait_for(evaluate, 'document.querySelector("#wealthPeriodHeader .wealth-period-range")')
        evaluate("""(()=>{const f=document.querySelector('#wealthPeriodHeader form'),d=f.querySelectorAll('input');
          d[0].value='2026-10-01';d[1].value='2026-10-07';f.requestSubmit();})()""")
        wait_for(evaluate, 'window.WealthDateScope.get("pnl").mode==="RANGE" && !document.querySelector("#wealthPeriodHeader form")')
        assert evaluate('window.WealthDateScope.get("pnl").from') == '2026-10-01'
        assert evaluate('__tabs.errors') == []
