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
  window.WealthDividendRecordFields = Object.freeze({ dividendRecordTaxInputs });
})();
