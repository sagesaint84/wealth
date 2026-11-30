/* Securities account list event delegation and current account lookup. */
(() => {
  "use strict";

  function create(app, { onToggleTax, onOpenCash, onDeleteAccount, onEditAccount }) {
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

    return Object.freeze({ bindAccountList, editAccountFromRow });
  }

  window.WealthSecuritiesAccountListController = Object.freeze({ create });
})();
