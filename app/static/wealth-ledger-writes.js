(() => {
  'use strict';

  function create({ window, jsonRequestClient, toast }) {
    async function saveLedgerRecord({ endpoint, id, payload, created, updated, afterSave, errorPrefix }) {
      try {
        const url = id ? `${endpoint}/${id}` : endpoint;
        await window.WealthOperationFeedback.requestJson(jsonRequestClient, url, id ? "PUT" : "POST", payload);
        toast(id ? updated : created);
        await afterSave();
      } catch (error) {
        alert(`${errorPrefix}: ${error.message}`);
      }
    }

    return { saveLedgerRecord };
  }

  window.WealthLedgerWrites = Object.freeze({ create });
})();
