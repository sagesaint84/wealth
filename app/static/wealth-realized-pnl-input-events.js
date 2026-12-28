(() => {
  'use strict';
  function create({updatePnlFormFields}) {
    const boundRecordForms = new WeakSet();
    function bindRecordInputs() {
      const recordForm = document.getElementById('pnlRecordForm');
      if (!recordForm || boundRecordForms.has(recordForm)) return;
      boundRecordForms.add(recordForm);
      document.querySelector("#pnlRecordForm [name='currency']")?.addEventListener("change", () => {
        if (typeof updatePnlFormFields === 'function') updatePnlFormFields();
      });
      document.querySelector("#pnlRecordForm [name='pnl']")?.addEventListener("input", () => {
        if (typeof updatePnlFormFields === 'function') updatePnlFormFields();
      });
      document.querySelector("#pnlRecordForm [name='fx_rate']")?.addEventListener("input", () => {
        if (typeof updatePnlFormFields === 'function') updatePnlFormFields();
      });

    }
    return Object.freeze({bindRecordInputs});
  }
  window.WealthRealizedPnlInputEvents = Object.freeze({create});
})();
