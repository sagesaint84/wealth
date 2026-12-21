(() => {
  'use strict';
  function numberValue(id) {
    const el=document.getElementById(id);if(!el || el.value==='')return 0;
    const value=Number(el.value);return Number.isFinite(value)?value:NaN;
  }
  function boolValue(id) { return Boolean(document.getElementById(id)?.checked); }
  function rawValues(form,names) { return Object.fromEntries(names.map(name=>[name,form.elements[name].value])); }
  window.WealthFormValues=Object.freeze({numberValue,boolValue,rawValues});
})();
