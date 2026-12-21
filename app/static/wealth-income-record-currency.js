(() => {
  'use strict';
  function rate(form,dashboard) { return Number(form.fx_rate.value || dashboard?.fx_rates?.USD || 1385.0); }
  function amountKrw(amount,currency,fx) { return Math.round(currency==='USD' ? amount*fx : amount); }
  function toggleFields(isUsd,fxId,krwId) {
    for(const id of [fxId,krwId]) { const field=document.getElementById(id);if(field)field.style.display=isUsd?'flex':'none'; }
  }
  window.WealthIncomeRecordCurrency=Object.freeze({rate,amountKrw,toggleFields});
})();
