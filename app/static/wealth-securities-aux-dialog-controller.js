/* UI lifecycle for securities cash and account file import. */
(() => {
  "use strict";

  function create(app, { onImport, onSaveCash }) {
    function openAccountCashDialog(account) {
      const form = app.$("#accountCashForm");
      if (!form || !account) return;
      form.reset();
      form.dataset.accountId = account.id;
      app.$("#accountCashDialogTitle").textContent = `[${account.broker} · ${account.name}] 예수금 입력 / 수정`;
      form.cash_krw.value = account.cash_krw || "";
      form.cash_usd.value = account.cash_usd || "";
      app.$("#accountCashDialog")?.showModal();
    }

    function bindAccountImport(runtime) {
      if (runtime === undefined) runtime = app;
      document.getElementById("accountImportBtn")?.addEventListener("click", () => {
        document.getElementById("accountImportDialog")?.showModal();
      });
      runtime.$("#accountImportForm")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const file = runtime.$("#accountImportFile")?.files[0];
        if (!file) return;
        await onImport(runtime, form, file);
      });
    }

    function bindAccountCash(runtime) {
      if (runtime === undefined) runtime = app;
      runtime.$("#accountCashForm")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        await onSaveCash(runtime, form);
      });
    }

    return Object.freeze({ openAccountCashDialog, bindAccountImport, bindAccountCash });
  }

  window.WealthSecuritiesAuxDialogController = Object.freeze({ create });
})();
