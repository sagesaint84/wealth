(() => {
  'use strict';
  function create({document,$,html,number}) {
    function renderSummary(data) {
      // 2. 요약 카드 4종
      if ($("#ledgerTotalIncomeVal")) $("#ledgerTotalIncomeVal").textContent = `₩${number(data.total_income, 0)}`;
      if ($("#ledgerTotalExpenseVal")) $("#ledgerTotalExpenseVal").textContent = `₩${number(data.total_expense, 0)}`;
      if ($("#ledgerNetSavingsVal")) {
        const sVal = data.net_savings;
        const prefix = sVal > 0 ? "+" : "";
        $("#ledgerNetSavingsVal").textContent = `${prefix}₩${number(sVal, 0)}`;
        $("#ledgerNetSavingsVal").style.color = sVal >= 0 ? "#38bdf8" : "#f43f5e";
      }
      if ($("#ledgerSavingsRateVal")) $("#ledgerSavingsRateVal").textContent = `저축률 ${data.savings_rate}%`;
      if ($("#ledgerRecurringTotalVal")) $("#ledgerRecurringTotalVal").textContent = `₩${number(data.recurring_expense_total, 0)}`;

    }
    function renderLedgerCategories(cats) {
      const container = document.getElementById("ledgerCategoryContainer");
      if (!container) return;
      if (!cats || cats.length === 0) {
        window.WealthOperationFeedback.renderEmpty(container, "이번 달 지출 내역이 없습니다.", {
          markState: false, padding: "30px 0", paragraphStyle: "margin:0;font-size:calc(12.5px * var(--wealth-font-scale,1));",
        });
        return;
      }

      container.innerHTML = cats.map(c => {
        return `
          <div class="ledger-cat-row">
            <div class="ledger-cat-head">
              <span class="ledger-cat-name">${html(c.category)}</span>
              <span class="ledger-cat-amt">₩${number(c.amount, 0)} <small class="ledger-cat-pct">(${c.percent}%)</small></span>
            </div>
            <div class="ledger-cat-bar-track">
              <div class="ledger-cat-bar-fill" style="width:${Math.min(100, Math.max(2, c.percent))}%;"></div>
            </div>
          </div>
        `;
      }).join("");
    }

    function renderLedgerTrendFallback(trend, year, month, annualYear = null) {
      if (window.WealthLedgerChartModule.state !== 'failed') return;
      const container = document.getElementById("ledgerTrendContainer");
      if (!container) return;
      if (!trend || trend.length === 0) {
        window.WealthOperationFeedback.renderEmpty(container, "추이 데이터가 없습니다.", {
          markState: false, padding: "30px 0", paragraphStyle: "margin:0;font-size:calc(12.5px * var(--wealth-font-scale,1));",
        });
        return;
      }

      const maxVal = Math.max(...trend.map(t => Math.max(t.income, t.expense)), 100000);

      const barsHtml = trend.map(t => {
        const incH = Math.round((t.income / maxVal) * 100);
        const expH = Math.round((t.expense / maxVal) * 100);
        const isCurrent = t.month === month && t.year === year;
        const rowMonth = window.WealthPeriodFilter?.normalizeMonth(t.month) ?? null;
        const canSelectMonth = annualYear !== null && Number(t.year) === annualYear && rowMonth !== null;
        const monthLink = canSelectMonth
          ? ` data-ledger-month="${rowMonth}" style="cursor:pointer;" title="${annualYear}년 ${rowMonth}월 상세 보기"`
          : '';

        return `
          <div class="ledger-trend-col"${monthLink}>
            <div class="ledger-trend-bars">
              <div class="ledger-bar-inc" style="height:${Math.max(2, incH)}%;" title="수입 ₩${number(t.income, 0)}"></div>
              <div class="ledger-bar-exp" style="height:${Math.max(2, expH)}%;" title="지출 ₩${number(t.expense, 0)}"></div>
            </div>
            <span class="ledger-trend-label ${isCurrent ? 'current' : ''}">${html(t.label)}</span>
          </div>
        `;
      }).join("");

      container.innerHTML = `
        <div class="ledger-trend-legend" style="display:flex;justify-content:flex-end;gap:12px;font-size:calc(11px * var(--wealth-font-scale,1));margin-bottom:8px;">
          <span style="display:inline-flex;align-items:center;gap:4px;"><i style="width:8px;height:8px;border-radius:2px;background:#4ade80;display:inline-block;"></i> 수입</span>
          <span style="display:inline-flex;align-items:center;gap:4px;"><i style="width:8px;height:8px;border-radius:2px;background:#f43f5e;display:inline-block;"></i> 지출</span>
        </div>
        <div class="ledger-trend-chart">${barsHtml}</div>
      `;
    }

    return Object.freeze({renderLedgerCategories,renderLedgerTrendFallback,renderSummary});
  }
  window.WealthLedgerAnalysisView = Object.freeze({create});
})();
