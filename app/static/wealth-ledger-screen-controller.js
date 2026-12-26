(() => {
  'use strict';

  function create({ document, $, html, number, renderLedgerChart, renderLedgerTransactions }) {
    const {showCardPaymentDialog,resetCardForm,editCardForm} = window.WealthLedgerFormView.card({document,number});
    const {updateLedgerCategoryOptions,updateLedgerBalancePreview,applyTransactionType,applyPaymentMethod} = window.WealthLedgerFormView.transaction({document,number});
    const {handleLedgerFileSelect} = window.WealthLedgerFormView.file({document});
    const {renderLedgerCategories,renderLedgerTrendFallback,renderSummary} =
      window.WealthLedgerAnalysisView.create({document,$,html,number});
    function syncPeriodDisplay(data, annual) {
      const month = annual ? null : data.month;
      const monthText = document.getElementById('ledgerCurrentMonthText');
      if (monthText) {
        monthText.textContent = data.__day_scope || (window.WealthPeriodFilter?.scopeLabel(data.year, month)
          ?? `${data.year}년 ${data.month}월`);
      }
      const picker = document.getElementById('ledgerMonthPicker');
      if (picker) picker.value = annual ? '' : `${data.year}-${String(month).padStart(2, '0')}`;

      const scope = data.__day_scope ? '해당 일' : annual ? '연간' : '이번 달';
      const incomeLabel = document.querySelector('.ledger-stat-income .saving-stat-label');
      const expenseLabel = document.querySelector('.ledger-stat-expense .saving-stat-label');
      if (incomeLabel) incomeLabel.textContent = `💰 ${scope} 총 수입`;
      if (expenseLabel) expenseLabel.textContent = `💳 ${scope} 총 지출`;

      if (window.WealthLedgerChartModule?.state === 'failed') {
        const panel = document.getElementById('ledgerTrendContainer')?.closest('.ledger-sub-panel');
        const title = panel?.querySelector('h3');
        if (title) title.textContent = annual ? `${data.year}년 1월 ~ 12월 현금흐름 추이` : '최근 6개월 현금흐름 추이';
      }
    }

    function render(data, { annual = false } = {}) {
      syncPeriodDisplay(data, annual);
      const ownerPill = document.getElementById("ledgerOwnerPill");
      if (ownerPill) ownerPill.textContent = `소유자: ${data.owner || "모두"}`;

      renderSummary(data);

      // 3. 카테고리 지출 분석 렌더링
      renderLedgerCategories(data.category_expenses || []);

      // 4. One chart owner; wait for the loader before choosing failure fallback.
      void renderLedgerChart();

      // 5. 상세 거래 내역 타임라인 렌더링
      renderLedgerTransactions(data.transactions || []);
    }

    const {populateLedgerAccountOptions,populateLedgerCardOptions,populateRecurringAccounts} =
      window.WealthLedgerAccountOptionsView.create({document,number});

    const {editRecurringForm,cancelRecurringEdit,toggleRecurringAccountSelect} = window.WealthLedgerRecurringView.createForm({
      document
    });

    function openLedgerExcelModal() {
      document.getElementById("ledgerExcelDialog")?.showModal();
    }

    function filterLedgerList(transactions) {
      if (!transactions) return;
      const typeFilter = document.getElementById("ledgerFilterType")?.value || "all";
      const searchText = document.getElementById("ledgerSearchInput")?.value || "";
      const filtered = window.WealthLedgerTransactionsModel.filterTransactions(
        transactions, typeFilter, searchText,
      );

      renderLedgerTransactions(filtered);
    }

    return Object.freeze({
      render, renderLedgerCategories, renderLedgerTrendFallback,
      updateLedgerCategoryOptions, populateLedgerAccountOptions, populateLedgerCardOptions,
      updateLedgerBalancePreview, populateRecurringAccounts, handleLedgerFileSelect,
      filterLedgerList, toggleRecurringAccountSelect, editRecurringForm, cancelRecurringEdit,
      showCardPaymentDialog, openLedgerExcelModal,
      resetCardForm, editCardForm, applyTransactionType, applyPaymentMethod,
    });
  }
  window.WealthLedgerScreenController = Object.freeze({ create });
})();
