(() => {
  'use strict';
  function create({app, state, syncIncomeMonthNavUI, updateIncomePeriod, bindMonthNavigation, loadRealizedPnl}) {
    function syncPnlMonthNavUI() {
      syncIncomeMonthNavUI('pnl', state.year, state.month);
      syncPnlYearSelect();
    }

    function syncPnlYearSelect(bucketDetail = window.WealthUnifiedTimeseries?.getDetail?.('pnl')) {
      const select = document.getElementById("pnlYearSelect");
      if (!select) return;

      // An annual drilldown projects its year onto the control without changing the request scope.
      const bucketYear = bucketDetail?.mode === '1Y' ? String(bucketDetail.key) : null;
      const year = bucketYear || String(state.year || 'all');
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
          state.year = year;
          state.month = month;
        },
      });
    }

    function initPnlMonthNavListeners() {
      bindMonthNavigation({
        prefix: 'pnl',
        getYear: () => state.year,
        getMonth: () => state.month,
        setPeriod: (year, month) => { state.year = year; state.month = month; },
        sync: syncPnlMonthNavUI,
        beforeSelect: () => window.WealthUnifiedTimeseries?.clearDetail('pnl', {render:false}),
        refresh: async yearChanged => {
          if (yearChanged || !state.data) {
            await loadRealizedPnl(app.currentOwner, state.year, state.tradeType);
          } else {
            window.renderRealizedPnl(state.data);
          }
        },
      });
    }

    function selectPnlType(pnlTab) {
      document.querySelectorAll('#pnlTradeTypeTabs .heatmap-tab').forEach(t => t.classList.remove('active'));
      pnlTab.classList.add('active');
      state.tradeType = pnlTab.dataset.tradeType || 'all';
      loadRealizedPnl(app.currentOwner, state.year, state.tradeType);
    }

    function selectPnlBar(pnlBar) {
      window.WealthUnifiedTimeseries?.clearDetail('pnl', {render:false});
      if (pnlBar.dataset.year) {
        const yr = pnlBar.dataset.year;
        state.year = yr;
        state.month = null;
        const yearSelect = app.$("#pnlYearSelect");
        if (yearSelect) yearSelect.value = yr;
        loadRealizedPnl(app.currentOwner, yr, state.tradeType);
        return true;
      }
      if (pnlBar.dataset.month) {
        const m = Number(pnlBar.dataset.month);
        state.month = m;
        syncPnlMonthNavUI();
        if (state.data) window.renderRealizedPnl(state.data);
        return true;
      }
    }

    function clearPnlMonth() {
      if (window.WealthUnifiedTimeseries?.getDetail('pnl')) {
        window.WealthUnifiedTimeseries.clearDetail('pnl');
        return;
      }
      state.month = null;
      if (state.data) window.renderRealizedPnl(state.data);
    }

    function bindPnlYearSelect() {
      // 실현손익 연도 셀렉트 변경 이벤트
      document.getElementById("pnlYearSelect")?.addEventListener("change", (e) => {
        const year = e.target.value;
        window.WealthUnifiedTimeseries?.clearDetail('pnl', {render:false});
        state.year = year;
        syncPnlYearSelect(null);
        state.month = null;
        loadRealizedPnl(app.currentOwner, state.year, state.tradeType);
      });
    }

    function bindScope() {
    window.WealthDateScope?.register('pnl',document.querySelector('.pnl-month-control'),scope=>{
      const year=scope.from.slice(0,4)===scope.to.slice(0,4)?scope.from.slice(0,4):'all';
      const changed=state.year!==year;
      state.year=year; state.month=null;
      if (changed) state.data=null;
      window.WealthUnifiedTimeseries?.clearDetail('pnl',{render:false});
      if (changed || !state.data) void loadRealizedPnl(app.currentOwner,year,state.tradeType);
      else window.renderRealizedPnl(state.data);
    });
    if (window.WealthDateScope?.get('pnl')) document.getElementById('pnlYearSelect')?.classList.add('wealth-date-scope-legacy');
    }


    return Object.freeze({syncPnlMonthNavUI, syncPnlYearSelect, setSelectedPnlPeriod,
      initPnlMonthNavListeners, selectPnlType, selectPnlBar, clearPnlMonth, bindPnlYearSelect, bindScope});
  }
  window.WealthRealizedPnlNavigation = Object.freeze({create});
})();
