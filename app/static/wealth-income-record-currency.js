(() => {
  'use strict';
  function validRate(value) {
    if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return null;
    const rate = Number(value);
    return Number.isFinite(rate) && rate > 0 ? rate : null;
  }
  function resolveRate(...values) {
    for (const value of values) {
      const rate = validRate(value);
      if (rate !== null) return rate;
    }
    return 1385;
  }
  function rate(form,dashboard) { return resolveRate(form.fx_rate.value, dashboard?.fx_rates?.USD); }
  function amountKrw(amount,currency,fx) { return Math.round(currency==='USD' ? amount*fx : amount); }
  function toggleFields(isUsd,fxId,krwId) {
    for(const id of [fxId,krwId]) { const field=document.getElementById(id);if(field)field.style.display=isUsd?'flex':'none'; }
  }
  window.WealthIncomeRecordCurrency=Object.freeze({validRate,resolveRate,rate,amountKrw,toggleFields});
})();
