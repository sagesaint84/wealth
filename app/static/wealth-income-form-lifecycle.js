(() => {
  'use strict';
  function create(onInvalidate = () => {}) {
    let fxRevision = 0, openRevision = 0;
    function beginOpen() { ++fxRevision; onInvalidate(); return ++openRevision; }
    function isOpenCurrent(revision) { return revision === openRevision; }
    function cancelFx() { ++fxRevision; }
    function close() { ++openRevision; cancelFx(); onInvalidate(); }
    async function requestFx(date, input, fetchRate, relevant, apply) {
      const revision = ++fxRevision;
      const current = () => revision === fxRevision && relevant();
      const rate = await fetchRate(date, input, current);
      if (!current()) return false;
      apply(rate);
      return true;
    }
    return Object.freeze({beginOpen, isOpenCurrent, cancelFx, close, requestFx});
  }

  function bind({form, dialog, dateInput, lifecycle, fetchRate, update}) {
    if (form.dataset.incomeFxBound) return;
    form.dataset.incomeFxBound = 'true';
    form.addEventListener('input', event => {
      if (['date','currency','fx_rate'].includes(event.target.name)) lifecycle.cancelFx();
    });
    form.addEventListener('change', event => {
      if (event.target.name === 'currency') lifecycle.cancelFx();
    });
    dialog.addEventListener('close', () => lifecycle.close());
    dateInput?.addEventListener('change', async () => {
      if (form.currency.value !== 'USD') return;
      const date = dateInput.value;
      await lifecycle.requestFx(date, form.fx_rate, fetchRate,
        () => dialog.open && dateInput.value === date && form.currency.value === 'USD', rate => {
          if (form.fx_rate) form.fx_rate.value = rate;
          update();
        });
    });
  }
  function beginForm(form, record, lifecycle) {
    const opening = lifecycle.beginOpen();
    form.reset();
    form.dataset.recordId = record ? record.id : '';
    return opening;
  }
  function normalizeDate(value) {
    if (typeof value !== 'string' || !/^\d{8}$/.test(value.trim())) return value;
    const date = value.trim();
    return `${date.slice(0,4)}-${date.slice(4,6)}-${date.slice(6)}`;
  }
  window.WealthIncomeFormLifecycle = Object.freeze({create, bind, beginForm, normalizeDate});
})();
