
from tests.static_asset_source import read_static_bundle

from tests.css_source import read_css
from pathlib import Path
import unittest


class WealthV1015InformationArchitectureTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        root = Path(__file__).resolve().parents[1]
        cls.layout = (root / "app/static/wealth-layout.js").read_text(encoding="utf-8")
        cls.js = (root / "app/static/wealth.js").read_text(encoding="utf-8") + read_static_bundle(root / "app/static/wealth-dashboard-owner-model.js")
        cls.planning = (root / "app/static/wealth-planning.js").read_text(encoding="utf-8")
        cls.planning += (root / "app/static/wealth-planning-history.js").read_text(encoding="utf-8")
        cls.css = read_css((root / "app/static/wealth-layout.css"))
        cls.html = (root / "app/static/index.html").read_text(encoding="utf-8")

    def test_stock_page_is_named_stock_status_and_toggle_removed(self):
        self.assertIn("invest: ['주식 투자', '', '']", self.html)
        self.assertNotIn('id="allocTabs"', self.html)
        sector = (Path(__file__).resolve().parents[1] / "app/static/wealth-sector-view.js").read_text(encoding="utf-8")
        self.assertIn("sector_classifications", sector)
        feature = read_static_bundle(Path(__file__).resolve().parents[1] / "app/static/wealth-investment-feature-controller.js")
        self.assertIn("sectorView.renderClassifications()", feature)
        self.assertNotIn("currentAllocTab", self.js)

    def test_home_asset_portfolio_is_page_local_and_rich(self):
        self.assertIn('id="homeAssetPortfolioPanel"', self.html)
        home_start = self.html.index('<section data-wealth-page="home"')
        home_end = self.html.index('<section data-wealth-page="invest"', home_start)
        home = self.html[home_start:home_end]
        self.assertNotIn('data-legacy-summary', home)
        self.assertLess(home.index('id="homeAssetPortfolioPanel"'), home.index('id="wealthMarketSlot"'))
        self.assertIn("home.querySelector('#wealthHistorySlot').append(historyPanel)", self.planning)
        for metric in ("wealthAssetNetWorth", "wealthAssetInvest", "wealthAssetExpected", "wealthAssetRealized", "wealthAssetSafe"):
            self.assertIn(metric, self.html)
        for detail in (
            "wealthAssetDebtDetail", "wealthAssetPropertyDetail", "wealthAssetStockDetail",
            "wealthAssetPropertyExpected", "wealthAssetStockExpected",
            "wealthAssetTradeDetail", "wealthAssetDividendDetail",
            "wealthAssetSafeDetail", "wealthAssetDepositDetail",
            "wealthAssetInsuranceDetail",
        ):
            self.assertIn(detail, self.html + self.layout)
        self.assertIn('id="homePortfolioAllocation"', self.html)
        self.assertIn('window.WealthDonutChart.renderPortfolio(root,', self.layout)
        self.assertIn("wealth-asset-dashboard", self.css)
        self.assertIn("wealth-asset-secondary-row", self.html)
        self.assertIn("grid-template-columns:154px", self.css)

    def test_current_portfolio_keeps_live_navigation_without_hidden_summary(self):
        for obsolete in ('wealthNetWorthDetails', 'wealthNetWorth', 'wealthCash',
                         'wealthDebt', 'wealthOwnerLabel', 'wealthHomeUpdated'):
            self.assertNotIn(f'id="{obsolete}"', self.html)
            self.assertNotIn(f"'{obsolete}'", self.layout)
        self.assertIn('id="homeAssetPortfolioPanel"', self.html)
        self.assertNotIn('href="#assets">자산 상세보기', self.html)
        self.assertIn('class="wealth-nav-bottom"><a href="#settings"', self.html)
        self.assertNotIn('class="wealth-settings-link"', self.html)
        self.assertIn("layout.querySelector('.wealth-skip').addEventListener", self.layout)
        self.assertIn("document.getElementById('wealthPageTitle').focus()", self.layout)

    def test_summary_event_reuses_existing_metrics(self):
        for field in (
            "invest: totalInvestAssets", "expected: totalExpectedProfit",
            "expectedRate: combinedReturnRate", "realized: combinedRealizedKrw",
            "safe: totalSafeAssets", "realizedTrade: totalRealizedKrw",
            "dividendInterest: totalActualDivKrw", "classifications: data.classifications",
        ):
            self.assertIn(field, self.js)

    def test_home_allocation_keeps_legacy_asset_details(self):
        for label in (
            "부동산 평가액", "은행 예수금·예적금 포함", "예상 수령액·해약환급금 등",
            "holding_count", "return_rate", "market_value_krw",
        ):
            self.assertIn(label, self.layout)
        self.assertNotIn('id="wealthMix"', self.layout)
        self.assertNotIn("부동산 순자산 ·", self.layout)
        self.assertIn("metricTitle:label === '보험'", self.layout)
        self.assertIn("['현금·예수금', '임차보증금'].includes(item.name)", self.layout)
        self.assertIn("if (item.name === '보험') return Number.isFinite(insurance?.rate) ? insurance.rate : null", self.layout)
        self.assertIn("const metricText = rate === null ? '' : pct(rate)", self.layout)

    def test_home_detail_projection_does_not_change_stock_mode(self):
        sector = (Path(__file__).resolve().parents[1] / "app/static/wealth-sector-view.js").read_text(encoding="utf-8")
        self.assertNotIn("currentAllocTab", self.js)
        self.assertIn("dashboard?.sector_classifications || rawDashboard?.sector_classifications || []", sector)
        self.assertIn("renderAllocationDonut(previewItems || dashboard?.sector_classifications || rawDashboard?.sector_classifications || []", sector)
        self.assertNotIn("dashboard?.classifications", sector)
        self.assertIn("s.classifications || []", self.layout)
        self.assertIn("'asset_category_colors'", self.layout)
        self.assertIn("'stock_category_colors'", sector)

    def test_stock_navigation_remains_six_tabs(self):
        for label in ("포트폴리오", "히트맵", "주식기록", "전략 버킷", "절세계좌", "보유종목"):
            self.assertIn(label, self.planning)


if __name__ == "__main__":
    unittest.main()
