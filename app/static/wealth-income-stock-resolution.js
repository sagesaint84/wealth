(() => {
  'use strict';
  function create(app) {
    async function resolveIncomeRecordStock(form, recordId, nameVal, currVal) {
      // Submit owns this lookup. A pending autocomplete must not change the
      // fields while the save is waiting for the same stock search.
      form._stockInvalidateSearch?.();
      const scope = window.WealthFormReadScope.create(form, {
        recordId,
        capture: form => Array.from(form.elements, field => ({field, value:field.value, checked:field.checked})),
        matches: (form, fields) => form.elements.length === fields.length &&
          fields.every(({field, value, checked}, i) => form.elements[i] === field &&
            field.checked === checked && (field.readOnly || field.name === 'fx_rate' || field.value === value)),
      });
      let searchRes;
      try {
        searchRes = await window.WealthStockAutocomplete.lookupConfirmed(app.api, nameVal);
      } catch (_) {
        // The save continuation asks for an explicit code when lookup fails.
      }

      // Apply in the save continuation so a newer edit cannot interleave.
      return () => {
        const current = scope.isCurrent();
        scope.dispose();
        if (!current) return null;

        if (!searchRes) {
          const isIpo = form.querySelector("[name='asset_type']")?.value === 'ipo' ||
            form.querySelector("[name='is_ipo']")?.value === 'true';
          if (isIpo) return {codeVal: '', currVal};
          app.toast('종목을 검색 결과에서 선택하거나 종목코드를 입력해 주세요.', true);
          return null;
        }
        const codeVal = searchRes.code;
        if (codeVal) {
          const codeInput = form.querySelector("[name='code']");
          const currencyInput = form.querySelector("[name='currency']");
          if (codeInput) codeInput.value = codeVal;
          if (searchRes.currency && currencyInput) {
            currencyInput.value = searchRes.currency;
            currVal = searchRes.currency;
          }
        }
        return {codeVal, currVal};
      };
    }

    return Object.freeze({resolveIncomeRecordStock});
  }
  window.WealthIncomeStockResolution = Object.freeze({create});
})();
