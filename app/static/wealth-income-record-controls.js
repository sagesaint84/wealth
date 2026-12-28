(() => {
  'use strict';
  function create(app) {
    const accountControls = window.WealthIncomeAccountControls.create(app);
    const {bindAccountSelect} = accountControls;
    const {resolveIncomeRecordStock} = window.WealthIncomeStockResolution.create(app);
    function prepareRecordControls(record, { selectSelector, datalistSelector, formId, dateSelector, updateFields }) {
      accountControls.prepareAccounts(record, {selectSelector, datalistSelector});

      app.populateStockDatalists();
      app.attachStockAutoFill(formId, updateFields);
      app.setupAutoAdvancingDateInput(dateSelector);
    }

    function readIncomeRecordFields(form) {
      return {
        dateVal: (form.querySelector("[name='date']")?.value || "").trim(),
        ownerVal: (form.querySelector("[name='owner']")?.value || "모두").trim(),
        brokerVal: (form.querySelector("[name='broker']")?.value || "").trim(),
        accountNameVal: (form.querySelector("[name='account_name']")?.value || "").trim(),
        codeVal: (form.querySelector("[name='code']")?.value || "").trim().toUpperCase(),
        nameVal: (form.querySelector("[name='name']")?.value || "").trim(),
        currVal: (form.querySelector("[name='currency']")?.value || "KRW").toUpperCase(),
        fxVal: Number(form.querySelector("[name='fx_rate']")?.value || 1385.0),
        memoVal: (form.querySelector("[name='memo']")?.value || "").trim(),
      };
    }

    function captureIncomeRecordScroll(detailSelector) {
      const savedScrollY = window.scrollY || window.pageYOffset || 0;
      const savedTableScroll = document.querySelector(detailSelector)?.scrollTop ?? 0;
      return () => {
        window.scrollTo({ top: savedScrollY, behavior: "instant" });
        requestAnimationFrame(() => {
          window.scrollTo({ top: savedScrollY, behavior: "instant" });
          const newWrap = document.querySelector(detailSelector);
          if (newWrap && savedTableScroll > 0) newWrap.scrollTop = savedTableScroll;
        });
      };
    }

    return Object.freeze({prepareRecordControls, bindAccountSelect, readIncomeRecordFields,
      resolveIncomeRecordStock, captureIncomeRecordScroll});
  }
  window.WealthIncomeRecordControls = Object.freeze({create});
})();
