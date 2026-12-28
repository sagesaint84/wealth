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

    function showFxSource(input, source, date, requestedDate, basis, referenceDate) {
      if (!input || (input.form?.elements.namedItem('date')?.value !== requestedDate)) return;
      if (!input.dataset.fxSourceBound) {
        input.dataset.fxSourceBound = 'true';
        input.addEventListener('input', () => {
          input.parentElement?.querySelector('[data-fx-source-warning]')?.remove();
          input.title = '';
        });
      }
      let note = input.parentElement?.querySelector('[data-fx-source-warning]');
      if (source === 'historical_fx_cache') {
        note?.remove();
        input.title = date ? `환율 기준일 ${date}` : '';
        return;
      }
      input.title = basis === 'future_fallback' && referenceDate
        ? `거래일 이후 대체 환율 기준일 ${referenceDate}`
        : basis === 'default_fallback' ? '기본 대체 환율' : '환율 기준일 미확인';
      if (!note && input.parentElement) {
        note = document.createElement('small');
        note.dataset.fxSourceWarning = 'true';
        note.className = 'wealth-help';
        note.setAttribute('role', 'status');
        input.insertAdjacentElement('afterend', note);
      }
      if (note) note.textContent = '환율 기준일 미확인 · 입력값을 확인하세요.';
    }

    async function fetchHistoricalFxRate(dateStr, input, isCurrent = () => true) {
      const fallback = () => {
        if (isCurrent()) showFxSource(input, 'legacy_fallback', null, dateStr);
        return (app.dashboard?.fx_rates?.USD) || 1385.0;
      };
      if (!dateStr) return fallback();
      try {
        const res = await app.api(`/api/historical-fx?date=${encodeURIComponent(dateStr)}`);
        if (!Number.isFinite(Number(res.rate)) || Number(res.rate) <= 0) return fallback();
        if (isCurrent()) showFxSource(input, res.rate_source, res.rate_date, dateStr, res.rate_basis, res.reference_rate_date);
        return Number(res.rate);
      } catch (e) {
        return fallback();
      }
    }

    function updateIncomePeriod({ prefix, year, month, setSelection, sync }) {
      window.WealthUnifiedTimeseries?.clearDetail(prefix, {render:false});
      setSelection(String(year), month !== null && month !== undefined ? Number(month) : null);
      window.WealthUnifiedTimeseries?.setNavigationMode(prefix, month == null ? '1Y' : '1M');
      sync();
    }

    function bindMonthNavigation({ prefix, getYear, getMonth, setPeriod, sync, beforeSelect, beforePeriodChange, refresh }) {
      window.WealthIncomeMonthNavigation.bind({
        prefix, getKstYearMonth, shiftYearMonth, parseYearMonth,
        getYear, getMonth, beforeSelect,
        onMonthSelected: async (year, month) => {
          beforePeriodChange?.();
          const yearChanged = String(year) !== String(getYear());
          setPeriod(String(year), month);
          window.WealthUnifiedTimeseries?.setNavigationMode(prefix, month == null ? '1Y' : '1M');
          sync();
          await refresh(yearChanged);
        },
      });
    }

    const {prepareRecordControls, bindAccountSelect, readIncomeRecordFields,
      resolveIncomeRecordStock, captureIncomeRecordScroll} = window.WealthIncomeRecordControls.create(app);

    async function refreshClearedIncome(kind) {
      window.WealthUnifiedTimeseries?.clearDetail(kind, {render:false});
      await (kind === 'pnl' ? pnl : dividend).reloadAfterClear();
      await app.loadDashboard();
      await app.updateOverviewCardsAllTime(app.currentOwner);
      window.dispatchEvent(new CustomEvent('wealth:income-view'));
    }

    const {bindIncomeImport, clearIncomeRecords} = window.WealthIncomeBulkActions.create({app, refreshClearedIncome});

    function sortIncomeDetailRows(items, field, order, compareFeatureField) {
      const ascending = order === 'asc';
      let textValue;
      switch (field) {
        case 'date': textValue = (item) => item.date || ''; break;
        case 'owner': textValue = (item) => item.owner || '모두'; break;
        case 'name': textValue = (item) => item.name || item.code || ''; break;
      }

      items.sort((a, b) => {
        if (!textValue) return compareFeatureField(a, b, ascending);
        const valueA = textValue(a);
        const valueB = textValue(b);
        return ascending ? valueA.localeCompare(valueB) : valueB.localeCompare(valueA);
      });
    }

    function getIncomeDetailSortOrder(nextField, currentField, currentOrder) {
      if (nextField === currentField) return currentOrder === 'asc' ? 'desc' : 'asc';
      return nextField === 'name' || nextField === 'owner' ? 'asc' : 'desc';
    }

    const shared = {
      prepareRecordControls,
      bindIncomeImport,
      bindMonthNavigation,
      beginIncomeRead,
      captureIncomeRecordScroll,
      clearIncomeRecords,
      fetchHistoricalFxRate,
      getIncomeDetailSortOrder,
      isCurrentIncomeRead,
      readIncomeRecordFields,
      resolveIncomeRecordStock,
      sortIncomeDetailRows,
      syncIncomeMonthNavUI,
      updateIncomePeriod,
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
