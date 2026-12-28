from __future__ import annotations

from tests.static_asset_source import read_static_bundle

import json
from pathlib import Path
import shutil
import subprocess
import unittest

from tests.test_broker_realized_ipo_frontend import FEATURE, broker_function


ROOT = Path(__file__).resolve().parents[1]
WEALTH_JS = ROOT / "app" / "static" / "wealth.js"
OWNER_MODEL = WEALTH_JS.with_name("wealth-dashboard-owner-model.js")


class ForeignRealizedPnlFrontendTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        if not shutil.which("node"):
            raise unittest.SkipTest("node runtime is not available")

    def run_summary_helper(self, summary: dict, records: list[dict], prefer_canonical: bool = True) -> dict:
        script = r"""
const fs = require('fs');
const vm = require('vm');
const source = require(require('node:path').resolve('tests/static-asset-source.cjs')).readFileSync(process.argv[1], 'utf8');
const sandbox = {window: {}};
vm.runInNewContext(source, sandbox);
const {buildRealizedPnlDisplaySummary} = sandbox.window.WealthDashboardOwnerModel;
const input = JSON.parse(process.argv[2]);
process.stdout.write(JSON.stringify(buildRealizedPnlDisplaySummary(input.summary, input.records, input.preferCanonical)));
"""
        result = subprocess.run(
            [
                "node", "-e", script, str(OWNER_MODEL),
                json.dumps({"summary": summary, "records": records, "preferCanonical": prefer_canonical}),
            ],
            cwd=ROOT,
            capture_output=True,
            text=True,
            encoding="utf-8",
            check=True,
        )
        return json.loads(result.stdout)

    def test_missing_krw_is_unconverted_not_financial_zero(self) -> None:
        view = self.run_summary_helper(
            {},
            [{"pnl": 10, "pnl_krw": None}, {"pnl": -2, "pnl_krw": 500}],
            False,
        )
        self.assertEqual(view["totalPnlKrw"], 500)
        self.assertEqual(view["convertedRecordCount"], 1)
        self.assertEqual(view["unconvertedRecordCount"], 1)
        self.assertFalse(view["summaryComplete"])

    def test_backend_canonical_total_and_native_win_rate_are_preserved(self) -> None:
        view = self.run_summary_helper(
            {
                "total_pnl_krw": 777,
                "converted_record_count": 1,
                "unconverted_record_count": 2,
                "record_count": 3,
                "win_rate": 66.7,
                "summary_complete": False,
            },
            [{"pnl": 99, "pnl_krw": 9999}],
        )
        self.assertTrue(view["canonicalUsed"])
        self.assertEqual(view["totalPnlKrw"], 777)
        self.assertEqual(view["winRate"], 66.7)
        self.assertEqual(view["unconvertedRecordCount"], 2)
        self.assertEqual(view["completenessNote"], "미환산 해외 실현손익 2건 포함")

    def test_complete_summary_retains_the_existing_unannotated_ui(self) -> None:
        view = self.run_summary_helper(
            {
                "total_pnl_krw": 100,
                "converted_record_count": 1,
                "unconverted_record_count": 0,
                "record_count": 1,
                "win_rate": 100,
                "summary_complete": True,
            },
            [],
        )
        self.assertTrue(view["summaryComplete"])
        self.assertEqual(view["completenessNote"], "")

    def test_renderers_use_backend_summary_and_do_not_zero_fill_raw_pnl(self) -> None:
        dashboard = (WEALTH_JS.with_name("wealth-dashboard-controller.js")).read_text(encoding="utf-8")
        render_start = dashboard.index("function renderSummary")
        render_end = dashboard.index("\n    function render(data)", render_start)
        render_body = dashboard[render_start:render_end]
        model = read_static_bundle(OWNER_MODEL)
        view = (WEALTH_JS.with_name("wealth-investment-summary-view.js")).read_text(encoding="utf-8")
        summary_body = model[model.index("function buildDashboardSummary"):model.index("window.WealthDashboardOwnerModel")]
        overview_start = dashboard.index("async function updateOverviewCardsAllTime")
        overview_end = dashboard.index("\n    function renderWithOwner", overview_start)
        overview_body = dashboard[overview_start:overview_end]
        self.assertIn("dashboardOwnerModel.buildDashboardSummary(", render_body)
        self.assertIn("buildRealizedPnlDisplaySummary(curRealized, pnlRecords", summary_body)
        self.assertNotIn("Number(r.pnl_krw || 0)", summary_body)
        self.assertIn("buildRealizedPnlDisplaySummary(pnlRes, [], true)", overview_body)
        self.assertIn("investmentSummaryView.renderRealizedPnlCaption(pnlView)", overview_body)
        self.assertIn("realizedView.completenessNote", view)
        feature = read_static_bundle(WEALTH_JS.with_name("wealth-realized-pnl-feature-controller.js"))
        monthly_start = feature.index("function renderPnlMonthlyDetail")
        monthly_end = feature.index("\n    return Object.freeze({renderRealizedPnl", monthly_start)
        monthly_body = feature[monthly_start:monthly_end]
        self.assertIn("WealthRealizedPnlView.renderMonthlyDetail", monthly_body)
        monthly_body += (WEALTH_JS.with_name("wealth-realized-pnl-view.js")).read_text(encoding="utf-8")
        self.assertNotIn("Number(cur.pnl_krw || 0)", monthly_body)
        self.assertNotIn("money(item.pnl_krw)", monthly_body)
        self.assertIn("formatOptionalRealizedPnlValue(item.pnl_krw", monthly_body)

    def test_render_with_owner_still_filters_accounts_and_holdings_before_render(self) -> None:
        script = r"""
const fs = require('fs');
const vm = require('vm');
const source = require(require('node:path').resolve('tests/static-asset-source.cjs')).readFileSync(process.argv[1], 'utf8');
const start = source.indexOf('const dashboardOwnerModel =');
const end = source.indexOf('\nconst dashboardController =', start);
if (start < 0 || end < 0) throw new Error('renderWithOwner not found');
const sandbox = {
  rawDashboard: null,
  dashboard: null,
  currentOwner: '모두',
  window: {addEventListener() {}, dispatchEvent() {}},
  allAssetRecords: [],
  accountFeature: {rawBankAccounts: [], rawSavingsAccounts: []},
  insuranceFeature: {rawInsuranceAccounts: []},
  realEstateFeature: {rawRealEstates: []},
  loadAssetRecords: () => {},
  loadLedger: () => {},
  isLedgerViewActive: () => false, // This owner-filter unit runs on the home view.
  render: data => { sandbox.result = data; },
};
vm.createContext(sandbox);
vm.runInContext(require(require('node:path').resolve('tests/static-asset-source.cjs')).readFileSync(process.argv[2], 'utf8'), sandbox);
vm.runInContext(require(require('node:path').resolve('tests/static-asset-source.cjs')).readFileSync(process.argv[3], 'utf8'), sandbox);
vm.runInContext(source.slice(start, end) + `
  this.run = window.WealthDashboardController.create({
    dashboardOwnerModel, dashboardInputs, rawDashboard, dashboard, currentOwner,
    render, loadAssetRecords, loadLedger, isLedgerViewActive,
  }).renderWithOwner;`, sandbox);
const data = {
  accounts: [{id: 'a', owner: 'A'}, {id: 'b', owner: 'B'}],
  holdings: [{id: 'ha', account_id: 'a'}, {id: 'hb', account_id: 'b'}],
};
sandbox.run(data, 'A');
process.stdout.write(JSON.stringify({
  accounts: sandbox.result.accounts.map(item => item.id),
  holdings: sandbox.result.holdings.map(item => item.id),
}));
"""
        result = subprocess.run(
            ["node", "-e", script, str(WEALTH_JS), str(OWNER_MODEL),
             str(WEALTH_JS.with_name("wealth-dashboard-controller.js"))],
            cwd=ROOT,
            capture_output=True,
            text=True,
            encoding="utf-8",
            check=True,
        )
        self.assertEqual(json.loads(result.stdout), {"accounts": ["a"], "holdings": ["ha"]})

    def test_preexisting_kb_ui_contract_markers_remain_present(self) -> None:
        self.assertIn("const kbRealizedState = {", FEATURE)
        self.assertIn("function renderKbFeedTable()", FEATURE)
        self.assertIn("function initKbRealizedUI()", FEATURE)
        self.assertIn("initKbRealizedUI();", broker_function(FEATURE, "bindEvents"))
        shell = (WEALTH_JS.with_name("wealth-app-shell-controller.js")).read_text(encoding="utf-8")
        self.assertIn("brokerImports.bindEvents();", shell)


if __name__ == "__main__":
    unittest.main()
