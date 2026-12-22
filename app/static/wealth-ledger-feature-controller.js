/* Ledger selection, reads and write workflows. The screen and views own rendering. */
(() => {
  'use strict';

  function create({
    window, document, $, html, number, api, toast, busy, loadDashboard,
    setupAutoAdvancingDateInput, getKstYearMonth, shiftYearMonth, parseYearMonth,
    getOwner, getUsername, getReadEpoch, getAccounts, invalidateStartupReads,
  }) {
    // Preserve the injected API's standalone call convention.
    const jsonRequestClient = { api: (endpoint, options) => api(endpoint, options) };
    const initialPeriod = getKstYearMonth();
    let currentLedgerYear = initialPeriod.year;
    let currentLedgerMonth = initialPeriod.month;
    let rawLedgerData = null;
    let scopedLedgerData = null;
    let annualView = false;
    let ledgerPeriodMode = '1D';
    let periodRenderer = null;
    // File and OCR imports keep their existing fetch contracts, outside the shared API wrapper.
    function invalidateAfterExternalWrite() {
      invalidateRead();
      invalidateStartupReads();
    }

    function setData(data) {
      rawLedgerData = data;
    }

    function isAnnualView() {
      return annualView;
    }

    function setAnnualView(value) {
      annualView = Boolean(value);
    }

    function selectPeriod(year, month, annual) {
      currentLedgerYear = year;
      currentLedgerMonth = month;
      setAnnualView(annual);
      ledgerPeriodMode = annual ? '1Y' : '1M';
      if (window.WealthUnifiedTimeseries) window.WealthUnifiedTimeseries.modes.ledger = ledgerPeriodMode;
      return loadLedger();
    }

    function selectAnnualYear(year) {
      return selectPeriod(year, currentLedgerMonth, true);
    }

    function selectMonth(year, month) {
      return selectPeriod(year, month, false);
    }

    function setPeriodRenderer(render) {
      periodRenderer = render;
    }

    const { loadLedger, invalidateRead } = window.WealthLedgerReads.create({
      window, api, getOwner, getUsername, getReadEpoch, getKstYearMonth,
      getPeriod: () => ({ year: currentLedgerYear, month: currentLedgerMonth, annual: annualView }),
      setScopedData: data => { scopedLedgerData = data; }, renderLedger,
    });

    function renderScreen(data, period) {
      window.WealthStartup?.count('render');
      setData(data);
      const day = window.WealthDateHelper.getKstIsoDate();
      const dayScope = !period?.annual && ledgerPeriodMode === '1D'
        && day.startsWith(`${data.year}-${String(data.month).padStart(2,'0')}`);
      ledgerScreenController.render(window.WealthDateScope?.get('ledger') && scopedLedgerData
        ? scopedLedgerData : dayScope ? window.WealthLedgerData.selectDay(data,day) : data, period);
    }

    function renderLedger(data) {
      if (!data) return;
      if (periodRenderer) periodRenderer(data, renderScreen);
      else renderScreen(data);
    }

    // Absence of the API means loading, never failure. The production loader settles
    // this promise only after registration or an explicit script/dependency failure.
    let settleLedgerChartModule;
    window.WealthLedgerChartModule = {
      state: 'loading',
      ready: new Promise(resolve => { settleLedgerChartModule = resolve; }),
      settle(state) {
        if (this.state !== 'loading') return;
        this.state = state;
        settleLedgerChartModule(state);
      },
    };
    window.addEventListener('wealth:unified-ready', () => {
      window.WealthUnifiedTimeseries.modes.ledger = ledgerPeriodMode;
      window.WealthLedgerChartModule.settle('ready');
    }, { once: true });
    let ledgerChartRenderSequence = 0;
    async function renderLedgerChart() {
      const sequence = ++ledgerChartRenderSequence;
      const state = await window.WealthLedgerChartModule.ready;
      if (sequence !== ledgerChartRenderSequence || !rawLedgerData) return;
      if (state === 'ready') await window.WealthUnifiedTimeseries.renderLedger(rawLedgerData);
      else renderLedgerTrendFallback(rawLedgerData.monthly_trend || []);
    }
    const ledgerScreenController = window.WealthLedgerScreenController.create({ document, $, html, number, renderLedgerChart, renderLedgerTransactions });
    const {
      renderLedgerCategories, updateLedgerBalancePreview, handleLedgerFileSelect,
      toggleRecurringAccountSelect, cancelRecurringEdit, openLedgerExcelModal,
    } = ledgerScreenController;

    function filterLedgerList() {
      if (window.WealthDateScope?.get('ledger') && scopedLedgerData) {
        ledgerScreenController.filterLedgerList(scopedLedgerData.transactions);
        return;
      }
      const rows = rawLedgerData?.transactions;
      const day = window.WealthDateHelper.getKstIsoDate();
      ledgerScreenController.filterLedgerList(ledgerPeriodMode === '1D' && Array.isArray(rows)
        ? rows.filter(row => String(row.date || '').slice(0,10) === day) : rows);
    }

    function editRecurringItem(recId) {
      const rec = (rawLedgerData?.recurring || []).find(r => r.id === recId);
      ledgerScreenController.editRecurringForm(rec);
    }

    function renderLedgerTrendFallback(trend) {
      const annual = rawLedgerData?.__ledger_annual_view || isAnnualView();
      const annualYear = annual ? Number(rawLedgerData?.year ?? currentLedgerYear) : null;
      ledgerScreenController.renderLedgerTrendFallback(trend, currentLedgerYear, currentLedgerMonth, annualYear);
    }

    const ledgerTransactionsView = window.WealthLedgerTransactionsView.create({ document, html, number });
    function renderLedgerTransactions(txs) {
      return ledgerTransactionsView.renderLedgerTransactions(txs);
    }

    function updateLedgerCategoryOptions(selectedCat = null) {
      return ledgerScreenController.updateLedgerCategoryOptions(selectedCat, rawLedgerData?.categories);
    }

    function populateLedgerAccountOptions(selectedAccountId = '', filterOwner = '모두') {
      return ledgerScreenController.populateLedgerAccountOptions(selectedAccountId, filterOwner, getAccounts());
    }

    function populateLedgerCardOptions(selectedCardId = '', filterOwner = '모두') {
      return ledgerScreenController.populateLedgerCardOptions(selectedCardId, filterOwner, rawLedgerData?.cards || []);
    }

    function onLedgerTxTypeChanged() {
      const form = document.getElementById("ledgerTxForm");
      if (!form) return;
      const typeVal = form.querySelector("[name='type']")?.value || "expense";

      updateLedgerCategoryOptions();
      ledgerScreenController.applyTransactionType(typeVal);

      if (typeVal !== "income" && typeVal !== "transfer") {
        onLedgerPayMethodTypeChanged();
        return;
      }
      updateLedgerBalancePreview();
    }

    function onLedgerPayMethodTypeChanged() {
      const form = document.getElementById("ledgerTxForm");
      if (!form) return;
      const payMethodType = form.querySelector("[name='pay_method_type']")?.value || "credit_card";
      const owner = form.querySelector("[name='owner']")?.value || getOwner() || "모두";

      ledgerScreenController.applyPaymentMethod(payMethodType);
      if (payMethodType === "credit_card") {
        populateLedgerCardOptions(form.querySelector("[name='card_id']")?.value, owner);
      } else {
        updateLedgerBalancePreview();
      }
    }

    function onLedgerTxOwnerChanged() {
      const form = document.getElementById("ledgerTxForm");
      if (!form) return;
      const owner = form.querySelector("[name='owner']")?.value || "모두";
      const curAcc = form.querySelector("[name='account_id']")?.value || "";
      const curCard = form.querySelector("[name='card_id']")?.value || "";
      populateLedgerAccountOptions(curAcc, owner);
      populateLedgerCardOptions(curCard, owner);
      updateLedgerBalancePreview();
    }

    function onLedgerCardSelectChanged() {
      // 신용카드 선택 변경 시 동작
    }

    async function openLedgerTxModal(txId = null) {
      const dialog = document.getElementById("ledgerTxDialog");
      const form = document.getElementById("ledgerTxForm");
      const title = document.getElementById("ledgerTxDialogTitle");
      if (!dialog || !form) return;

      await window.WealthTransactionDefaults?.load();

      setupAutoAdvancingDateInput("#ledgerTxSplitDateWrap");

      form.dataset.txId = txId || "";

      // 입력 변경 시 실시간 잔액 미리보기 이벤트 연결
      const amountInput = form.querySelector("[name='amount']");
      if (amountInput && !amountInput.dataset.previewBound) {
        amountInput.dataset.previewBound = "true";
        amountInput.addEventListener("input", updateLedgerBalancePreview);
      }

      if (txId && rawLedgerData?.transactions) {
        const tx = rawLedgerData.transactions.find(t => t.id === txId);
        if (tx) {
          if (title) title.textContent = "수입 / 지출 내역 수정";
          form.querySelector("[name='date']").value = tx.date || new Date().toISOString().slice(0, 10);
          document.getElementById("ledgerTxSplitDateWrap")?._syncFromNative?.();
          form.querySelector("[name='type']").value = tx.type || "expense";
          form.querySelector("[name='owner']").value = tx.owner || "모두";
          form.querySelector("[name='amount']").value = tx.amount || "";
          form.querySelector("[name='merchant']").value = tx.merchant || tx.description || "";
          form.querySelector("[name='memo']").value = tx.memo || "";

          // 카드 지출인지 체크
          const isCard = Boolean(tx.card_id || tx.is_card_payment);
          const payMethodTypeSelect = form.querySelector("[name='pay_method_type']");
          if (payMethodTypeSelect) {
            payMethodTypeSelect.value = isCard ? "credit_card" : "bank_account";
          }

          onLedgerTxTypeChanged();
          updateLedgerCategoryOptions(tx.category);
          populateLedgerAccountOptions(tx.account_id || "", tx.owner || "모두");
          populateLedgerCardOptions(tx.card_id || "", tx.owner || "모두");
          updateLedgerBalancePreview();
          window.WealthTransactionDefaults?.restoreInterest(tx);
          dialog.showModal();
          return;
        }
      }

      if (title) title.textContent = "수입 / 지출 내역 등록";
      form.reset();
      form.querySelector("[name='date']").value = new Date().toISOString().slice(0, 10);
      document.getElementById("ledgerTxSplitDateWrap")?._syncFromNative?.();
      form.querySelector("[name='owner']").value = getOwner() || "모두";
      form.querySelector("[name='type']").value = "expense";
      const payMethodTypeSelect = form.querySelector("[name='pay_method_type']");
      if (payMethodTypeSelect) payMethodTypeSelect.value = "credit_card";

      onLedgerTxTypeChanged();
      populateLedgerAccountOptions("", getOwner() || "모두");
      populateLedgerCardOptions("", getOwner() || "모두");
      updateLedgerBalancePreview();
      form.dataset.newTxId = crypto.randomUUID();
      window.WealthTransactionDefaults?.apply();
      window.WealthTransactionDefaults?.restoreInterest(null);
      dialog.showModal();
    }

    const { saveLedgerRecord } = window.WealthLedgerWrites.create({ window, jsonRequestClient, toast });

    // ---------------------------------------------------------------------------
    // Credit Cards Management & Billing Settlement UI
    // ---------------------------------------------------------------------------

    const {
      openLedgerCardsModal, resetLedgerCardForm, editLedgerCard, saveLedgerCard,
      deleteLedgerCard, openLedgerCardPayModal, executeCardPayment,
    } = window.WealthLedgerCardController.create({
      window, document, html, number, api, getOwner, getData: () => rawLedgerData,
      populateLedgerAccountOptions, ledgerScreenController, saveLedgerRecord, loadLedger,
      toast, setupAutoAdvancingDateInput, jsonRequestClient, loadDashboard,
    });

    const { saveLedgerTransaction, deleteLedgerTransaction } = window.WealthLedgerTransactionActions.create({
      document, window, api, saveLedgerRecord, loadLedger, loadDashboard, toast,
    });
    const { openLedgerRecurringModal, triggerRecurringProcess, saveNewRecurringItem, deleteRecurringItem } = window.WealthLedgerRecurringActions.create({
      document, window, html, number, getAccounts, ledgerScreenController, toggleRecurringAccountSelect,
      getData: () => rawLedgerData, saveLedgerRecord, cancelRecurringEdit, loadLedger, loadDashboard, api, toast,
    });
    const { uploadLedgerFile, processLedgerTextImport } = window.WealthLedgerImportActions.create({
      document, window, busy, toast, jsonRequestClient, invalidateAfterExternalWrite, loadLedger,
    });

    function initLedgerListeners() {
      window.WealthDateScope?.register('ledger',document.querySelector('.ledger-month-control'),scope=>{
        currentLedgerYear=Number(scope.to.slice(0,4));
        currentLedgerMonth=Number(scope.to.slice(5,7));
        setAnnualView(false);
        invalidateRead();
        if (scope.from.slice(0,7)===scope.to.slice(0,7) && rawLedgerData
            && Number(rawLedgerData.year)===currentLedgerYear
            && Number(rawLedgerData.month)===currentLedgerMonth
            && rawLedgerData.owner===(getOwner() || '모두') && !rawLedgerData.__ledger_annual_view) {
          scopedLedgerData=window.WealthLedgerData.selectRange([rawLedgerData],scope,rawLedgerData.owner);
          renderLedger(rawLedgerData);
          return;
        }
        void loadLedger();
      });
      window.WealthIncomeMonthNavigation.bind({
        prefix: 'ledger', getKstYearMonth, shiftYearMonth, parseYearMonth,
        getYear: () => currentLedgerYear,
        getMonth: () => currentLedgerMonth,
        onMonthSelected: selectMonth,
        wheel: true,
      });
    }

    const actions = Object.freeze({
      cancelRecurringEdit,
      deleteLedgerCard,
      deleteLedgerTransaction,
      deleteRecurringItem,
      editLedgerCard,
      editRecurringItem,
      executeCardPayment,
      filterLedgerList,
      handleLedgerFileSelect,
      onLedgerCardSelectChanged,
      onLedgerPayMethodTypeChanged,
      onLedgerTxOwnerChanged,
      onLedgerTxTypeChanged,
      openLedgerCardPayModal,
      openLedgerCardsModal,
      openLedgerExcelModal,
      openLedgerRecurringModal,
      openLedgerTxModal,
      populateLedgerAccountOptions,
      populateLedgerCardOptions,
      processLedgerImport: processLedgerTextImport,
      processLedgerTextImport,
      resetLedgerCardForm,
      saveLedgerCard,
      saveLedgerTransaction,
      saveNewRecurringItem,
      toggleRecurringAccountSelect,
      triggerRecurringProcess,
      updateLedgerBalancePreview,
      updateLedgerCategoryOptions,
      uploadLedgerFile,
      loadLedger,
      renderLedger,
      renderLedgerChart,
      renderLedgerTrendFallback,
      renderLedgerTransactions,
      renderLedgerCategories,
      navigateLedgerMonth: selectMonth,
    });

    return Object.freeze({
      actions, loadLedger, invalidateRead, invalidateAfterExternalWrite,
      renderSelectedPeriod: mode => {
        ledgerPeriodMode = mode;
        if (window.WealthDateScope?.get('ledger')) {
          if (rawLedgerData) void renderLedgerChart();
          return;
        }
        const annual = mode === '1Y';
        if (annual !== annualView) { setAnnualView(annual); void loadLedger(); }
        else if (rawLedgerData) renderLedger(rawLedgerData);
      },
      getYear: () => currentLedgerYear,
      getMonth: () => currentLedgerMonth,
      getData: () => rawLedgerData,
      setData, isAnnualView, setAnnualView, selectAnnualYear, selectMonth, setPeriodRenderer,
      initListeners: initLedgerListeners,
    });
  }

  window.WealthLedgerFeatureController = Object.freeze({ create });
})();
