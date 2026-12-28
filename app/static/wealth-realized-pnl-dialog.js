(() => {
  'use strict';
  function create({app, getTradeType, prepareRecordControls, fetchHistoricalFxRate,
    togglePnlAssetTypeFields, calcPnlReProfit, updatePnlFormFields}) {
    const lifecycle = window.WealthIncomeFormLifecycle.create();
    async function openPnlRecordDialog(record = null) {
      const dlg = document.getElementById("pnlRecordDialog");
      const form = document.getElementById("pnlRecordForm");
      if (!dlg || !form) return;

      const opening = window.WealthIncomeFormLifecycle.beginForm(form, record, lifecycle);
      app.$("#pnlDialogTitle") && (app.$("#pnlDialogTitle").textContent = record ? "매도 실현손익 수정" : "매도 실현손익 추가");

      const assetTypeEl = document.getElementById("pnlAssetTypeSelect");
      if (assetTypeEl) {
        if (record) {
          assetTypeEl.value = record.asset_type || (record.is_ipo ? "ipo" : "stock");
        } else {
          assetTypeEl.value = (getTradeType() === "ipo") ? "ipo" : "stock";
        }
      }
      togglePnlAssetTypeFields();

      prepareRecordControls(record, {
        selectSelector: "#pnlAccountSelect", datalistSelector: "#pnlAccountDatalist",
        formId: "pnlRecordForm", dateSelector: "#pnlSplitDateWrap", updateFields: updatePnlFormFields,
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
      const pnlEl = form.querySelector("[name='pnl']");
      const fxEl = form.querySelector("[name='fx_rate']");
      const pnlKrwEl = form.querySelector("[name='pnl_krw']");
      const isIpoEl = form.querySelector("[name='is_ipo']");
      const memoEl = form.querySelector("[name='memo']");

      if (dateEl) dateEl.value = targetDate;
      document.getElementById("pnlSplitDateWrap")?._syncFromNative?.();
      if (ownerEl) ownerEl.value = record ? (record.owner || "모두") : (app.currentOwner !== "모두" ? app.currentOwner : "모두");
      if (brokerEl) brokerEl.value = record ? (record.broker || "") : "";
      if (accEl) accEl.value = record ? (record.account_name || "") : "";
      if (codeEl) codeEl.value = record ? record.code : "";
      if (nameEl) nameEl.value = record ? record.name : "";
      if (currEl) currEl.value = record ? record.currency : "KRW";
      if (pnlEl) pnlEl.value = record ? record.pnl : "";
      if (pnlKrwEl) pnlKrwEl.value = record ? record.pnl_krw : "";
      if (isIpoEl) {
        if (record) {
          isIpoEl.value = record.is_ipo ? "true" : "false";
        } else {
          isIpoEl.value = (getTradeType() === "ipo") ? "true" : "false";
        }
      }
      if (memoEl) memoEl.value = record ? (record.memo || "") : "";

      window.WealthIncomeFormLifecycle.bind({form, dialog:dlg, dateInput:dateEl, lifecycle,
        fetchRate:fetchHistoricalFxRate, update:updatePnlFormFields});
      if (record && record.fx_rate) {
        if (fxEl) fxEl.value = record.fx_rate;
      } else {
        await lifecycle.requestFx(targetDate, fxEl, fetchHistoricalFxRate,
          () => lifecycle.isOpenCurrent(opening) && dateEl?.value === targetDate,
          rate => { if (fxEl) fxEl.value = rate; });
      }
      if (!lifecycle.isOpenCurrent(opening)) return;

      updatePnlFormFields();
      calcPnlReProfit();
      dlg.showModal();
    }

    return Object.freeze({openPnlRecordDialog});
  }
  window.WealthRealizedPnlDialog = Object.freeze({create});
})();
