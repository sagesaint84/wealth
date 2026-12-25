
from tests.static_asset_source import read_static_bundle

from tests.financial_income_what_if_source import read_what_if_source
from pathlib import Path
import unittest


ROOT = Path(__file__).resolve().parents[1]
RISK_JS = ROOT / "app" / "static" / "wealth-family-financial-income-risk.js"
ALLOCATION_JS = ROOT / "app" / "static" / "wealth-family-financial-income-allocation.js"


class TaxWorkspaceRelocationStaticTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.risk = read_static_bundle(RISK_JS)
        cls.allocation = read_static_bundle(ALLOCATION_JS)

    def test_asset_tax_tab_and_panel_are_created(self):
        self.assertIn("taxTab.dataset.cat = 'tax'", self.risk)
        self.assertIn("taxTab.textContent = '🧾 세금'", self.risk)
        self.assertIn("panel.id = 'catPanelTax'", self.risk)
        self.assertIn("let body = panel.querySelector('#taxWorkspaceBody')", self.risk)
        self.assertIn("body.id = 'taxWorkspaceBody'", self.risk)
        self.assertIn('if (!body)', self.risk)

    def test_product_information_renderer_preserves_tax_workspace(self):
        static = ROOT / 'app/static'
        controller = (static / 'wealth-insurance-pension-feature-controller.js').read_text(encoding="utf-8")
        core = (static / 'wealth.js').read_text(encoding="utf-8")
        renderer = controller[controller.index('function renderAssetTaxInformation() {'):
                              controller.index('const history = window.WealthNationalPensionHistoryController')]
        self.assertIn('if (category === \'tax\') renderAssetTaxInformation();', core)
        self.assertIn('} = insuranceFeature.publicActions;', core)
        self.assertIn("panel.querySelector('#assetTaxInformation')", renderer)
        self.assertIn('information.replaceChildren()', renderer)
        self.assertIn('information.append(card)', renderer)
        self.assertNotIn('panel.replaceChildren()', renderer)
        self.assertNotIn('panel.innerHTML', renderer)
        self.assertIn("['national_pension','yellow_umbrella','pension','irp']", renderer)

    def test_family_risk_mounts_into_tax_workspace_not_dividend_panel(self):
        self.assertIn("workspace.insertAdjacentHTML('beforeend', panelMarkup())", self.risk)
        self.assertNotIn("#dividendPanel .dividend-summary-cards", self.risk)
        self.assertIn("!taxWorkspaceActive()", self.risk)

    def test_family_allocation_load_is_tax_workspace_scoped(self):
        self.assertIn("window.WealthTaxWorkspace?.isActive", self.allocation)
        self.assertIn('.account-cat-tab[data-cat="tax"]', self.allocation)
        self.assertNotIn("#dividendModeTabs .heatmap-tab.active", self.allocation)

    def test_after_tax_panel_is_reanchored_to_dividend_summary(self):
        self.assertIn("document.getElementById('divTotalAnnual')", self.risk)
        self.assertIn("dividendForecastSourceBanner", self.risk)
        self.assertIn("cards.parentElement.insertBefore(banner, cards)", self.risk)
        intelligence = (ROOT / 'app/static/wealth-dividend-intelligence-view.js').read_text(encoding='utf-8')
        self.assertIn("portfolioAfterTaxDividendPanel", intelligence)
        self.assertIn("window.WealthTaxWorkspace?.ensure?.()", intelligence)
        self.assertIn("body.appendChild(panel)", intelligence)

    def test_dividend_tax_dashboard_is_relocated_and_remains_runnable(self):
        what_if = read_what_if_source((ROOT / 'app/static/wealth-financial-income-what-if.js'))
        self.assertIn("window.WealthFinancialIncomeWhatIf?.syncVisibility()", self.risk)
        self.assertIn("window.WealthFinancialIncomeWhatIf?.runSimulation()", self.risk)
        self.assertNotIn("beginWhatIfEstimatedModeSpoof", self.risk)
        self.assertNotIn("whatIfSpoofSnapshot", self.risk)
        self.assertIn("taxBody.appendChild(panel)", what_if)
        self.assertIn("summary.insertAdjacentHTML('afterend'", what_if)
        self.assertIn("taxBody.appendChild(panel)", what_if)
        self.assertIn("visibilityContext === 'actual'", what_if)

    def test_late_created_panels_are_relocated(self):
        self.assertIn("new MutationObserver(scheduleRelayout)", self.risk)
        self.assertNotIn("observer.observe(document.body", self.risk)
        self.assertIn("for (const id of ['dividendPanel', 'catPanelTax'])", self.risk)
        self.assertIn("observer.observe(root, {childList: true, subtree: true})", self.risk)


if __name__ == "__main__":
    unittest.main()
