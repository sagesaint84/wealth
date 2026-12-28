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

    async function fetchHistoricalFxRate(dateStr, input) {
      const fallback = () => {
        showFxSource(input, 'legacy_fallback', null, dateStr);
        return (app.dashboard?.fx_rates?.USD) || 1385.0;
      };
      if (!dateStr) return fallback();
      try {
        const res = await app.api(`/api/historical-fx?date=${encodeURIComponent(dateStr)}`);
        if (!Number.isFinite(Number(res.rate)) || Number(res.rate) <= 0) return fallback();
        showFxSource(input, res.rate_source, res.rate_date, dateStr, res.rate_basis, res.reference_rate_date);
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

    function prepareRecordControls(record, { selectSelector, datalistSelector, formId, dateSelector, updateFields }) {
      // ACCOUNTS 섹션의 등록된 계좌 목록 드롭다운 및 데이터리스트 채우기
      const accounts = app.dashboard?.accounts || [];
      const acctSel = app.$(selectSelector);
      if (acctSel) {
        window.WealthSelectOptionsView.renderRecordAccounts(acctSel, accounts);

        const matchedAcct = accounts.find(a => record?.account_id && a.id === record.account_id)
          || accounts.find(a => record?.destination_account_id && a.id === record.destination_account_id)
          || accounts.find(a => record?.broker && a.broker === record.broker && record?.account_name && a.name === record.account_name);
        acctSel.value = matchedAcct ? matchedAcct.id : "";
      }

      const acctDatalist = app.$(datalistSelector);
      if (acctDatalist) window.WealthSelectOptionsView.renderAccountNames(acctDatalist, accounts);

      app.populateStockDatalists();
      app.attachStockAutoFill(formId, updateFields);
      app.setupAutoAdvancingDateInput(dateSelector);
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

    async function resolveIncomeRecordStock(form, recordId, nameVal, currVal) {
      // Submit owns this lookup. A pending autocomplete must not change the
      // fields while the save is waiting for the same stock search.
      form._stockInvalidateSearch?.();
      const dialog = form.closest('dialog');
      const wasOpen = dialog?.open;
      const fields = Array.from(form.elements, field => ({field, value: field.value, checked: field.checked}));
      const lifecycle = new AbortController();
      const invalidate = () => lifecycle.abort();
      form.addEventListener('reset', invalidate, {signal: lifecycle.signal});
      form.addEventListener('input', invalidate, {signal: lifecycle.signal});
      form.addEventListener('change', invalidate, {signal: lifecycle.signal});
      dialog?.addEventListener('close', invalidate, {signal: lifecycle.signal});
      let searchRes;
      try {
        searchRes = await window.WealthStockAutocomplete.lookupConfirmed(app.api, nameVal);
      } catch (_) {
        // The save continuation asks for an explicit code when lookup fails.
      }

      // Apply in the save continuation so a newer edit cannot interleave.
      return () => {
        const wasInvalidated = lifecycle.signal.aborted;
        lifecycle.abort();
        if (wasInvalidated || !form.isConnected || form.dataset.recordId !== recordId ||
            form.closest('dialog') !== dialog || dialog?.open !== wasOpen ||
            form.elements.length !== fields.length ||
            fields.some(({field, value, checked}, i) => {
              if (form.elements[i] !== field || field.checked !== checked) return true;
              // A historical FX response can update the rate and readonly
              // conversion display. The save keeps its original numeric snapshot.
              return !field.readOnly && field.name !== 'fx_rate' && field.value !== value;
            })) return null;

        if (!searchRes) {
          const isIpo = form.querySelector("[name='asset_type']")?.value === 'ipo' ||
            form.querySelector("[name='is_ipo']")?.value === 'true';
          if (isIpo) return {codeVal: '', currVal};
          app.toast('종목을 검색 결과에서 선택하거나 종목코드를 입력해 주세요.', true);
          return null;
        }
        const codeVal = searchRes.code;
        if (codeVal) {
          const codeInput = form.querySelector("[name='code']");
          const currencyInput = form.querySelector("[name='currency']");
          if (codeInput) codeInput.value = codeVal;
          if (searchRes.currency && currencyInput) {
            currencyInput.value = searchRes.currency;
            currVal = searchRes.currency;
          }
        }
        return {codeVal, currVal};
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

    async function refreshClearedIncome(kind) {
      window.WealthUnifiedTimeseries?.clearDetail(kind, {render:false});
      await (kind === 'pnl' ? pnl : dividend).reloadAfterClear();
      await app.loadDashboard();
      await app.updateOverviewCardsAllTime(app.currentOwner);
      window.dispatchEvent(new CustomEvent('wealth:income-view'));
    }

    function bindIncomeImport({ formId, inputId, endpoint, successMessage, errorMessage, reload }) {
      const form = document.getElementById(formId);
      if (form) {
        form.addEventListener("submit", async (e) => {
          e.preventDefault();
          const fileInput = document.getElementById(inputId);
          if (!fileInput || !fileInput.files.length) {
            app.toast("가져올 엑셀 또는 CSV 파일을 선택하세요.", true);
            return;
          }
          const formData = new FormData();
          formData.append("file", fileInput.files[0]);

          try {
            const res = await app.api(endpoint, {
              method: "POST",
              body: formData,
            });
            form.closest("dialog")?.close();
            fileInput.value = "";
            app.toast(res.message || successMessage);
            await reload();
            await app.updateOverviewCardsAllTime(app.currentOwner);
          } catch (err) {
            app.toast(err.message || errorMessage, true);
          }
        });
      }
    }

    function clearIncomeRecords(kind, { confirmMessage, buttonSelector, endpoint }) {
      if (!confirm(confirmMessage)) return;
      const button = app.$(buttonSelector);
      app.action(button, () => app.api(endpoint, { method: "POST" }),
        () => refreshClearedIncome(kind));
    }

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
