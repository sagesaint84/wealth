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

    const assetForm = window.WealthPnlAssetForm.create(app);
    const {calcPnlReProfit,onSelectPnlRealEstate,togglePnlAssetTypeFields} = assetForm;
    const {openPnlRecordDialog, updatePnlFormFields, saveRealizedPnlRecord, bindRecordInputs} =
      window.WealthRealizedPnlFormController.create({
        app, shared, assetForm, getTradeType: () => currentPnlTradeType,
        reload: () => loadRealizedPnl(app.currentOwner, selectedPnlYear, currentPnlTradeType),
      });

    function syncPnlMonthNavUI() {
      syncIncomeMonthNavUI('pnl', selectedPnlYear, selectedPnlMonth);
      syncPnlYearSelect();
    }

    function syncPnlYearSelect(bucketDetail = window.WealthUnifiedTimeseries?.getDetail?.('pnl')) {
      const select = document.getElementById("pnlYearSelect");
      if (!select) return;

      // An annual drilldown projects its year onto the control without changing the request scope.
      const bucketYear = bucketDetail?.mode === '1Y' ? String(bucketDetail.key) : null;
      const year = bucketYear || String(selectedPnlYear || 'all');
      if (select.value === year) return;
      if (!Array.from(select.options).some(option => option.value === year)) {
        if (!bucketYear) {
          select.selectedIndex = 0;
          return;
        }
        window.WealthSelectOptionsView.insertBefore(
          select, { value: year, label: `${year}년` }, select.options[select.options.length - 1] || null
        );
      }
      select.value = year;
    }

    function setSelectedPnlPeriod(year, month) {
      updateIncomePeriod({
        prefix: 'pnl', year, month, sync: syncPnlMonthNavUI,
        setSelection: (year, month) => {
          selectedPnlYear = year;
          selectedPnlMonth = month;
        },
      });
    }

    async function loadRealizedPnl(owner = app.currentOwner, year = selectedPnlYear, tradeType = currentPnlTradeType) {
      const generation = beginIncomeRead(loadRealizedPnl, 'realizedPnlPanel');
      if (generation === null) return;
      loadRealizedPnl.generation = generation;
      try {
        const res = await app.api(`/api/realized-pnl?owner=${encodeURIComponent(owner)}&year=${encodeURIComponent(year || '')}&trade_type=${encodeURIComponent(tradeType || 'all')}`);
        if (!isCurrentIncomeRead(loadRealizedPnl, generation, owner, 'realizedPnlPanel',
          () => year === selectedPnlYear && tradeType === currentPnlTradeType)) return;
        pnlData = res;
        window.renderRealizedPnl(res);
        updatePnlYearOptions(res?.available_years || []);

        if (window.WealthRealizedPnlView.hasRealEstateRecords(res?.records, app.realEstateFeature.rawRealEstates)) {
          app.renderRealEstate(app.realEstateFeature.rawRealEstates, app.currentOwner, null);
        }
      } catch (err) {
        console.error("매도 실현손익을 불러오지 못했습니다.", err);
      }
    }

    function updatePnlYearOptions(years) {
      const sel = document.getElementById("pnlYearSelect");
      if (!sel) return;
      const allYears = Array.from(new Set([new Date().getFullYear().toString(), ...years])).sort().reverse();

      window.WealthSelectOptionsView.renderYears(sel, allYears, { includeAll: true });
      syncPnlYearSelect();
    }

    function renderRealizedPnl(data) {
      globalThis.WealthStartup?.count('render');
      if (!data) return;
      syncPnlMonthNavUI();

      const scope = window.WealthDateScope?.get('pnl');
      const {filteredRecords, isAllYears} = window.WealthRealizedPnlModel.selectRecords(
        data, selectedPnlYear, selectedPnlMonth, scope
      );
      scopedPnlRecords = filteredRecords;
      const summary = window.WealthRealizedPnlModel.summarize(app, data, filteredRecords, isAllYears, scope);

      // 1. 4대 요약 카드
      window.WealthRealizedPnlView.renderSummary({ $: app.$, money: app.money, number: app.number, ...summary });

      const chart = window.WealthRealizedPnlView.buildLegacyChart(data, isAllYears, selectedPnlMonth, app.money);
      const {w,h,pad,zeroY,bars} = chart;

      const chartWrap = app.$("#pnlBarChartWrap");
      if (chartWrap && !window.WealthUnifiedTimeseries?.renderPnl) {
        window.WealthRealizedPnlView.renderLegacyChart(chartWrap, { w, h, pad, zeroY, bars });
      }

      renderPnlMonthlyDetail(selectedPnlMonth, window.WealthUnifiedTimeseries?.getDetail('pnl') || null);
    }

    const formatOptionalTossWtsFxDisplay = window.WealthRealizedPnlView.formatOptionalTossWtsFxDisplay;
    const formatOptionalRealizedPnlValue = (value, formatter) =>
      window.WealthRealizedPnlView.formatOptionalRealizedPnlValue(value, formatter, app.finiteRealizedPnlNumber);

    function renderPnlMonthlyDetail(month = null, bucketDetail = null) {
      const scope = window.WealthDateScope?.get('pnl');
      if (scope) bucketDetail = {items:[...scopedPnlRecords], key:scope.from, mode:'1D', scopeLabel:window.WealthDateScope.label(scope)};
      if (bucketDetail) month = bucketDetail.key;
      const container = app.$("#pnlMonthlyDetail");
      if (!container || (!pnlData && !bucketDetail)) return;
      syncPnlYearSelect(bucketDetail);

      const allRecords = bucketDetail?.items || pnlData.records || [];
      const records = allRecords.filter(window.WealthRealizedPnlView.isStockPnlRecord);
      let title = "전체 매도 실현손익 내역";
      let items = [];

      if (bucketDetail) {
        items = [...records];
        const itemSummary = app.buildRealizedPnlDisplaySummary({}, items, false);
        const period = bucketDetail.scopeLabel || (bucketDetail.key ? window.WealthUnifiedTimeseries.bucketHeading(bucketDetail.key, bucketDetail.mode) : '전체');
        title = `📅 ${period} 매도 실현손익 내역 (${window.WealthFormat.formatRecordCount(items.length)} · 합계 ${itemSummary.totalPnlKrw > 0 ? '+' : ''}${app.money(itemSummary.totalPnlKrw)}${itemSummary.completenessNote ? ` · ${itemSummary.completenessNote}` : ''})`;
      } else if (month && month >= 1 && month <= 12) {
        const monthStr = String(month).padStart(2, '0');
        items = records.filter(r => {
          const clean = String(r.date || '').replaceAll('-', '');
          const rYear = clean.slice(0, 4);
          const rMonth = clean.slice(4, 6);
          if (selectedPnlYear && selectedPnlYear !== 'all') {
            return rYear === String(selectedPnlYear) && rMonth === monthStr;
          }
          return rMonth === monthStr;
        });
        const itemSummary = app.buildRealizedPnlDisplaySummary({}, items, false);
        const yrPrefix = (selectedPnlYear && selectedPnlYear !== 'all') ? `${selectedPnlYear}년 ` : '';
        title = `📅 ${yrPrefix}${month}월 매도 실현손익 내역 (${window.WealthFormat.formatRecordCount(items.length)} · 합계 ${itemSummary.totalPnlKrw > 0 ? '+' : ''}${app.money(itemSummary.totalPnlKrw)}${itemSummary.completenessNote ? ` · ${itemSummary.completenessNote}` : ''})`;
      } else {
        items = [...records];
        const itemSummary = app.buildRealizedPnlDisplaySummary({}, items, false);
        title = `📅 전체 매도 실현손익 내역 (${window.WealthFormat.formatRecordCount(items.length)} · 총합 ${itemSummary.totalPnlKrw > 0 ? '+' : ''}${app.money(itemSummary.totalPnlKrw)}${itemSummary.completenessNote ? ` · ${itemSummary.completenessNote}` : ''})`;
      }



      sortIncomeDetailRows(items, currentPnlSortField, currentPnlSortOrder, (a, b, ascending) => {
        if (currentPnlSortField === 'is_ipo') {
          const valA = a.is_ipo ? '1' : (a.asset_type === 'real_estate' ? '2' : '0');
          const valB = b.is_ipo ? '1' : (b.asset_type === 'real_estate' ? '2' : '0');
          return ascending ? valA.localeCompare(valB) : valB.localeCompare(valA);
        }
        if (currentPnlSortField === 'pnl') {
          const valA = Number(a.pnl || 0);
          const valB = Number(b.pnl || 0);
          return ascending ? valA - valB : valB - valA;
        }
        if (currentPnlSortField === 'pnl_krw') {
          const valA = app.finiteRealizedPnlNumber(a.pnl_krw);
          const valB = app.finiteRealizedPnlNumber(b.pnl_krw);
          if (valA === null || valB === null) {
            if (valA === valB) return 0;
            return valA === null ? 1 : -1;
          }
          return ascending ? valA - valB : valB - valA;
        }
        return 0;
      });

      window.WealthRealizedPnlView.renderMonthlyDetail({
        container, title, items, month, hasBucketDetail: Boolean(bucketDetail),
        currentPnlSortField, currentPnlSortOrder, html: app.html, money: app.money, number: app.number,
        finiteRealizedPnlNumber: app.finiteRealizedPnlNumber, formatOptionalRealizedPnlValue, formatOptionalTossWtsFxDisplay,
      });
    }




    function initPnlMonthNavListeners() {
      bindMonthNavigation({
        prefix: 'pnl',
        getYear: () => selectedPnlYear,
        getMonth: () => selectedPnlMonth,
        setPeriod: (year, month) => { selectedPnlYear = year; selectedPnlMonth = month; },
        sync: syncPnlMonthNavUI,
        beforeSelect: () => window.WealthUnifiedTimeseries?.clearDetail('pnl', {render:false}),
        refresh: async yearChanged => {
          if (yearChanged || !pnlData) {
            await loadRealizedPnl(app.currentOwner, selectedPnlYear, currentPnlTradeType);
          } else {
            window.renderRealizedPnl(pnlData);
          }
        },
      });
    }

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

    function selectPnlType(pnlTab) {
      document.querySelectorAll('#pnlTradeTypeTabs .heatmap-tab').forEach(t => t.classList.remove('active'));
      pnlTab.classList.add('active');
      currentPnlTradeType = pnlTab.dataset.tradeType || 'all';
      loadRealizedPnl(app.currentOwner, selectedPnlYear, currentPnlTradeType);
    }

    function addPnl() {
      window.openPnlRecordDialog();
    }

    function openPnlImport() {
      const dlg = document.getElementById("pnlImportDialog");
      if (dlg) dlg.showModal();
    }

    function clearPnl() {
      clearIncomeRecords('pnl', {
        confirmMessage: "정말로 모든 매도 실현손익 기록을 일괄 삭제하시겠습니까?\n삭제된 내역은 복구할 수 없습니다.",
        buttonSelector: "#clearAllPnlBtn",
        endpoint: "/api/realized-pnl/clear",
      });
    }

    function editPnl(editPnlBtn) {
      const rId = editPnlBtn.dataset.id;
      const rec = (window.WealthUnifiedTimeseries?.getDetail('pnl')?.items || pnlData?.records || []).find(r => r.id === rId);
      if (rec) window.openPnlRecordDialog(rec);
    }

    async function deletePnl(delPnlBtn) {
      const rId = delPnlBtn.dataset.id;
      const rec = (window.WealthUnifiedTimeseries?.getDetail('pnl')?.items || pnlData?.records || []).find(r => r.id === rId);
      const label = rec ? `${rec.date} ${rec.name} (${app.money(rec.pnl_krw)})` : '손익 기록';
      let restoreScroll;
      await window.WealthOperationFeedback.confirmAndDelete(app, {
        confirmMessage: `'${label}' 매도 실현손익 내역을 삭제할까요?`,
        request: () => {
          restoreScroll = captureIncomeRecordScroll("#pnlMonthlyDetail .detail-table-wrap");
          return app.api(`/api/realized-pnl/${rId}`, { method: 'DELETE' });
        },
        successMessage: res => res.message || '삭제되었습니다.',
        errorFallback: null,
        afterSuccess: async () => {
          await loadRealizedPnl(app.currentOwner, selectedPnlYear, currentPnlTradeType);
          app.renderRealEstateWithOwner(app.currentOwner);
          await app.updateOverviewCardsAllTime(app.currentOwner);
          restoreScroll();
        },
      });
    }

    function selectPnlBar(pnlBar) {
      window.WealthUnifiedTimeseries?.clearDetail('pnl', {render:false});
      if (pnlBar.dataset.year) {
        const yr = pnlBar.dataset.year;
        selectedPnlYear = yr;
        selectedPnlMonth = null;
        const yearSelect = app.$("#pnlYearSelect");
        if (yearSelect) yearSelect.value = yr;
        loadRealizedPnl(app.currentOwner, yr, currentPnlTradeType);
        return true;
      }
      if (pnlBar.dataset.month) {
        const m = Number(pnlBar.dataset.month);
        selectedPnlMonth = m;
        syncPnlMonthNavUI();
        if (pnlData) window.renderRealizedPnl(pnlData);
        return true;
      }
    }

    function clearPnlMonth() {
      if (window.WealthUnifiedTimeseries?.getDetail('pnl')) {
        window.WealthUnifiedTimeseries.clearDetail('pnl');
        return;
      }
      selectedPnlMonth = null;
      if (pnlData) window.renderRealizedPnl(pnlData);
    }

    function bindPnlRecordForms() {
      bindRecordInputs();
      // 실현손익 파일 가져오기 폼 이벤트
      bindIncomeImport({
        formId: "pnlImportForm",
        inputId: "pnlImportFileInput",
        endpoint: "/api/import-realized-pnl",
        successMessage: "실현손익 내역을 성공적으로 가져왔습니다.",
        errorMessage: "실현손익 파일 처리 실패",
        reload: () => loadRealizedPnl(app.currentOwner, selectedPnlYear, currentPnlTradeType),
      });
    }

    function bindPnlYearSelect() {
      // 실현손익 연도 셀렉트 변경 이벤트
      document.getElementById("pnlYearSelect")?.addEventListener("change", (e) => {
        const year = e.target.value;
        window.WealthUnifiedTimeseries?.clearDetail('pnl', {render:false});
        selectedPnlYear = year;
        syncPnlYearSelect(null);
        selectedPnlMonth = null;
        loadRealizedPnl(app.currentOwner, selectedPnlYear, currentPnlTradeType);
      });
    }

    window.WealthDateScope?.register('pnl',document.querySelector('.pnl-month-control'),scope=>{
      const year=scope.from.slice(0,4)===scope.to.slice(0,4)?scope.from.slice(0,4):'all';
      const changed=selectedPnlYear!==year;
      selectedPnlYear=year; selectedPnlMonth=null;
      if (changed) pnlData=null;
      window.WealthUnifiedTimeseries?.clearDetail('pnl',{render:false});
      if (changed || !pnlData) void loadRealizedPnl(app.currentOwner,year,currentPnlTradeType);
      else window.renderRealizedPnl(pnlData);
    });
    if (window.WealthDateScope?.get('pnl')) document.getElementById('pnlYearSelect')?.classList.add('wealth-date-scope-legacy');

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
