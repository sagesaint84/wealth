
from tests.css_source import read_css
from pathlib import Path
import unittest


class MoneyLogNavigationTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        root = Path(__file__).resolve().parents[1]
        cls.html = (root / "app/static/index.html").read_text(encoding="utf-8")
        cls.layout = (root / "app/static/wealth-layout.js").read_text(encoding="utf-8")
        cls.js = (root / "app/static/wealth.js").read_text(encoding="utf-8")
        cls.ledger = (root / "app/static/wealth-ledger-feature-controller.js").read_text(encoding="utf-8")
        cls.calendar = (root / "app/static/wealth-calendar.js").read_text(encoding="utf-8")
        cls.css = read_css((root / "app/static/wealth-layout.css"))

    def test_primary_navigation_uses_five_requested_labels(self):
        for definition in (
            "home: ['홈'",
            "invest: ['주식 투자'",
            "assets: ['종합 자산'",
            "income: ['머니 로그'",
            "settings: ['설정'",
        ):
            with self.subTest(definition=definition):
                self.assertIn(definition, self.html)
        views_block = self.html[self.html.index("const views = {"):self.html.index("const moneyLogTabs = {")]
        self.assertNotIn("ledger:", views_block)
        self.assertEqual(self.html.count('data-wealth-view="'), 5)
        self.assertIn(".wealth-nav-bottom { display: contents; }", self.css)

    def test_money_log_has_primary_tabs(self):
        tab_block = self.layout[self.layout.index("incomeTabs.innerHTML"):self.layout.index("page('income').prepend(incomeTabs)")]
        self.assertEqual(tab_block.count('class="income-tab'), 6)
        self.assertIn('data-income="calendar"', tab_block)
        self.assertIn('data-income="pnl"', tab_block)
        self.assertIn('data-income="dividend"', tab_block)
        self.assertIn('data-income="ledger"', tab_block)
        self.assertIn('data-income="ipo"', tab_block)
        for label in ("캘린더", "실현손익", "배당·이자", "가계부", "공모주"):
            self.assertIn(label, tab_block)

    def test_existing_financial_panels_start_inside_money_log_without_replacement(self):
        income = self.html.split('<section data-wealth-page="income"', 1)[1].split('<section data-wealth-page="settings"', 1)[0]
        for panel_id in ("calendarPanel", "realizedPnlPanel", "dividendPanel", "ledgerSectionPanel", "ipoPanel"):
            with self.subTest(panel_id=panel_id):
                self.assertEqual(self.html.count(f'id="{panel_id}"'), 1)
                self.assertIn(f'id="{panel_id}"', income)
        for owner_tabs in ("pnlFamilyTabs", "dividendFamilyTabs", "ledgerFamilyTabs"):
            self.assertIn(f'id="{owner_tabs}"', self.html)

    def test_tab_switching_only_changes_presentation_and_loads_existing_ledger(self):
        self.assertIn("['calendar', 'pnl', 'dividend', 'ledger', 'ipo', 'trades'].includes(tab)", self.js)
        self.assertIn("ui.applySelection(document, currentIncomeTab, true)", self.js)
        self.assertIn("currentIncomeTab === 'ledger'", self.js)
        self.assertIn("loadLedger()", self.js)
        for existing_action in (
            "openLedgerTxModal()",
            "saveLedgerTransaction()",
            "openLedgerExcelModal()",
        ):
            with self.subTest(existing_action=existing_action):
                self.assertIn(existing_action, self.js + self.html)
        self.assertIn("deleteLedgerTransaction", self.ledger)
        actions = Path(__file__).resolve().parents[1] / "app/static/wealth-ledger-transaction-actions.js"
        self.assertIn("deleteLedgerTransaction", actions.read_text(encoding="utf-8"))

    def test_income_hashes_remain_compatible_and_distinct(self):
        self.assertIn("moneyLogTabs = { ledger: 'ledger', dividend: 'dividend', pnl: 'pnl', calendar: 'calendar', ipo: 'ipo', trades: 'trades' }", self.html)
        self.assertIn("? 'income'", self.html)
        self.assertIn("currentIncomeTab === 'calendar' ? '#income' : `#${currentIncomeTab}`", self.js)
        self.assertIn("[location.hash.slice(1)] || 'calendar'", self.js)

    def test_header_and_responsive_tab_contract(self):
        self.assertIn("income: ['머니 로그', '', '']", self.html)
        self.assertIn("overflow-x: auto", self.css)
        self.assertIn("white-space: nowrap", self.css)

    def test_calendar_initially_loads_only_when_restored_as_active_moneylog_tab(self):
        self.assertIn("workspace?.dataset.activeView === 'income'", self.calendar)
        self.assertIn("!calendarPanel.classList.contains('wealth-income-hidden')", self.calendar)
        self.assertIn("if (isCalendarPanelActive()) {\n    loadCalendar();\n  }", self.calendar)
        self.assertIn("window.loadCalendar = loadCalendar;", self.calendar)
        self.assertIn("setIncomeTab(document.querySelector('.wealth-workspace')?.dataset.incomeTab", self.js)
        self.assertIn("{ updateHash: false, loadContent: false }", self.js)
        self.assertIn("if (currentIncomeTab === 'calendar') window.loadCalendar?.();", self.js)


if __name__ == "__main__":
    unittest.main()
