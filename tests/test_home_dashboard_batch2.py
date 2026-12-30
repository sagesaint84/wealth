
from tests.static_asset_source import read_static_bundle

from tests.css_source import read_css
from pathlib import Path
import unittest


class HomeDashboardBatch2Tests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        root = Path(__file__).resolve().parents[1]
        cls.html = (root / "app/static/index.html").read_text(encoding="utf-8")
        cls.layout = (root / "app/static/wealth-layout.js").read_text(encoding="utf-8")
        cls.css = read_css((root / "app/static/wealth-layout.css"))
        cls.dashboard = (root / "app/static/wealth-dashboard-controller.js").read_text(encoding="utf-8")
        cls.owner_model = read_static_bundle(root / "app/static/wealth-dashboard-owner-model.js")
        cls.summary_view = (root / "app/static/wealth-investment-summary-view.js").read_text(encoding="utf-8")
        cls.planning = (root / "app/static/wealth-planning-history.js").read_text(encoding="utf-8")

    def test_debt_is_a_secondary_existing_value_with_non_profit_color(self):
        self.assertIn("wealthAssetDebtDetail", self.layout)
        self.assertIn('class="wealth-asset-secondary-row is-debt"', self.html)
        self.assertIn(".wealth-asset-secondary-row.is-debt", self.css)
        self.assertIn("#d6a85f", self.css)
        self.assertIn(".wealth-asset-secondary-row.is-debt em, .wealth-asset-secondary-row.is-debt small", self.css)

    def test_expected_return_uses_existing_property_and_stock_domain_values(self):
        self.assertIn('<em>부동산 기대수익</em><small id="wealthAssetPropertyExpected">', self.html)
        self.assertIn('<em>주식 기대수익</em><small id="wealthAssetStockExpected">', self.html)
        self.assertIn("propertyExpected: totalREProfit", self.owner_model)
        self.assertIn("stockExpected: Number(s.profit_krw) || 0", self.owner_model)
        self.assertIn("propertyExpectedRate: realEstateReturnRate", self.owner_model)
        self.assertIn("stockExpectedRate: Number(s.return_rate) || 0", self.owner_model)
        self.assertIn("totalExpectedProfit = (Number(s.profit_krw) || 0) + totalREProfit", self.owner_model)
        self.assertIn('$("#profitLabelText").textContent = "기대 수익"', self.summary_view)
        self.assertIn('$("#totalProfit").textContent = money(s.profit_krw)', self.summary_view)
        self.assertIn("number(s.return_rate, 2)", self.summary_view)
        self.assertIn("setSigned('wealthAssetPropertyExpected', s.propertyExpected,", self.layout)
        self.assertIn("setSigned('wealthAssetStockExpected', s.stockExpected,", self.layout)

        render_start = self.dashboard.index("function renderSummary(data)")
        render_end = self.dashboard.index("\n    function render(data)", render_start + 1)
        render = self.dashboard[render_start:render_end]
        calculate = render.index("const { card, home } = app.dashboardOwnerModel.buildDashboardSummary(data, owner,")
        display = render.index("investmentSummaryView.renderSummary(card)")
        publish = render.index("window.dispatchEvent(new CustomEvent('wealth:summary', { detail: {")
        self.assertLess(calculate, display)
        self.assertLess(display, publish)
        self.assertIn("...home,", render[publish:])
        self.assertIn("window.addEventListener('wealth:summary', ({ detail: s }) =>", self.layout)

    def test_real_estate_allocation_wording_and_return_are_distinct(self):
        # Classification is current_price × ownership, before debt deduction.
        # Net worth is a separate summary value, not this row's amount.
        self.assertIn("부동산 평가액", self.layout)
        self.assertNotIn("부동산 순자산 ·", self.layout)
        self.assertNotIn("부동산 순에퀴티 ·", self.layout)
        self.assertIn("window.WealthAssetReturnDisplay(item, {", self.layout)
        self.assertIn("rate:s.propertyExpectedRate, profit:s.propertyExpected, cost:s.propertyPurchaseValue", self.layout)
        self.assertIn("rate: item.return_rate, profit: item.profit_krw, cost: item.cost_value_krw", self.layout)
        self.assertIn("const metricText = rate === null ? '' : pct(rate)", self.layout)
        self.assertIn("propertyExpected: totalREProfit, propertyExpectedRate: realEstateReturnRate", self.owner_model)
        self.assertIn("propertyPurchaseValue: totalREPurchaseVal", self.owner_model)
        self.assertIn("const netWorth = (totalInvestAssets + totalSafeAssets) - totalAllDebt", self.owner_model)
        self.assertIn("const pVal = (Number(r.current_price) || 0) * share", self.owner_model)
        self.assertIn("const totalInvestAssets = totalREInvestEquity + totalStockVal", self.owner_model)
        self.assertIn("const totalSafeAssets = totalAllCash + totalTenantDepositVal + insuranceTotal", self.owner_model)

    def test_history_removes_summary_cards_and_uses_desktop_chart_list_split(self):
        for label in ("기간 시작", "최근 기록", "최저 / 최고", "기간 증감"):
            self.assertNotIn(label, self.planning)
        self.assertIn('class="wealth-history-main"', self.planning)
        self.assertIn("grid-template-columns:minmax(0,2fr) minmax(280px,1fr)", self.css)
        self.assertIn("@media (max-width: 980px)", self.css)
        self.assertIn(".wealth-history-main { grid-template-columns:1fr; }", self.css)

    def test_every_filtered_record_gets_point_amount_and_date_labels(self):
        self.assertIn("const pointLabels=points.map((p,i)=>", self.planning)
        self.assertIn("${won(records[i].net_worth)}", self.planning)
        self.assertIn("${esc(records[i].date)}", self.planning)
        self.assertIn('class="wealth-history-point"', self.planning)
        self.assertIn("left = pad, right = width - pad", self.planning)
        self.assertIn("const width = containerWidth;", self.planning)

    def test_compact_record_cards_preserve_all_fields_and_actions(self):
        self.assertIn('class="wealth-compact-record-footer"', self.planning)
        self.assertNotIn('class="wealth-history-record-amounts"', self.planning)
        self.assertIn("esc(r.memo || '')", self.planning)
        self.assertIn("${won(r.net_worth)}", self.planning)
        self.assertIn("data-history-edit", self.planning)
        self.assertIn("data-history-delete", self.planning)
        self.assertIn("data-history-action=\"wealthSaveSnapshot\"", self.planning)
        self.assertIn("data-history-action=\"wealthAddHistory\"", self.planning)
        for selector in (
            "#wealthHistoryPlot",
            ".wealth-history-record-list",
            ".wealth-history-record-head",
            ".wealth-history-record-note",
            ".wealth-history-record-actions",
        ):
            self.assertIn(selector, self.css)
        self.assertIn("overflow:hidden", self.css)
        self.assertIn("overflow-y:auto", self.css)
        self.assertNotIn(".wealth-history-details table", self.css)

    def test_period_and_owner_record_semantics_remain_intact(self):
        for period in ("1D", "1W", "1M", "1Y", "ALL"):
            self.assertIn(f'data-period="{period}"', self.planning)
        self.assertIn("source.history.filter(r=>r.owner===owner)", self.planning)
        self.assertIn("const records=filterHistoryPeriod(allRecords,range)", self.planning)
        self.assertIn("net_worth:net", self.planning)
        self.assertIn("Number(net)+Number(debt)", self.planning)


if __name__ == "__main__":
    unittest.main()
