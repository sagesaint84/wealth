(() => {
  "use strict";

  function create(app, shared) {
    const {
      bindMonthNavigation,
      beginIncomeRead,
      bindIncomeImport,
      captureIncomeRecordScroll,
      clearIncomeRecords,
      fetchHistoricalFxRate,
      getIncomeDetailSortOrder,
      isCurrentIncomeRead,
      prepareRecordControls,
      readIncomeRecordFields,
      resolveIncomeRecordStock,
      sortIncomeDetailRows,
      syncIncomeMonthNavUI,
      updateIncomePeriod,
    } = shared;

    let currentPnlSortField = 'date';
    let currentPnlSortOrder = 'desc'; // 'asc' | 'desc'

    let pnlData = null;
    const _initPnlKst = getKstYearMonth();
    let selectedPnlMonth = null;
    let scopedPnlRecords = [];
    let selectedPnlYear = String(_initPnlKst.year);
    let currentPnlTradeType = "all"; // 'all' | 'ipo'

    const pnlState = {
      get year() { return selectedPnlYear; }, set year(v) { selectedPnlYear = v; },
      get month() { return selectedPnlMonth; }, set month(v) { selectedPnlMonth = v; },
      get tradeType() { return currentPnlTradeType; }, set tradeType(v) { currentPnlTradeType = v; },
      get data() { return pnlData; }, set data(v) { pnlData = v; },
      get scoped() { return scopedPnlRecords; }, set scoped(v) { scopedPnlRecords = v; },
      get sortField() { return currentPnlSortField; },
      get sortOrder() { return currentPnlSortOrder; },
    };
    const assetForm = window.WealthPnlAssetForm.create(app);
    const {calcPnlReProfit,onSelectPnlRealEstate,togglePnlAssetTypeFields} = assetForm;
    const {openPnlRecordDialog, updatePnlFormFields, saveRealizedPnlRecord, bindRecordInputs} =
      window.WealthRealizedPnlFormController.create({
        app, shared, assetForm, getTradeType: () => currentPnlTradeType,
        reload: () => loadRealizedPnl(app.currentOwner, selectedPnlYear, currentPnlTradeType),
      });

    const loadRealizedPnl = window.WealthRealizedPnlLoader.create({
      app, state:pnlState, beginIncomeRead, isCurrentIncomeRead,
      render: data => window.renderRealizedPnl(data), updatePnlYearOptions,
    });

    function updatePnlYearOptions(years) {
      const sel = document.getElementById("pnlYearSelect");
      if (!sel) return;
      const allYears = Array.from(new Set([new Date().getFullYear().toString(), ...years])).sort().reverse();

      window.WealthSelectOptionsView.renderYears(sel, allYears, { includeAll: true });
      syncPnlYearSelect();
    }

    const formatOptionalTossWtsFxDisplay = window.WealthRealizedPnlView.formatOptionalTossWtsFxDisplay;
    const formatOptionalRealizedPnlValue = (value, formatter) =>
      window.WealthRealizedPnlView.formatOptionalRealizedPnlValue(value, formatter, app.finiteRealizedPnlNumber);

    const {renderRealizedPnl, renderPnlMonthlyDetail} = window.WealthRealizedPnlRenderer.create({
      app, state:pnlState, syncPnlMonthNavUI, syncPnlYearSelect, sortIncomeDetailRows,
      formatOptionalRealizedPnlValue, formatOptionalTossWtsFxDisplay,
    });

    function sortPnlDetail(pnlTh) {
      const sortField = pnlTh.dataset.pnlSort;
      currentPnlSortOrder = getIncomeDetailSortOrder(sortField, currentPnlSortField, currentPnlSortOrder);
      currentPnlSortField = sortField;
      renderPnlMonthlyDetail(selectedPnlMonth, window.WealthUnifiedTimeseries?.getDetail('pnl') || null);
    }

    function submitPnl(e) {
      e.preventDefault();
      if (typeof saveRealizedPnlRecord === 'function') {
        saveRealizedPnlRecord();
      }
    }

    function addPnl() {
      window.openPnlRecordDialog();
    }

    const {openPnlImport, clearPnl, editPnl, deletePnl, bindPnlRecordForms} =
      window.WealthRealizedPnlRecordActions.create({
        app, state:pnlState, loadRealizedPnl, clearIncomeRecords, captureIncomeRecordScroll,
        bindIncomeImport, bindRecordInputs,
      });

    const navigation = window.WealthRealizedPnlNavigation.create({
      app, state:pnlState, syncIncomeMonthNavUI, updateIncomePeriod, bindMonthNavigation, loadRealizedPnl,
    });
    function syncPnlMonthNavUI(...args) { return navigation.syncPnlMonthNavUI(...args); }
    function syncPnlYearSelect(...args) { return navigation.syncPnlYearSelect(...args); }
    const {setSelectedPnlPeriod, initPnlMonthNavListeners, selectPnlType, selectPnlBar,
      clearPnlMonth, bindPnlYearSelect} = navigation;
    navigation.bindScope();

    return {
      publicActions: {
        syncPnlMonthNavUI,
        syncPnlYearSelect,
        loadRealizedPnl,
        updatePnlYearOptions,
        renderRealizedPnl,
        formatOptionalTossWtsFxDisplay,
        formatOptionalRealizedPnlValue,
        renderPnlMonthlyDetail,
        calcPnlReProfit,
        onSelectPnlRealEstate,
        togglePnlAssetTypeFields,
        openPnlRecordDialog,
        updatePnlFormFields,
        saveRealizedPnlRecord,
        initPnlMonthNavListeners,
        setSelectedPnlPeriod,
      },
      actions: {
        sortPnlDetail,
        submitPnl,
        selectPnlType,
        addPnl,
        openPnlImport,
        clearPnl,
        editPnl,
        deletePnl,
        selectPnlBar,
        clearPnlMonth,
      },
      legacyState: {
        get currentPnlTradeType() { return currentPnlTradeType; },
        set currentPnlTradeType(value) { currentPnlTradeType = value; },
        get pnlData() { return pnlData; },
        set pnlData(value) { pnlData = value; },
        get selectedPnlMonth() { return selectedPnlMonth; },
        set selectedPnlMonth(value) { selectedPnlMonth = value; },
        get selectedPnlYear() { return selectedPnlYear; },
        set selectedPnlYear(value) { selectedPnlYear = value; },
      },
      bindPnlRecordForms,
      bindPnlYearSelect,
      reloadAfterClear: () => loadRealizedPnl(app.currentOwner, selectedPnlYear, currentPnlTradeType),
    };
  }

  window.WealthRealizedPnlFeatureController = { create };
})();
