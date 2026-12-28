from __future__ import annotations

from tests.css_source import read_css

from pathlib import Path
from html.parser import HTMLParser
import unittest

from tests.test_broker_realized_ipo_frontend import APP, FEATURE as JS, broker_function

ROOT = Path(__file__).resolve().parents[1]
HTML = (ROOT / "app/static/index.html").read_text(encoding="utf-8")
CSS = read_css((ROOT / "app/static/wealth-layout.css"))
APP_SHELL = (ROOT / "app/static/wealth-app-shell-controller.js").read_text(encoding="utf-8")


class TossWtsIncomeUiTests(unittest.TestCase):
    def test_wts_forecast_uses_only_the_shared_dividend_cards(self):
        controller = (ROOT / 'app/static/wealth-dividend-feature-controller.js').read_text(encoding='utf-8')
        self.assertNotIn('id="tossWtsAnnualDetail"', HTML)
        handler = controller.split("app.$('#tossWtsAnnualBtn')?.addEventListener", 1)[1].split('function bindDividendYearSelect()', 1)[0]
        self.assertIn('loadWtsReports({force:true})', handler)
        self.assertNotIn('renderEstimated', handler)
        self.assertIn('window.renderDividends(forecastState.dividendData)', controller)
        loader = (ROOT / 'app/static/wealth-estimated-dividend-loader.js').read_text(encoding='utf-8')
        self.assertIn('window.renderDividends(state.dividendData)', loader)
        self.assertIn('dividendReads.loadReports(options)', controller)
        read_state = (ROOT / 'app/static/wealth-dividend-read-state.js').read_text(encoding='utf-8')
        self.assertIn('async function loadReports', read_state)
        self.assertIn('onChange()', read_state)
        for button in ('refreshDividendBtn', 'fullRefreshDividendBtn', 'tossIncomeForecastBtn'):
            self.assertNotIn(f'id="{button}"', HTML)

    def test_income_section_is_inside_dividend_panel_not_realized_panel(self):
        class IncomeParents(HTMLParser):
            def __init__(self):
                super().__init__()
                self.sections, self.parents, self.dividend_text = [], [], []

            def handle_starttag(self, tag, attrs):
                attributes = dict(attrs)
                if attributes.get('id') == 'tossWtsIncomeSection':
                    self.parents.append(tuple(self.sections))
                if tag == 'section':
                    self.sections.append(attributes.get('id'))

            def handle_endtag(self, tag):
                if tag == 'section':
                    self.sections.pop()

            def handle_data(self, data):
                if 'dividendPanel' in self.sections:
                    self.dividend_text.append(data)

        structure = IncomeParents()
        structure.feed(HTML)
        self.assertEqual(len(structure.parents), 1)
        self.assertIn('dividendPanel', structure.parents[0])
        self.assertNotIn('realizedPnlPanel', structure.parents[0])
        self.assertNotIn('holdingsPanel', structure.parents[0])
        self.assertIn('토스 WTS 배당·이자 가져오기', ''.join(structure.dividend_text))

    def test_dividend_defaults_to_actual_and_income_is_actual_only(self):
        tabs = HTML.index('id="dividendModeTabs"')
        actual = HTML.index('data-div-mode="actual"', tabs)
        estimated = HTML.index('data-div-mode="estimated"', tabs)
        self.assertLess(actual, estimated)
        self.assertIn('class="heatmap-tab active" data-div-mode="actual"', HTML)
        self.assertIn("let currentDividendMode = 'actual'", (ROOT / "app/static/wealth-dividend-feature-controller.js").read_text(encoding="utf-8"))
        navigation = (ROOT / "app/static/wealth-dividend-navigation.js").read_text(encoding="utf-8")
        self.assertIn("incomeSection.style.display = state.mode === 'actual' ? 'block' : 'none';", navigation)
        self.assertIn("getDividendMode: () => incomeFeature.legacyState.currentDividendMode", APP)

    def test_income_controls_table_and_confirmation_modal_exist(self):
        for value in (
            'id="tossWtsIncomeFromDate"',
            'id="tossWtsIncomeToDate"',
            'id="btnFetchTossWtsIncome"',
            'id="wtsIncomeSelectAll"',
            'id="wtsIncomeDestinationAccount"',
            'id="btnWtsIncomeImportSelected"',
            'id="wtsIncomeImportModalOverlay"',
            'id="btnWtsIncomeConfirmCommit"',
        ):
            self.assertIn(value, HTML)

    def test_income_has_same_wts_status_and_runtime_controls_as_realized(self):
        for value in (
            'id="tossWtsIncomeStatusText"',
            'id="btnCheckTossWtsIncomeStatus"',
        ):
            self.assertIn(value, HTML)
        self.assertIn(
            "document.getElementById('btnCheckTossWtsIncomeStatus')?.addEventListener('click', checkTossWtsStatus);",
            JS,
        )
        self.assertNotIn('id="btnConfirmTossWtsIncomeSession"', HTML)
        self.assertNotIn("btnConfirmTossWtsIncomeSession", JS)
        self.assertIn("'tossWtsStatusText', 'tossWtsIncomeStatusText'", JS)

    def test_javascript_uses_signed_preview_commit_api_flow(self):
        for value in (
            "tossWtsIncomeState",
            "fetchTossWtsIncomeFeed",
            "openTossWtsIncomeImportPreview",
            "commitTossWtsIncomeImport",
            "initTossWtsIncomeUI",
            "/api/toss-wts/income-feed/fetch",
            "/api/toss-wts/income-feed/import-preview",
            "/api/toss-wts/income-feed/import",
        ):
            self.assertIn(value, JS)
        self.assertIn("initTossWtsIncomeUI();", broker_function(JS, "initTossWtsUI"))
        self.assertIn("brokerImports.bindEvents();", APP_SHELL)
        preview = broker_function(JS, "openTossWtsIncomeImportPreview")
        commit = broker_function(JS, "commitTossWtsIncomeImport")
        for body in (preview, commit):
            self.assertIn("selected_items: selectedItems", body)
            self.assertIn("account_id:", body)
            self.assertNotIn("profit_rate_basis:", body)
        self.assertIn("preview_ticket:", commit)
        self.assertIn("include_possible_duplicates:", commit)
        self.assertIn("profit_rate_basis:", broker_function(JS, "commitWtsImport"))

    def test_income_feed_is_not_persisted_in_browser_storage(self):
        self.assertNotIn("localStorage.setItem('tossWtsIncome", JS)
        self.assertNotIn('localStorage.setItem("tossWtsIncome', JS)
        self.assertNotIn("sessionStorage.setItem('tossWtsIncome", JS)

    def test_income_styles_exist(self):
        self.assertIn(".toss-wts-income-section", CSS)
        self.assertIn(".toss-wts-income-type", CSS)
        self.assertIn(".income-account_interest", CSS)


if __name__ == "__main__":
    unittest.main()
