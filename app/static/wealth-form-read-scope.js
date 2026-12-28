(() => {
  'use strict';
  function create(form, {recordId, capture, matches}) {
    const dialog = form.closest('dialog');
    const wasOpen = dialog?.open;
    const snapshot = capture(form);
    const lifetime = new AbortController();
    const invalidate = () => lifetime.abort();
    for (const event of ['reset', 'input', 'change']) {
      form.addEventListener(event, invalidate, {signal:lifetime.signal});
    }
    dialog?.addEventListener('close', invalidate, {signal:lifetime.signal});
    function isCurrent() {
      return !lifetime.signal.aborted && form.isConnected && form.dataset.recordId === recordId &&
        form.closest('dialog') === dialog && dialog?.open === wasOpen && matches(form, snapshot);
    }
    return Object.freeze({isCurrent, dispose:invalidate});
  }
  window.WealthFormReadScope = Object.freeze({create});
})();
