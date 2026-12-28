(() => {
  'use strict';
  function create(app) {
    const asyncWork = window.WealthDividendFormAsync.create(app);
    const {scheduleDividendTaxPreview, invalidate} = asyncWork;

    function updateDivFormFields() {
      const form = document.getElementById("dividendRecordForm");
      if (!form) return;
      window.WealthIncomeRecordCurrency.updateAmountFields({form, dashboard:app.dashboard,
        amountField:'amount', krwField:'amount_krw', fxId:'fxRateField', krwId:'amountKrwField',
        original:form._taxRecord});
    }

    async function openDialog(record = null, {prepareRecordControls, fetchHistoricalFxRate}) {
      const dlg = document.getElementById("dividendRecordDialog");
      const form = document.getElementById("dividendRecordForm");
      if (!dlg || !form) return;

      const opening = window.WealthIncomeFormLifecycle.beginForm(form, record, asyncWork);
      app.$("#dividendDialogTitle") && (app.$("#dividendDialogTitle").textContent = record ? "실제 배당금 수정" : "실제 배당금 추가");

      prepareRecordControls(record, {
        selectSelector: "#dividendAccountSelect", datalistSelector: "#divAccountDatalist",
        formId: "dividendRecordForm", dateSelector: "#divSplitDateWrap", updateFields: updateDivFormFields,
      });

      const today = new Date().toISOString().slice(0, 10);
      const targetDate = window.WealthIncomeFormLifecycle.normalizeDate(record ? record.date : today);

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
      if (!form.dataset.taxEstimateBound) {
        form.dataset.taxEstimateBound = 'true';
        form.addEventListener('input', scheduleDividendTaxPreview);
        form.addEventListener('change', scheduleDividendTaxPreview);
      }
      window.WealthIncomeFormLifecycle.bind({form, dialog:dlg, dateInput:dateEl, lifecycle:asyncWork,
        fetchRate:fetchHistoricalFxRate, update: () => { updateDivFormFields(); scheduleDividendTaxPreview(); }});

      if (record && record.fx_rate) {
        if (fxEl) fxEl.value = record.fx_rate;
      } else {
        await asyncWork.requestFx(targetDate, fxEl, fetchHistoricalFxRate,
          () => asyncWork.isOpenCurrent(opening) && dateEl?.value === targetDate,
          rate => { if (fxEl) fxEl.value = rate; });
      }
      if (!asyncWork.isOpenCurrent(opening)) return;

      updateDivFormFields();
      dlg.showModal();
      scheduleDividendTaxPreview();
    }




    // ── 16. 주식 매도 실현손익 관리 (Realized PnL) ──────────────────────────────

    return {openDialog,scheduleDividendTaxPreview,updateDivFormFields,invalidate};
  }
  window.WealthDividendRecordForm=Object.freeze({create});
})();
