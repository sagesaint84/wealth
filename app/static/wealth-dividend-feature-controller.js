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

    let currentDivSortField = 'date';
    let currentDivSortOrder = 'desc';

    const dividendRecordTaxInputs=form=>window.WealthDividendRecordFields.dividendRecordTaxInputs(form);
    const dividendForm=window.WealthDividendRecordForm.create(app);
    const {scheduleDividendTaxPreview,updateDivFormFields}=dividendForm;
    const {saveActualDividendRecord, deleteDividend} = window.WealthDividendRecordMutations.create({
      app, getYear: () => selectedDividendYear, getActual: () => actualDividendData,
      loadDividends: (...args) => loadDividends(...args), dividendRecordTaxInputs,
      readIncomeRecordFields, resolveIncomeRecordStock, captureIncomeRecordScroll,
    });

    let currentDividendMode = 'actual'; // 'estimated' | 'actual'
    const forecastState = {dividendData:null, dividendDataOwner:null, dividendDataEpoch:-1, lastWtsRefresh:null};
    let actualDividendData = null;
    const _initDivKst = getKstYearMonth();
    let selectedDividendMonth = null;
    let wtsAnnualRead = 0;
    const dividendReads = window.WealthDividendReadState.create({
      getOwner: () => app.currentOwner,
      getEpoch: () => app.startupReadEpoch,
      today: () => window.WealthDividendForecastModel.kstToday(),
      api: (url, options) => app.api(url, options),
      ensureWtsReady: () => window.WealthTossWtsReadiness.ensureRuntimeReady(),
      onChange: () => {
        if (currentDividendMode === 'estimated' && forecastState.dividendDataOwner === app.currentOwner && forecastState.dividendData)
          window.renderDividends(forecastState.dividendData);
      },
    });
    const loadWtsReports = options => dividendReads.loadReports(options);
    const {loadTossIncome} = window.WealthDividendApiComparison.create(app, () => currentDividendMode);
    const incomeSources = window.WealthBrokerUI.create({document, html:app.html});
    incomeSources.bindSourceTabs([
      {key:'wts', tabId:'btnTabIncomeToss', cardId:'tossWtsIncomeSection', display:'flex'},
      {key:'api', tabId:'btnTabIncomeTossApi', cardId:'tossIncomeApiCard'}
    ], 'wts');
    document.getElementById('btnRefreshIncomeTossApi')?.addEventListener('click',
      () => void loadTossIncome({show:true, force:true}));
    const forecastSchedule = data => {
      const today = window.WealthDividendForecastModel.kstToday();
      const schedule = window.WealthDividendForecastModel.futureSchedule(data, today, {includeEstimates:true});
      const owner = app.currentOwner;
      return window.WealthTossDividendReconciliation.composeForecast(schedule, {
        owner, today, fx:Number(app.dashboard?.fx_rates?.USD) || 1385,
        accounts:app.dashboard?.accounts || [], holdings:app.dashboard?.holdings || [],
        reports:dividendReads.reportsFor(owner), receipts:dividendReads.receiptsFor(owner),
      });
    };

    let selectedDividendYear = String(_initDivKst.year);

    function syncDividendMonthNavUI(...args) { return navigation.syncDividendMonthNavUI(...args); }
    function setSelectedDividendPeriod(...args) { return navigation.setSelectedDividendPeriod(...args); }

    const normalizeMonthlyDividendSchedule = window.WealthDividendSummaryView.normalizeMonthlyDividendSchedule;

    const loadDividends = window.WealthEstimatedDividendLoader.create({
      app, state: forecastState, getMode: () => currentDividendMode, dividendReads, loadWtsReports,
      beginIncomeRead, isCurrentIncomeRead,
    });

    function preparedActualDividendResponse(prepared, owner, year) {
      return window.WealthDividendRead.preparedResponse(prepared, {
        owner, year, currentOwner: app.currentOwner, selectedYear: selectedDividendYear,
        mode: currentDividendMode, epoch: app.startupReadEpoch,
        scope: window.WealthUnifiedTimeseries?.dividendScopeKey()
      });
    }

    const loadActualDividends = window.WealthActualDividendLoader.create({
      app, getYear: () => selectedDividendYear, getMode: () => currentDividendMode,
      beginIncomeRead, isCurrentIncomeRead, preparedActualDividendResponse,
      setData: data => { actualDividendData = data; }, renderActualDividends: data => renderActualDividends(data), updateDividendYearOptions,
    });

    function updateDividendYearOptions(years) {
      const sel = document.getElementById("dividendYearSelect");
      if (!sel) return;
      const currentVal = selectedDividendYear;
      const allYears = Array.from(new Set([new Date().getFullYear().toString(), ...years])).sort().reverse();

      window.WealthSelectOptionsView.renderYears(sel, allYears, { includeAll: true });
      if (allYears.includes(currentVal) || currentVal === 'all') {
        sel.value = currentVal;
      }
    }

    window.addEventListener('wealth:colors', () => {
      if (currentDividendMode === 'estimated' && forecastState.dividendData && forecastState.dividendDataOwner === app.currentOwner)
        renderDividends(forecastState.dividendData);
    });
    let forecastActualReadKey = null;
    function loadForecastActualTotal() {
      const owner = app.currentOwner, year = selectedDividendYear;
      const key = JSON.stringify([owner, year]);
      if (forecastActualReadKey === key) return;
      forecastActualReadKey = key;
      const target = document.getElementById('divYield');
      if (target) target.textContent = '조회 중';
      app.api(`/api/actual-dividends?owner=${encodeURIComponent(owner)}&year=${encodeURIComponent(year || '')}&include_tax_evidence=false`)
        .then(res => {
          if (currentDividendMode !== 'estimated' || owner !== app.currentOwner || year !== selectedDividendYear) return;
          const rows = window.WealthDividendSummaryView.selectDividendRecords(res.records, year, owner);
          if (target) target.textContent = app.money(rows.reduce((sum, row) => sum + Number(row.amount_krw || 0), 0));
        }).catch(() => {
          if (forecastActualReadKey === key) forecastActualReadKey = null;
          if (currentDividendMode === 'estimated' && owner === app.currentOwner && year === selectedDividendYear && target)
            target.textContent = '조회 실패';
        });
    }

    const dividendViewState = {
      get mode() { return currentDividendMode; },
      get year() { return selectedDividendYear; },
      get month() { return selectedDividendMonth; },
      get estimated() { return forecastState.dividendData; },
      get actual() { return actualDividendData; },
      get sortField() { return currentDivSortField; },
      get sortOrder() { return currentDivSortOrder; },
    };
    const {renderDividends, attachEstimatedDividendTooltip, renderMonthlyDividendDetail,
      renderActualDividends, renderActualDividendDetail} = window.WealthDividendScreenRenderer.create({
      app, state:dividendViewState, forecastSchedule, syncDividendMonthNavUI, loadForecastActualTotal,
      selectDividendBar, sortIncomeDetailRows, resetActualRead: () => { forecastActualReadKey = null; },
    });

    const openDividendRecordDialog = record => dividendForm.openDialog(record, {prepareRecordControls, fetchHistoricalFxRate});

    function initDividendMonthNavListeners(...args) { return navigation.initDividendMonthNavListeners(...args); }

    function sortDividendDetail(divTh) {
      const sortField = divTh.dataset.divSort;
      currentDivSortOrder = getIncomeDetailSortOrder(sortField, currentDivSortField, currentDivSortOrder);
      currentDivSortField = sortField;
      renderActualDividendDetail(selectedDividendMonth, window.WealthUnifiedTimeseries?.getDetail('dividend') || null);
    }

    function refreshDividends(divRefreshBtn, fullScan = false) {
      return app.action(divRefreshBtn, async () => {
        const result = await loadDividends(app.currentOwner, {forceRefresh:true, fullScan});
        if (!result) throw new Error('배당 공시를 조회하지 못했습니다.');
        const policy = result.forecast_source_policy || {};
        const count = window.WealthDividendForecastModel.futureSchedule(result).reduce((n, row) => n + row.items.filter(item => item.dated).length, 0);
        const estimateCount = window.WealthDividendForecastModel.futureSchedule(result, undefined, {includeEstimates:true})
          .reduce((n, row) => n + row.items.length, 0) - count;
        const windowCount = window.WealthDividendForecastModel.paymentWindowItems(result).length;
        const issues = window.WealthDividendScreenModel.disclosureStatus(policy);
        const cacheStatus = result.forecast_cache?.status;
        const saveLabel = cacheStatus === 'refreshed' ? '예상 자료 저장 완료'
          : cacheStatus === 'save_failed' ? '예상 자료 저장 실패'
          : cacheStatus === 'refresh_failed' ? '조회 실패 · 기존 자료 유지' : '저장 상태 확인 필요';
        const wtsFailed = !forecastState.lastWtsRefresh || forecastState.lastWtsRefresh.some(r => r.status !== 'ok' || r.cache_status === 'save_failed');
        const message = `${saveLabel} · WTS ${wtsFailed ? '갱신 확인 필요' : '저장 완료'} · 지급일 확인 ${count}건 · 추정 ${estimateCount}건` +
          (issues ? ` · ${issues}` : ` · 지급기한 공시 ${windowCount}건`);
        return {message};
      });
    }

    const {openDividendImport, clearDividends, bindDividendImport} =
      window.WealthDividendBulkActions.create({app, clearIncomeRecords, bindIncomeImport});

    function switchDividendMode(...args) { return navigation.switchDividendMode(...args); }

    function submitDividend(e) {
      e.preventDefault();
      if (typeof saveActualDividendRecord === 'function') {
        saveActualDividendRecord();
      }
    }

    function addDividend() {
      window.openDividendRecordDialog();
    }

    function editDividend(editActualDivBtn) {
      const rId = editActualDivBtn.dataset.id;
      const rec = (window.WealthUnifiedTimeseries?.getDetail('dividend')?.items || actualDividendData?.records || []).find(r => r.id === rId && r.income_kind !== 'interest');
      if (rec) window.openDividendRecordDialog(rec);
    }

    function selectDividendBar(...args) { return navigation.selectDividendBar(...args); }
    function clearDividendMonth(...args) { return navigation.clearDividendMonth(...args); }

    function bindEstimatedTooltip() {
      window.addEventListener('wealth:unified-ready', () => attachEstimatedDividendTooltip());
    }

    window.addEventListener('wealth:income-view', () => {
      if (typeof currentIncomeTab !== 'undefined' && currentIncomeTab === 'dividend' && currentDividendMode === 'estimated') {
        void loadWtsReports();
      }
    });

    window.WealthDividendRefreshEvents.bind({app, loadActualDividends, getYear: () => selectedDividendYear, refreshDividends});

    app.$('#tossWtsAnnualBtn')?.addEventListener('click', async event => {
      if (currentDividendMode !== 'estimated') return;
      const button = event.currentTarget;
      const read = ++wtsAnnualRead;
      const owner = app.currentOwner;
      button.disabled = true;
      button.title = '토스 WTS 연간 예상 조회 중';
      try {
        const reports = await loadWtsReports({force:true});
        if (read !== wtsAnnualRead || owner !== app.currentOwner || currentDividendMode !== 'estimated') return;
        if (!reports || reports.some(report => report.status !== 'ok')) throw new Error('토스 WTS 조회를 완료하지 못했습니다. 연결 상태를 확인해 주세요.');
        button.title = '토스 WTS 올해·내년 예상 조회 완료';
        app.toast('토스 WTS 예상 조회 완료');
      } catch (error) {
        button.title = error.message || '토스 WTS 조회에 실패했습니다.';
        app.toast(button.title, true);
      } finally {
        button.disabled = false;
      }
    });

    const navigation = window.WealthDividendNavigation.create({
      app, state: {
        get mode() { return currentDividendMode; }, set mode(v) { currentDividendMode = v; },
        get year() { return selectedDividendYear; }, set year(v) { selectedDividendYear = v; },
        get month() { return selectedDividendMonth; }, set month(v) { selectedDividendMonth = v; },
        get actual() { return actualDividendData; }, set actual(v) { actualDividendData = v; },
        get estimated() { return forecastState.dividendData; },
      },
      bindMonthNavigation, syncIncomeMonthNavUI, updateIncomePeriod, loadDividends, loadActualDividends, loadWtsReports,
      renderActualDividends,
      restoreForecast: () => {
        if (forecastState.dividendDataOwner === app.currentOwner && forecastState.dividendData)
          renderDividends(forecastState.dividendData);
      },
      resetActualRead: () => { forecastActualReadKey = null; },
    });
    function bindDividendYearSelect() { return navigation.bindDividendYearSelect(); }
    navigation.bindScope();

    return {
      publicActions: {
        saveActualDividendRecord,
        syncDividendMonthNavUI,
        normalizeMonthlyDividendSchedule,
        loadDividends,
        preparedActualDividendResponse,
        loadActualDividends,
        updateDividendYearOptions,
        renderDividends,
        attachEstimatedDividendTooltip,
        renderMonthlyDividendDetail,
        renderActualDividends,
        renderActualDividendDetail,
        openDividendRecordDialog,
        dividendRecordTaxInputs,
        scheduleDividendTaxPreview,
        updateDivFormFields,
        initDividendMonthNavListeners,
        setSelectedDividendPeriod,
      },
      actions: {
        sortDividendDetail,
        refreshDividends,
        switchDividendMode,
        submitDividend,
        addDividend,
        openDividendImport,
        clearDividends,
        editDividend,
        deleteDividend,
        selectDividendBar,
        clearDividendMonth,
        bindDividendImport,
        bindEstimatedTooltip,
      },
      legacyState: {
        get actualDividendData() { return actualDividendData; },
        set actualDividendData(value) { actualDividendData = value; },
        get currentDividendMode() { return currentDividendMode; },
        set currentDividendMode(value) { currentDividendMode = value; },
        get dividendData() { return forecastState.dividendData; },
        set dividendData(value) { forecastState.dividendData = value; },
        get selectedDividendMonth() { return selectedDividendMonth; },
        set selectedDividendMonth(value) { selectedDividendMonth = value; },
        get selectedDividendYear() { return selectedDividendYear; },
        set selectedDividendYear(value) { selectedDividendYear = value; },
      },
      bindDividendYearSelect,
      reloadAfterClear: () => window.loadActualDividends(app.currentOwner, selectedDividendYear),
    };
  }

  window.WealthDividendFeatureController = { create };
})();
