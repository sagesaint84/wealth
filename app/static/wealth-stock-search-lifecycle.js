(() => {
  'use strict';
  function create({form, codeInput, nameInput, currSelect, pnlDialog}) {
  let searchGeneration = 0;
  let searchTimer = null;
  function scheduleSearch(callback, delay) {
    searchTimer = setTimeout(callback, delay);
  }
  function invalidateSearch() {
    searchGeneration++;
    clearTimeout(searchTimer);
    searchTimer = null;
  }
  function searchSnapshot() {
    return { generation: searchGeneration, code: codeInput?.value,
      name: nameInput?.value, currency: currSelect?.value };
  }
  function isCurrentSearch(request) {
    return request.generation === searchGeneration && form.isConnected &&
      (!pnlDialog || pnlDialog.open) &&
      request.code === codeInput?.value && request.name === nameInput?.value &&
      request.currency === currSelect?.value;
  }
  form._stockInvalidateSearch = invalidateSearch;
  form.addEventListener('reset', invalidateSearch);
  currSelect?.addEventListener('change', invalidateSearch);
  pnlDialog?.addEventListener('close', () => {
    if (!pnlDialog.open) invalidateSearch();
  });

    return Object.freeze({invalidateSearch, searchSnapshot, isCurrentSearch, scheduleSearch});
  }
  window.WealthStockSearchLifecycle = Object.freeze({create});
})();
