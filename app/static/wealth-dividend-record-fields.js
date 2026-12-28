(() => {
  'use strict';
  function dividendRecordTaxInputs(form) {
    const selected = form.elements.namedItem('capital_dividend_mode')?.value || 'AUTO';
    const values = {capital_dividend_mode: selected === 'HIGH_DIVIDEND' ? 'MANUAL_OFF' : selected,
      high_dividend_mode: selected === 'HIGH_DIVIDEND' ? 'MANUAL_ON' : 'MANUAL_OFF'};
    for (const key of ['gross_amount', 'tax', 'estimated_tax_rate', 'capital_exempt_amount', 'high_dividend_amount']) {
      const value = form.elements.namedItem(key)?.value;
      values[key] = value == null || value === '' ? null : Number(value) / (key === 'estimated_tax_rate' ? 100 : 1);
    }
    return values;
  }
  function identityError({dateVal, nameVal, codeVal}) {
    return window.WealthIncomeRecordSave.identityError({dateVal, nameVal, codeVal}, {dateMessage:'입금일을 선택해 주세요.'});
  }
  function amountError(amount, inputValue) {
    return !amount && (inputValue === '' || inputValue == null) ? '배당금(입금액)을 입력해 주세요.' : null;
  }
  window.WealthDividendRecordFields = Object.freeze({dividendRecordTaxInputs, identityError, amountError});
})();
