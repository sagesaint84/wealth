from __future__ import annotations

import unittest
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
SUMMARY_JS = ROOT / "app" / "static" / "wealth-account-section-summary.js"
LOADER_JS = ROOT / "app" / "static" / "wealth-accountinfo-owner-options.js"


class AccountSectionSummary106BFrontendTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.summary_js = SUMMARY_JS.read_text(encoding="utf-8")
        cls.loader_js = LOADER_JS.read_text(encoding="utf-8")
        cls.account_feature = '\n'.join((ROOT / 'app/static' / name).read_text(encoding='utf-8') for name in (
            'wealth-banking-list-controller.js', 'wealth-banking-list-model.js', 'wealth-banking-view.js',
        ))

    def test_loader_registers_versioned_summary_script_once(self) -> None:
        self.assertIn("wealthAccountSectionSummaryScript", self.loader_js)
        self.assertRegex(
            self.loader_js,
            r"script\.src = '/static/wealth-account-section-summary\.js\?v=[A-Za-z0-9][A-Za-z0-9._-]*';",
        )
        self.assertIn("window.WealthAccountSectionSummary", self.loader_js)

    def test_securities_summary_has_requested_account_and_asset_metrics(self) -> None:
        for marker in ("총 증권계좌", "총 증권자산", "주식자산", "예수금"):
            self.assertIn(marker, self.summary_js)
        self.assertIn("stock_value_krw", self.summary_js)
        self.assertIn("market_value_krw", self.summary_js)
        self.assertIn("cash_krw", self.summary_js)
        self.assertIn("cash_usd", self.summary_js)

    def test_bank_summary_separates_real_accounts_from_loan_agreements(self) -> None:
        for marker in ("전체 은행계좌", "자유입출금", "예·적금", "대출·한도약정"):
            self.assertIn(marker, self.summary_js)
        self.assertIn("const bankAccounts = [...banks, ...savings]", self.summary_js)
        self.assertIn("bankAccounts.length", self.summary_js)
        self.assertIn("agreements.length", self.summary_js)
        self.assertNotIn("const allItems = [...banks, ...savings, ...loans]", self.summary_js)

    def test_bank_summary_counts_legacy_credit_line_bank_accounts_as_agreements(self) -> None:
        self.assertIn("const creditLineBanks = banks.filter", self.summary_js)
        self.assertIn("number(item?.balance) < 0 || number(item?.limit_amount) > 0", self.summary_js)
        self.assertIn("const agreements = [...loans, ...creditLineBanks]", self.summary_js)
        self.assertIn("overdraft_bank_account_id", self.summary_js)
        self.assertIn("!linkedBankIds.has(text(item?.id))", self.summary_js)

    def test_bank_summary_uses_actual_debt_not_agreement_count_as_debt(self) -> None:
        self.assertIn("const totalCombinedDebt = totalPureLoan + totalMinusDebt", self.account_feature)
        self.assertIn("Math.abs(Number(b.balance) || 0)", self.account_feature)
        self.assertIn('window.WealthFormat.formatWon(totalCombinedDebt)', self.account_feature)

    def test_bank_summary_dedupes_linked_overdraft_debt(self) -> None:
        self.assertIn("const representedOverdraftBanks = new Set", self.account_feature)
        self.assertIn("l.loan_type === 'minus'", self.account_feature)
        self.assertIn("Number(l.current_balance) > 0", self.account_feature)
        self.assertIn("representedOverdraftBanks.has", self.account_feature)
        self.assertIn("unrepresentedMinusBanks.reduce", self.account_feature)

    def test_bank_visible_counts_follow_actual_accounts_and_separate_agreements(self) -> None:
        self.assertIn("syncBankCountBadges(bankAccounts.length, agreements.length)", self.summary_js)
        self.assertNotIn("bankingTabCount", self.summary_js)
        self.assertIn("['allBankCount', actualAccountCount]", self.summary_js)
        self.assertIn("['loansCount', agreementCount]", self.summary_js)

    def test_summary_follows_family_owner_filter_and_shows_breakdown_for_all(self) -> None:
        self.assertIn(".family-tab.active[data-owner]", self.summary_js)
        self.assertIn("filterOwner", self.summary_js)
        self.assertIn("owner === '모두' ? ownerBreakdown", self.summary_js)
        self.assertIn("소유자별 계좌", self.summary_js)
        self.assertNotIn("ownerBreakdown(bankAccounts)", self.summary_js)
        self.assertNotIn("bankAccountSectionSummary", self.summary_js)
        self.assertIn("bankAccountSummarySub", self.summary_js)

    def test_summary_refresh_uses_complete_dashboard_for_bank_composition(self) -> None:
        self.assertIn("loadedDashboard.accounts || []", self.summary_js)
        self.assertIn("const snapshot = shared?.read()", self.summary_js)
        self.assertIn("snapshot?.source", self.summary_js)
        self.assertIn("snapshot?.owner || currentOwner()", self.summary_js)
        self.assertNotIn("jsonFetch('/api/savings')", self.summary_js)
        self.assertIn("renderBankSummary(loadedDashboard, owner)", self.summary_js)
        self.assertNotIn("fetch(", self.summary_js)

    def test_summary_uses_data_revision_instead_of_observing_rendered_dom(self) -> None:
        self.assertIn("'wealth:dashboard-data'", self.summary_js)
        self.assertIn("WealthVisibleRenderQueue.create", self.summary_js)
        self.assertNotIn("MutationObserver", self.summary_js)
        self.assertIn("renderQueue?.clear()", self.summary_js)
        self.assertIn("host.innerHTML === markup", self.summary_js)

    def test_ipo_sale_bridge_is_loaded_once_from_summary_module(self) -> None:
        self.assertIn("wealthIpoSaleBridgeScript", self.summary_js)
        self.assertRegex(
            self.summary_js,
            r"script\.src = '/static/wealth-ipo-sale-bridge\.js\?v=[A-Za-z0-9][A-Za-z0-9._-]*';",
        )
        self.assertIn("window.WealthIpoSaleBridge", self.summary_js)

    def test_pdf_reported_balance_is_not_reused_as_broker_cash(self) -> None:
        self.assertNotIn("reported_balance_krw", self.summary_js)
        self.assertIn("주식자산 + 예수금", self.summary_js)
        self.assertIn("$${", self.summary_js)


if __name__ == "__main__":
    unittest.main()
