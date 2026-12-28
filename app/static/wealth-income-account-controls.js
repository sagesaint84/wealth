(() => {
  'use strict';
  function create(app) {
    const boundAccounts = new WeakMap();
    function prepareAccounts(record, {selectSelector, datalistSelector}) {
      const accounts = app.dashboard?.accounts || [];
      const acctSel = app.$(selectSelector);
      if (acctSel) {
        window.WealthSelectOptionsView.renderRecordAccounts(acctSel, accounts);

        const matchedAcct = accounts.find(a => record?.account_id && a.id === record.account_id)
          || accounts.find(a => record?.destination_account_id && a.id === record.destination_account_id)
          || accounts.find(a => record?.broker && a.broker === record.broker && record?.account_name && a.name === record.account_name);
        acctSel.value = matchedAcct ? matchedAcct.id : "";
      }

      const acctDatalist = app.$(datalistSelector);
      if (acctDatalist) window.WealthSelectOptionsView.renderAccountNames(acctDatalist, accounts);

    }

    function bindAccountSelect(accountSelector, formSelector) {
      const select = app.$(accountSelector);
      if (!select) return;
      if (boundAccounts.has(select)) {
        boundAccounts.set(select, formSelector);
        return;
      }
      boundAccounts.set(select, formSelector);
      select.addEventListener("change", (e) => {
        const sel = e.target;
        const form = app.$(boundAccounts.get(select));
        if (!form || !sel) return;
        window.WealthAccountSelection.applyAccountSelection(sel, form);
      });
    }

    return Object.freeze({prepareAccounts, bindAccountSelect});
  }
  window.WealthIncomeAccountControls = Object.freeze({create});
})();
