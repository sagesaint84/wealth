(() => {
  'use strict';
  function create({app, state, bindMonthNavigation, syncIncomeMonthNavUI, updateIncomePeriod,
    loadDividends, loadActualDividends, loadWtsReports, renderActualDividends, restoreForecast, resetActualRead}) {
    function syncDividendMonthNavUI() {
      syncIncomeMonthNavUI('dividend', state.year, state.month);
      const legacy=document.querySelector('.dividend-month-control');
      const shared=legacy?.previousElementSibling;
      if (shared?.classList.contains('wealth-date-scope')) {
        const estimated=state.mode==='estimated';
        shared.hidden=estimated;
        legacy.classList.toggle('wealth-date-scope-legacy',!estimated);
        document.getElementById('dividendYearSelect')?.classList.toggle('wealth-date-scope-legacy',!estimated);
      }
    }

    function setSelectedDividendPeriod(year, month) {
      updateIncomePeriod({
        prefix: 'dividend', year, month, sync: syncDividendMonthNavUI,
        setSelection: (year, month) => {
          state.year = year;
          state.month = month;
        },
      });
    }

    function initDividendMonthNavListeners() {
      bindMonthNavigation({
        prefix: 'dividend',
        getYear: () => state.year,
        getMonth: () => state.month,
        setPeriod: (year, month) => { state.year = year; state.month = month; },
        sync: syncDividendMonthNavUI,
        beforePeriodChange: () => window.WealthUnifiedTimeseries?.clearDetail('dividend', {render:false}),
        refresh: async yearChanged => {
          if (state.mode === 'actual') {
            if (yearChanged || !state.actual) {
              await window.loadActualDividends(app.currentOwner, state.year);
            } else {
              renderActualDividends(state.actual);
            }
          } else {
            await loadDividends(app.currentOwner, {reuse:true});
          }
        },
      });
    }

    function switchDividendMode(divModeTab) {
      const nextMode = divModeTab.dataset.divMode || 'actual';
      if (state.mode === nextMode) return;
      // Actual and forecast use the same host. Never show the other mode's chart.
      app.$('#dividendBarChartWrap')?.replaceChildren();
      app.$('#dividendMonthlyDetail')?.replaceChildren();
      document.querySelectorAll('#dividendModeTabs .heatmap-tab').forEach(t => t.classList.remove('active'));
      divModeTab.classList.add('active');
      state.mode = divModeTab.dataset.divMode || 'actual';
      if (state.mode === 'actual') resetActualRead();
      const tossPanel = document.getElementById('tossIncomeForecastDetail');
      if (tossPanel) { tossPanel.hidden = true; tossPanel.replaceChildren(); }
      if (state.mode === 'estimated') void loadWtsReports();
      if (state.mode === 'estimated') state.month = null;
      syncDividendMonthNavUI();
      const taxRefreshBtn = app.$('#dividendTaxRefreshBtn');
      if (taxRefreshBtn) taxRefreshBtn.style.display = state.mode === 'actual' ? 'inline-block' : 'none';
      const refreshBtn = app.$('#dividendRefreshBtn');
      if (refreshBtn) refreshBtn.style.display = state.mode === 'estimated' ? 'inline-block' : 'none';
      const wtsAnnualBtn = app.$('#tossWtsAnnualBtn');
      if (wtsAnnualBtn) wtsAnnualBtn.style.display = state.mode === 'estimated' ? 'inline-block' : 'none';
      const addBtn = app.$("#addDividendBtn");
      const importBtn = app.$("#importDividendBtn");
      const clearBtn = app.$("#clearAllDividendBtn");
      const clearMenu = clearBtn?.closest('.wealth-bulk-actions');
      if (clearMenu) { clearMenu.hidden = state.mode === 'estimated'; clearMenu.open = false; }
      const incomeSection = app.$("#tossIncomeSources");
      if (incomeSection) {
        incomeSection.style.display = state.mode === 'actual' ? 'block' : 'none';
      }
      // A mode change supersedes an in-flight actual-chart navigation, too.
      // Estimated mode can activate immediately; actual mode keeps its controls
      // available while preparing a scoped unified frame.
      void app.setIncomeTab('dividend', {updateHash:false});

      if (state.mode === 'estimated') {
        restoreForecast?.();
        if (addBtn) addBtn.style.display = 'none';
        if (importBtn) importBtn.style.display = 'none';
        if (clearBtn) clearBtn.style.display = 'none';
        void loadDividends(app.currentOwner, {reuse:true});
      } else {
        if (addBtn) addBtn.style.display = 'inline-block';
        if (importBtn) importBtn.style.display = 'inline-block';
        if (clearBtn) clearBtn.style.display = 'inline-block';
        if (state.actual) {
          renderActualDividends(state.actual);
          void window.WealthUnifiedTimeseries?.renderDividend?.();
        } else {
          window.loadActualDividends(app.currentOwner);
        }
      }
    }

    function selectDividendBar(divBar) {
      window.WealthUnifiedTimeseries?.clearDetail('dividend', {render:false});
      if (divBar.dataset.year) {
        const yr = divBar.dataset.year;
        state.year = yr;
        state.month = null;
        const yearSelect = app.$("#dividendYearSelect");
        if (yearSelect) yearSelect.value = yr;
        window.loadActualDividends(app.currentOwner, yr);
        return true;
      }
      if (divBar.dataset.month) {
        const m = Number(divBar.dataset.month);
        state.month = m;
        syncDividendMonthNavUI();
        if (state.mode === 'estimated') {
          if (state.estimated) window.renderDividends(state.estimated);
        } else {
          if (state.actual) renderActualDividends(state.actual);
        }
        return true;
      }
    }

    function clearDividendMonth() {
      if (window.WealthUnifiedTimeseries?.getDetail('dividend')) {
        window.WealthUnifiedTimeseries.clearDetail('dividend');
        return;
      }
      state.month = null;
      if (state.mode === 'estimated') {
        if (state.estimated) window.renderDividends(state.estimated);
      } else {
        if (state.actual) renderActualDividends(state.actual);
      }
    }

    function bindDividendYearSelect() {
      // 배당 연도 셀렉트 변경 이벤트
      document.getElementById("dividendYearSelect")?.addEventListener("change", (e) => {
        window.WealthUnifiedTimeseries?.clearDetail('dividend', {render:false});
        state.year = e.target.value;
        state.month = null;
        window.loadActualDividends(app.currentOwner, state.year);
      });
    }

    function bindScope() {
      window.WealthDateScope?.register('dividend',document.querySelector('.dividend-month-control'),scope=>{
        const year = window.WealthDividendScreenModel.scopeYear(scope);
        const {changed, action} = window.WealthDividendScreenModel.scopeAction({
          year, selectedYear: state.year, mode: state.mode,
          hasActual: Boolean(state.actual), hasEstimated: Boolean(state.estimated),
        });
        state.year = year;
        state.month = null;
        if (changed) state.actual = null;
        window.WealthUnifiedTimeseries?.clearDetail('dividend', {render:false});
        if (action === 'renderEstimated') window.renderDividends(state.estimated);
        else if (action === 'loadActual') void loadActualDividends(app.currentOwner, year);
        else if (action === 'renderActual') renderActualDividends(state.actual);
      });
      if (window.WealthDateScope?.get('dividend')) syncDividendMonthNavUI();

    }
    return Object.freeze({syncDividendMonthNavUI, setSelectedDividendPeriod, initDividendMonthNavListeners,
      switchDividendMode, selectDividendBar, clearDividendMonth, bindDividendYearSelect, bindScope});
  }
  window.WealthDividendNavigation = Object.freeze({create});
})();
