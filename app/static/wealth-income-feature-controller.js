(() => {
  "use strict";

  function create(app) {
    function syncIncomeMonthNavUI(prefix, year, month) {
      const textEl = document.getElementById(prefix + "CurrentMonthText");
      const pickerEl = document.getElementById(prefix + "MonthPicker");
      const selEl = document.getElementById(prefix + "YearSelect");
      if (year === 'all') {
        if (textEl) textEl.textContent = "전체 기간";
      } else {
        const y = year || getKstYearMonth().year;
        const m = month || getKstYearMonth().month;
        if (textEl) textEl.textContent = `${y}년 ${m}월`;
        if (pickerEl) pickerEl.value = `${y}-${String(m).padStart(2, '0')}`;
        if (selEl && selEl.value !== String(y)) selEl.value = String(y);
      }
    }

    function beginIncomeRead(loader, panel) {
      if (globalThis.WealthStartup?.visible(panel) === false) {
        globalThis.WealthStartup.count('inactive_skipped');
        return null;
      }
      return (loader.generation || 0) + 1;
    }

    function isCurrentIncomeRead(loader, generation, owner, panel, isCurrentScope) {
      if (generation === loader.generation && owner === app.currentOwner && isCurrentScope()
          && globalThis.WealthStartup?.visible(panel) !== false) return true;
      globalThis.WealthStartup?.count('stale_ignored');
      return false;
    }

    async function fetchHistoricalFxRate(dateStr) {
      if (!dateStr) return (app.dashboard?.fx_rates?.USD) || 1385.0;
      try {
        const res = await app.api(`/api/historical-fx?date=${encodeURIComponent(dateStr)}`);
        return Number(res.rate || (app.dashboard?.fx_rates?.USD) || 1385.0);
      } catch (e) {
        return (app.dashboard?.fx_rates?.USD) || 1385.0;
      }
    }

    function bindMonthNavigation({ prefix, getYear, getMonth, setPeriod, sync, beforeSelect, beforePeriodChange, refresh }) {
      window.WealthIncomeMonthNavigation.bind({
        prefix, getKstYearMonth, shiftYearMonth, parseYearMonth,
        getYear, getMonth, beforeSelect,
        onMonthSelected: async (year, month) => {
          beforePeriodChange?.();
          const yearChanged = String(year) !== String(getYear());
          setPeriod(String(year), month);
          sync();
          await refresh(yearChanged);
        },
      });
    }

    function bindAccountSelect(accountSelector, formSelector) {
      app.$(accountSelector)?.addEventListener("change", (e) => {
        const sel = e.target;
        const form = app.$(formSelector);
        if (!form || !sel) return;
        const opt = sel.selectedOptions[0];
        if (opt && opt.value) {
          const brokerInput = form.querySelector("[name='broker']");
          const accInput = form.querySelector("[name='account_name']");
          const ownerSelect = form.querySelector("[name='owner']");
          if (opt.dataset.broker && brokerInput) brokerInput.value = opt.dataset.broker;
          if (opt.dataset.name && accInput) accInput.value = opt.dataset.name;
          if (opt.dataset.owner && ownerSelect) ownerSelect.value = opt.dataset.owner;
        }
      });
    }

    async function refreshClearedIncome(kind) {
      window.WealthUnifiedTimeseries?.clearDetail(kind, {render:false});
      await (kind === 'pnl' ? pnl : dividend).reloadAfterClear();
      await app.loadDashboard();
      await app.updateOverviewCardsAllTime(app.currentOwner);
      window.dispatchEvent(new CustomEvent('wealth:income-view'));
    }

    const shared = {
      bindMonthNavigation,
      beginIncomeRead,
      fetchHistoricalFxRate,
      isCurrentIncomeRead,
      refreshClearedIncome,
      syncIncomeMonthNavUI,
    };
    const dividend = window.WealthDividendFeatureController.create(app, shared);
    const pnl = window.WealthRealizedPnlFeatureController.create(app, shared);

    return {
      publicActions: {
        ...dividend.publicActions,
        ...pnl.publicActions,
        fetchHistoricalFxRate,
      },
      actions: {
        ...dividend.actions,
        ...pnl.actions,
        refreshClearedIncome,
        bindAccountSelects() {
          bindAccountSelect("#pnlAccountSelect", "#pnlRecordForm");
          bindAccountSelect("#dividendAccountSelect", "#dividendRecordForm");
        },
        bindRecordForms() {
          pnl.bindPnlRecordForms();
          dividend.bindDividendYearSelect();
          pnl.bindPnlYearSelect();
        },
      },
      legacyState: Object.defineProperties({}, {
        ...Object.getOwnPropertyDescriptors(dividend.legacyState),
        ...Object.getOwnPropertyDescriptors(pnl.legacyState),
      }),
    };
  }

  window.WealthIncomeFeatureController = { create };
})();
