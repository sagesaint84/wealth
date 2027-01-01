(() => {
  "use strict";

  function create({ $, money, number }) {
    function renderCurrency({ currency, marketValue, stockValue, cash }) {
      const prefix = currency.toLowerCase();
      const value = $(`#${prefix}Value`);
      if (value) value.textContent = money(marketValue, currency);
      const caption = $(`#${prefix}Caption`);
      if (caption) caption.textContent = `주식 평가 ${money(stockValue, currency)}`;
      const cashBadge = $(`#${prefix}CashBadge`);
      if (cashBadge) cashBadge.textContent = `(예수금 ${money(cash, currency)})`;
    }

    function renderDailyPnl({ profit, rate }) {
      const profitEl = $("#dayProfitVal");
      if (profitEl) {
        profitEl.title = '당일 가격변동 손익 ÷ 총 주식자산';
        if (profit === null) {
          profitEl.textContent = '일 수익 —';
          profitEl.style.color = "#94a3b8";
        } else {
          const rateText = rate === null ? '' : ` (${rate >= 0 ? '+' : ''}${rate.toFixed(2)}%)`;
          const sign = profit > 0 ? "+" : "";
          profitEl.textContent = `일 수익 ${sign}${money(profit)}${rateText}`;
          profitEl.style.color = profit === 0 ? "var(--muted)" : profit > 0 ? "#f43f5e" : "#38bdf8";
        }
      }
    }

    function renderRealizedPnlCaption(realizedView) {
      const summaryPnlSubEl = $("#summaryRealizedPnlSub");
      if (summaryPnlSubEl) {
        summaryPnlSubEl.textContent = `승률 ${number(realizedView.winRate, 1)}% · 총 ${realizedView.recordCount}건 실현${realizedView.completenessNote ? ` · ${realizedView.completenessNote}` : ''}`;
      }
    }

    function renderSummary({
      s, totalStockVal, totalStockCount, krwStockVal, krwStockProfit, krwStockReturnRate, krwHoldingCount,
      usdStockValUsd, usdStockProfitUsd, usdStockReturnRate, usdHoldingCount,
      realizedView, totalRealizedKrw, yearRealizedKrw, monthRealizedKrw,
      todayRealizedKrw, todayRealizedCount, todayIncomeKrw, todayIncomeCount,
      totalActualDivKrw, portfolioIncomeKrw, yearActualDivKrw, monthActualDivKrw, currYear2Digit, currMonthStr,
      dailyPnl, krwCurrency, usdCurrency, updatedAt,
    }) {
      renderRealizedPnlCaption(realizedView);

      // 2. 총 주식자산
      if ($("#totalInvestRow")) $("#totalInvestRow").style.display = "flex";
      if ($("#totalInvestLabelText")) $("#totalInvestLabelText").textContent = "주식 자산";
      if ($("#totalValue")) $("#totalValue").textContent = money(totalStockVal);
      if ($("#totalStockCount")) $("#totalStockCount").textContent = `(${totalStockCount}개 종목)`;
      if ($("#totalStockProfit")) {
        const profit = Number(s.profit_krw) || 0;
        const rate = Number(s.return_rate) || 0;
        $("#totalStockProfit").textContent = `${profit > 0 ? '+' : ''}${money(profit)} (${rate >= 0 ? '+' : ''}${number(rate, 2)}%)`;
        $("#totalStockProfit").style.color = profit === 0 ? "var(--muted)" : profit > 0 ? "#f43f5e" : "#38bdf8";
      }

      // 2-1. 원화 주식 카드 표시
      if ($("#krwStockRow")) $("#krwStockRow").style.display = "flex";
      if ($("#summaryKrwStockVal")) $("#summaryKrwStockVal").textContent = money(krwStockVal);
      if ($("#summaryKrwStockProfit")) {
        const kSign = krwStockProfit > 0 ? "+" : "";
        const krSign = krwStockReturnRate >= 0 ? "+" : "";
        $("#summaryKrwStockProfit").textContent = `${kSign}${money(krwStockProfit)} (${krSign}${number(krwStockReturnRate, 2)}%)`;
        $("#summaryKrwStockProfit").style.color = krwStockProfit === 0 ? "var(--muted)" : krwStockProfit > 0 ? "#f43f5e" : "#38bdf8";
      }
      if ($("#summaryKrwStockCount")) {
        $("#summaryKrwStockCount").textContent = `(${krwHoldingCount}개 종목)`;
      }

      // 2-2. 달러 주식 카드 표시
      if ($("#usdStockRow")) $("#usdStockRow").style.display = "flex";
      if ($("#summaryUsdStockValUsd")) {
        $("#summaryUsdStockValUsd").textContent = `$${number(usdStockValUsd, 2)}`;
      }
      if ($("#summaryUsdStockCount")) $("#summaryUsdStockCount").textContent = `(${usdHoldingCount}개 종목)`;
      if ($("#summaryUsdStockProfit")) {
        const uSign = usdStockProfitUsd === 0 ? "" : usdStockProfitUsd > 0 ? "+" : "−";
        const urSign = usdStockReturnRate >= 0 ? "+" : "";
        $("#summaryUsdStockProfit").textContent = `${uSign}$${number(Math.abs(usdStockProfitUsd), 2)} (${urSign}${number(usdStockReturnRate, 2)}%)`;
        $("#summaryUsdStockProfit").style.color = usdStockProfitUsd === 0 ? "var(--muted)" : usdStockProfitUsd > 0 ? "#f43f5e" : "#38bdf8";
      }

      // 3. 주식 기대수익 (주식 평가손익) & 일간 수익
      if ($("#expectedProfitRow")) $("#expectedProfitRow").style.display = "flex";
      if ($("#profitLabelText")) $("#profitLabelText").textContent = "기대 수익";
      if ($("#totalProfit")) {
        $("#totalProfit").textContent = money(s.profit_krw);
      }
      const profitRateEl = $("#profitRate");
      if (profitRateEl) {
        profitRateEl.textContent = `(${s.return_rate >= 0 ? "+" : ""}${number(s.return_rate, 2)}%)`;
      }
      // Share the existing stock-profit tone, including its zero/missing fallback.
      const totalProfitNonnegative = (s.profit_krw || 0) >= 0;
      const totalProfitColor = totalProfitNonnegative ? "#f43f5e" : "#38bdf8";
      for (const node of [$("#expectedProfitRow .wealth-profit-label"), $("#totalProfit"), profitRateEl]) {
        if (!node) continue;
        node.style.color = totalProfitColor;
        // Existing semantic rules also exclude this amount from White's neutral strong override.
        node.classList.toggle("up", totalProfitNonnegative);
        node.classList.toggle("down", !totalProfitNonnegative);
      }

      // 4. 주식 실현손익
      if ($("#realizedPnlRow")) $("#realizedPnlRow").style.display = "flex";
      if ($("#pnlLabelText")) $("#pnlLabelText").textContent = "실현 손익";
      if ($("#summaryRealizedPnl")) {
        $("#summaryRealizedPnl").textContent = `${totalRealizedKrw >= 0 ? "+" : ""}${money(totalRealizedKrw)}`;
        $("#summaryRealizedPnl").className = totalRealizedKrw > 0 ? 'gain up' : (totalRealizedKrw < 0 ? 'loss down' : '');
        $("#summaryRealizedPnl").style.color = totalRealizedKrw >= 0 ? "#f43f5e" : "#38bdf8";
      }
      if ($("#pnlYearLabel")) $("#pnlYearLabel").textContent = `${currYear2Digit}년`;
      if ($("#summaryRealizedPnlYear")) {
        $("#summaryRealizedPnlYear").textContent = `${yearRealizedKrw >= 0 ? '+' : ''}${money(yearRealizedKrw)}`;
        $("#summaryRealizedPnlYear").className = yearRealizedKrw > 0 ? 'gain up' : (yearRealizedKrw < 0 ? 'loss down' : '');
        $("#summaryRealizedPnlYear").style.color = yearRealizedKrw >= 0 ? "#f43f5e" : "#38bdf8";
      }
      if ($("#pnlMonthLabel")) $("#pnlMonthLabel").textContent = window.WealthDateHelper.formatMonthLabel(currMonthStr);
      if ($("#summaryRealizedPnlMonth")) {
        $("#summaryRealizedPnlMonth").textContent = `${monthRealizedKrw >= 0 ? '+' : ''}${money(monthRealizedKrw)}`;
        $("#summaryRealizedPnlMonth").className = monthRealizedKrw > 0 ? 'gain up' : (monthRealizedKrw < 0 ? 'loss down' : '');
        $("#summaryRealizedPnlMonth").style.color = monthRealizedKrw >= 0 ? "#f43f5e" : "#38bdf8";
      }
      const renderToday = (label, value, amount, count, profit) => {
        const caption = $(label), node = $(value);
        if (!caption || !node) return;
        caption.hidden = node.hidden = !(count > 0);
        if (node.hidden) { node.textContent = '—'; return; }
        node.textContent = `${amount >= 0 ? '+' : ''}${money(amount)}`;
        if (profit) {
          node.className = amount > 0 ? 'gain up' : amount < 0 ? 'loss down' : '';
          node.style.color = amount > 0 ? '#f43f5e' : amount < 0 ? '#38bdf8' : 'var(--muted)';
        }
      };
      renderToday('#pnlTodayLabel', '#summaryRealizedPnlToday', todayRealizedKrw, todayRealizedCount, true);

      // 5. 배당금 (주식 탭에서 별도 표시)
      if ($("#dividendRow")) $("#dividendRow").style.display = "flex";
      if ($("#divLabelText")) $("#divLabelText").textContent = "배당 이자";
      if ($("#summaryActualDividend")) {
        const income = portfolioIncomeKrw ?? totalActualDivKrw;
        $("#summaryActualDividend").textContent = `${income >= 0 ? '+' : ''}${money(income)}`;
      }
      if ($("#divYearLabel")) $("#divYearLabel").textContent = `${currYear2Digit}년`;
      if ($("#summaryActualDivYear")) {
        $("#summaryActualDivYear").textContent = `${yearActualDivKrw >= 0 ? '+' : ''}${money(yearActualDivKrw)}`;
      }
      if ($("#divMonthLabel")) $("#divMonthLabel").textContent = window.WealthDateHelper.formatMonthLabel(currMonthStr);
      if ($("#summaryActualDivMonth")) {
        $("#summaryActualDivMonth").textContent = `${monthActualDivKrw >= 0 ? '+' : ''}${money(monthActualDivKrw)}`;
      }
      renderToday('#divTodayLabel', '#summaryActualDivToday', todayIncomeKrw, todayIncomeCount, false);


      renderDailyPnl(dailyPnl);
      renderCurrency(krwCurrency);
      renderCurrency(usdCurrency);

      $("#updatedAt") && ($("#updatedAt").textContent = updatedAt ? `마지막 자산 반영 ${new Date(updatedAt).toLocaleString("ko-KR")}` : "아직 보유종목이 없습니다.");
    }

    return Object.freeze({ renderCurrency, renderDailyPnl, renderRealizedPnlCaption, renderSummary });
  }
  window.WealthInvestmentSummaryView = Object.freeze({ create });
})();
