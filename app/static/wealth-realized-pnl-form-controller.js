(() => {
  "use strict";
  function create({app, shared, getTradeType, reload, assetForm}) {
    const {prepareRecordControls, fetchHistoricalFxRate, readIncomeRecordFields,
      resolveIncomeRecordStock, captureIncomeRecordScroll} = shared;
    const {calcPnlReProfit, togglePnlAssetTypeFields} = assetForm;
    function updatePnlFormFields() {
      const form = document.getElementById("pnlRecordForm");
      if (!form) return;
      window.WealthIncomeRecordCurrency.updateAmountFields({form, dashboard:app.dashboard,
        amountField:'pnl', krwField:'pnl_krw', fxId:'pnlFxRateField', krwId:'pnlAmountKrwField'});
    }

    const {saveRealizedPnlRecord} = window.WealthRealizedPnlRecordSave.create({
      app, readIncomeRecordFields, resolveIncomeRecordStock, captureIncomeRecordScroll, reload,
    });

    const {openPnlRecordDialog} = window.WealthRealizedPnlDialog.create({
      app, getTradeType, prepareRecordControls, fetchHistoricalFxRate,
      togglePnlAssetTypeFields, calcPnlReProfit, updatePnlFormFields,
    });
    const {bindRecordInputs} = window.WealthRealizedPnlInputEvents.create({updatePnlFormFields});
    return {openPnlRecordDialog, updatePnlFormFields, saveRealizedPnlRecord, bindRecordInputs};
  }
  window.WealthRealizedPnlFormController = {create};
})();
