(() => {
  'use strict';
  function create({app, refreshClearedIncome}) {
    const boundImports = new WeakSet();
    function bindIncomeImport({ formId, inputId, endpoint, successMessage, errorMessage, reload }) {
      const form = document.getElementById(formId);
      if (form && !boundImports.has(form)) {
        boundImports.add(form);
        let pending = false;
        form.addEventListener("submit", async (e) => {
          e.preventDefault();
          if (pending) return;
          const fileInput = document.getElementById(inputId);
          if (!fileInput || !fileInput.files.length) {
            app.toast("가져올 엑셀 또는 CSV 파일을 선택하세요.", true);
            return;
          }
          const formData = new FormData();
          formData.append("file", fileInput.files[0]);

          pending = true;
          try {
            const res = await app.api(endpoint, {
              method: "POST",
              body: formData,
            });
            form.closest("dialog")?.close();
            fileInput.value = "";
            app.toast(res.message || successMessage);
            await reload();
            await app.updateOverviewCardsAllTime(app.currentOwner);
          } catch (err) {
            app.toast(err.message || errorMessage, true);
          } finally {
            pending = false;
          }
        });
      }
    }

    function clearIncomeRecords(kind, { confirmMessage, buttonSelector, endpoint }) {
      if (!confirm(confirmMessage)) return;
      const button = app.$(buttonSelector);
      app.action(button, () => app.api(endpoint, { method: "POST" }),
        () => refreshClearedIncome(kind));
    }

    return Object.freeze({bindIncomeImport, clearIncomeRecords});
  }
  window.WealthIncomeBulkActions = Object.freeze({create});
})();
