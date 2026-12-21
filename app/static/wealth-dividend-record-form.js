(() => {
  'use strict';
  function create(app) {
    let dividendTaxPreviewTimer=null,dividendTaxPreviewRevision=0;
    const dividendRecordTaxInputs=form=>window.WealthDividendRecordFields.dividendRecordTaxInputs(form);
    function invalidate() { clearTimeout(dividendTaxPreviewTimer);++dividendTaxPreviewRevision; }
    function scheduleDividendTaxPreview() {
      clearTimeout(dividendTaxPreviewTimer);
      const revision = ++dividendTaxPreviewRevision;
      const form = document.getElementById('dividendRecordForm');
      const output = document.getElementById('divRecordTaxPreview');
      if (!form || !output) return;
      output.textContent = '예상 금액 계산 중…';
      dividendTaxPreviewTimer = setTimeout(async () => {
        const values = Object.fromEntries(new FormData(form));
        const payload = {...values, ...dividendRecordTaxInputs(form), amount: Number(values.amount || 0),
          fee: form._taxRecord?.fee ?? 0, fx_rate: Number(values.fx_rate || 1),
          ...(form._taxRecord?.event_identity ? {event_identity: form._taxRecord.event_identity} : {})};
        try {
          const result = await app.api('/api/actual-dividends/estimate', {method:'POST',
            headers:{'Content-Type':'application/json'}, body:JSON.stringify(payload)});
          if (revision !== dividendTaxPreviewRevision || !form.closest('dialog')?.open) return;
          const fmt = value => Number(value).toLocaleString('ko-KR', {maximumFractionDigits:values.currency === 'USD' ? 2 : 0});
          output.textContent = `${result.tax_type_label} · ${result.estimated ? '예상 ' : ''}세전 ${fmt(result.gross_amount)} / 세금 ${fmt(result.tax)} ${values.currency} · 자산관리용 추정${result.high_dividend_qualification?.status === 'official_qualified' ? ` · 공식 고배당기업 근거 (${result.high_dividend_qualification.business_year ?? '연도 미확인'} 사업연도)` : result.high_dividend_selected ? ' · 공식 자격 미확인' : ''}`;
        } catch (_) {
          if (revision === dividendTaxPreviewRevision) output.textContent = '예상 계산을 불러오지 못했습니다. 실제 입금액은 그대로 저장할 수 있습니다.';
        }
      }, 350);
    }

    function updateDivFormFields() {
      const form = document.getElementById("dividendRecordForm");
      if (!form) return;
      const isUsd = form.currency.value === "USD";
      window.WealthIncomeRecordCurrency.toggleFields(isUsd,'fxRateField','amountKrwField');

      const amt = Number(form.amount.value || 0);
      const fx = window.WealthIncomeRecordCurrency.rate(form,app.dashboard);
      const original = form._taxRecord;
      if (original && Number(original.amount) === amt && original.currency === form.currency.value
          && (!isUsd || Number(original.fx_rate) === fx)) {
        form.amount_krw.value = original.amount_krw;
        return;
      }
      form.amount_krw.value = window.WealthIncomeRecordCurrency.amountKrw(amt,form.currency.value,fx);
    }

    return {scheduleDividendTaxPreview,updateDivFormFields,invalidate};
  }
  window.WealthDividendRecordForm=Object.freeze({create});
})();
