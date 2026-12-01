/* UI lifecycle for securities cash and account file import. */
(() => {
  "use strict";

  function create(app) {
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

    async function importAccounts(runtime, form, file) {
      const formData = new FormData(); formData.append("file", file);
      try {
        const result = await runtime.api("/api/import-accounts", { method: "POST", body: formData });
        form.closest("dialog")?.close(); form.reset();
        runtime.toast(`증권계좌 ${result.created || 0}개를 추가했습니다.${result.duplicates ? ` 중복 ${result.duplicates}건은 건너뛰었습니다.` : ""}`);
        await runtime.loadDashboard();
      } catch (error) { runtime.toast(error.message, true); }
    }

    async function saveAccountCash(runtime, form) {
      const accountId = form.dataset.accountId;
      const cashKrw = Number(form.cash_krw.value || 0);
      const cashUsd = Number(form.cash_usd.value || 0);
      try {
        const res = await runtime.api(`/api/accounts/${accountId}/cash`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ cash_krw: cashKrw, cash_usd: cashUsd })
        });
        form.closest("dialog")?.close();
        runtime.toast(res.message);
        await runtime.loadDashboard();
      } catch (err) {
        runtime.toast(err.message, true);
      }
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
        await importAccounts(runtime, form, file);
      });
    }

    function bindAccountCash(runtime) {
      if (runtime === undefined) runtime = app;
      runtime.$("#accountCashForm")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        await saveAccountCash(runtime, form);
      });
    }

    return Object.freeze({ openAccountCashDialog, bindAccountImport, bindAccountCash });
  }

  window.WealthSecuritiesAuxDialogController = Object.freeze({ create });
})();
