/* Securities account list rendering, event delegation, and current account lookup. */
(() => {
  "use strict";

  function create(app, { onToggleTax, onOpenCash, onDeleteAccount, onEditAccount }) {
    const securitiesAccountsView = window.WealthSecuritiesAccountsView.create({
      html: app.html, number: app.number, signClass: app.signClass, maskBrokerAccountNo: app.maskBrokerAccountNo, accountReorder: window.WealthAccountReorder,
    });
    function renderAccounts(items) {
      const container = app.$("#accountList");
      if (!container) return;
      if (!items || !items.length) {
        securitiesAccountsView.renderEmpty(container);
        return;
      }
      const displayGroups = window.WealthSecuritiesAccountListModel.prepareGroups(items, {
        calculateOwnerYearPensionTaxBenefits: (accounts) => app.calculateOwnerYearPensionTaxBenefits(accounts),
        isAccountTaxDeductible: (account) => app.isAccountTaxDeductible(account),
        readUsdRate: () => Number(app.dashboard?.fx_rates?.USD || app.dashboard?.summary?.usd_krw_rate || app.rawDashboard?.summary?.usd_krw_rate || 1400),
      });
      securitiesAccountsView.renderAccounts(container, displayGroups);
    }

    function findAccount(id) {
      return (app.dashboard?.accounts || []).find(a => a.id === id)
        || (app.rawDashboard?.accounts || []).find(a => a.id === id);
    }

    function bindAccountList() {
      app.$("#accountList")?.addEventListener("click", async (e) => {
        const toggleTaxBtn = e.target.closest("[data-toggle-tax-account-id]");
        const cashBtn = e.target.closest("[data-cash-id]");
        const delBtn = e.target.closest("[data-account-del-id]");

        if (toggleTaxBtn) {
          const id = toggleTaxBtn.dataset.toggleTaxAccountId;
          const account = findAccount(id);
          if (account) await onToggleTax(account, id);
          return;
        }
        if (cashBtn) {
          const account = findAccount(cashBtn.dataset.cashId);
          if (account) onOpenCash(account);
          return;
        }
        if (delBtn) await onDeleteAccount(delBtn);
      });
    }

    function editAccountFromRow(e, acctEditBtn) {
      e.preventDefault();
      const id = acctEditBtn.dataset.accountEditId;
      const account = findAccount(id);
      if (account) {
        onEditAccount(account);
      } else {
        console.warn("[openAccountEditDialog] 계좌를 찾을 수 없습니다:", id);
      }
    }

    return Object.freeze({ renderAccounts, bindAccountList, editAccountFromRow });
  }

  window.WealthSecuritiesAccountListController = Object.freeze({ create });
})();
