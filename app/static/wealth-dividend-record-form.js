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

    async function openDialog(record = null, {prepareRecordControls, fetchHistoricalFxRate}) {
      const dlg = document.getElementById("dividendRecordDialog");
      const form = document.getElementById("dividendRecordForm");
      if (!dlg || !form) return;

      form.reset();
      form.dataset.recordId = record ? record.id : "";
      app.$("#dividendDialogTitle") && (app.$("#dividendDialogTitle").textContent = record ? "실제 배당금 수정" : "실제 배당금 추가");

      prepareRecordControls(record, {
        selectSelector: "#dividendAccountSelect", datalistSelector: "#divAccountDatalist",
        formId: "dividendRecordForm", dateSelector: "#divSplitDateWrap", updateFields: updateDivFormFields,
      });

      const today = new Date().toISOString().slice(0, 10);
      const targetDate = record ? record.date : today;

      const dateEl = form.querySelector("[name='date']");
      const ownerEl = form.querySelector("[name='owner']");
      const brokerEl = form.querySelector("[name='broker']");
      const accEl = form.querySelector("[name='account_name']");
      const codeEl = form.querySelector("[name='code']");
      const nameEl = form.querySelector("[name='name']");
      const currEl = form.querySelector("[name='currency']");
      const amtEl = form.querySelector("[name='amount']");
      const fxEl = form.querySelector("[name='fx_rate']");
      const amtKrwEl = form.querySelector("[name='amount_krw']");
      const memoEl = form.querySelector("[name='memo']");

      if (dateEl) dateEl.value = targetDate;
      document.getElementById("divSplitDateWrap")?._syncFromNative?.();
      if (ownerEl) ownerEl.value = record ? (record.owner || "모두") : (app.currentOwner !== "모두" ? app.currentOwner : "모두");
      if (brokerEl) brokerEl.value = record ? (record.broker || "") : "";
      if (accEl) accEl.value = record ? (record.account_name || "") : "";
      if (codeEl) codeEl.value = record ? record.code : "";
      if (nameEl) nameEl.value = record ? record.name : "";
      if (currEl) currEl.value = record ? record.currency : "KRW";
      if (amtEl) amtEl.value = record ? record.amount : "";
      if (amtKrwEl) amtKrwEl.value = record ? record.amount_krw : "";
      if (memoEl) memoEl.value = record ? (record.memo || "") : "";

      for (const field of ['capital_dividend_mode', 'gross_amount', 'tax', 'estimated_tax_rate', 'capital_exempt_amount', 'high_dividend_amount']) {
        const input = form.elements.namedItem(field);
        if (input) input.value = field === 'capital_dividend_mode' ? (record?.high_dividend_mode === 'MANUAL_ON' ? 'HIGH_DIVIDEND' : record?.[field] || 'AUTO')
          : record?.[field] == null ? '' : field === 'estimated_tax_rate' ? record[field] * 100 : record[field];
      }
      form._taxRecord = record;
      invalidate();
      if (!form.dataset.taxEstimateBound) {
        form.dataset.taxEstimateBound = 'true';
        form.addEventListener('input', scheduleDividendTaxPreview);
        form.addEventListener('change', scheduleDividendTaxPreview);
      }

      if (record && record.fx_rate) {
        if (fxEl) fxEl.value = record.fx_rate;
      } else {
        const historicalFx = await fetchHistoricalFxRate(targetDate, fxEl);
        if (fxEl && dateEl?.value === targetDate) fxEl.value = historicalFx;
      }

      // 날짜 변경 시 해당 일자의 과거 환율 자동 조회
      if (dateEl && !dateEl.dataset.fxBound) {
        dateEl.dataset.fxBound = "true";
        dateEl.addEventListener("change", async () => {
          if (form.currency.value === "USD") {
            const requestedDate = dateEl.value;
            const rate = await fetchHistoricalFxRate(requestedDate, form.fx_rate);
            if (dateEl.value !== requestedDate || form.currency.value !== "USD") return;
            if (form.fx_rate) form.fx_rate.value = rate;
            updateDivFormFields();
          }
        });
      }

      updateDivFormFields();
      dlg.showModal();
      scheduleDividendTaxPreview();
    }




    // ── 16. 주식 매도 실현손익 관리 (Realized PnL) ──────────────────────────────

    return {openDialog,scheduleDividendTaxPreview,updateDivFormFields,invalidate};
  }
  window.WealthDividendRecordForm=Object.freeze({create});
})();
