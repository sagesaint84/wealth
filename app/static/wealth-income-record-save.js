(() => {
  'use strict';
  function identityError({dateVal, nameVal, codeVal}, {dateMessage, requireName = false, nameMessage} = {}) {
    if (!dateVal) return dateMessage;
    if (requireName && !nameVal) return nameMessage;
    if (!requireName && !nameVal && !codeVal) return '종목명 또는 종목코드를 입력해 주세요.';
    return null;
  }
  function create(app) {
    const guard = window.WealthOperationFeedback.createSaveGuard(app);
    async function save({endpoint, id, payload, dialogId, successMessage, refresh, restoreScroll}) {
      if (!guard.tryStart()) return;
      try {
        const url = id ? `${endpoint}/${id}` : endpoint;
        const result = await window.WealthOperationFeedback.requestJson(app, url, id ? 'PUT' : 'POST', payload);
        document.getElementById(dialogId)?.close();
        app.toast(result.message || successMessage);
        await refresh();
        restoreScroll?.();
      } catch (error) {
        app.toast(error.message, true);
      } finally {
        guard.finish();
      }
    }
    return Object.freeze({get pending() { return guard.pending; }, save});
  }
  window.WealthIncomeRecordSave = Object.freeze({create, identityError});
})();
