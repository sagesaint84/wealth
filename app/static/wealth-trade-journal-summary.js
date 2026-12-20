(() => {
  'use strict';

  function create({ document, panel, $, view }) {
    const { krwAmount } = window.WealthDecimal;
    const exactAmounts = (values, currency) => window.WealthDecimal.exactAmounts(values, currency, view.money);
    function tradeKrwAmount(row) {
      if (row.currency === 'KRW') return row.amount;
      return row.currency === 'USD' ? krwAmount(row.amount,row.display_fx_rate) : null;
    }
    function tradeBreakdown(rows, chartGroup) {
      const root = $('tradeDonuts');
      window.WealthDonutChart.dispose(root);
      root.replaceChildren();
      $('tradeBuys').hidden = true;
      // render() already filters the records by the selected date or range,
      // family, account, market, direction and search. Use that same population.
      const trades = rows.filter(r => ['buy','sell'].includes(r.side));
      if (!trades.length) return;
      let missingRate = false;
      for (const [side,title] of [['buy','매수'],['sell','매도']]) {
        const sideRows = trades.filter(r => r.side === side);
        if (!sideRows.length) continue;
        const converted = sideRows.map(tradeKrwAmount);
        // Never silently drop an unconvertible trade from a combined chart.
        if (converted.some(v => !v) || !exactAmounts(converted,'KRW')) {
          missingRate = true;
          continue;
        }
        const currency = 'KRW', group = sideRows;
        const sum = exactAmounts(converted,currency);
        if (!sum?.total) continue;
        const section = document.createElement('section');
        const heading = document.createElement('h4');
        heading.textContent = title + ' 비중';
        section.append(heading);
        root.append(section);
        const stocks = new Map();
        group.forEach((r,i) => {
          const sector = String(r.sector || '').replace(/\s*\((?:보유종목|분류|계획)\)\s*$/, '').trim() || '미확인';
          const key = chartGroup === 'sector' ? sector : r.market + ':' + r.code;
          if (!stocks.has(key)) stocks.set(key,{name:chartGroup === 'sector' ? sector : r.name || (r.market === 'us' ? r.code : '') || '종목명 미확인',
            code:chartGroup === 'sector' ? '' : r.code,key,value:0n});
          stocks.get(key).value += sum.units[i];
        });
        const items = [...stocks.values()].filter(r => r.value > 0n).sort((a,b) =>
          a.value === b.value ? a.key.localeCompare(b.key) : a.value > b.value ? -1 : 1);
        const won = value => view.money(sum.whole(value).toString(),currency);
        view.buyChart(section,currency,items.map(r => ({...r,amount:won(r.value),
          percent:Number((r.value * 100000000n + sum.total/2n) / sum.total)/1000000})),won(sum.total),chartGroup,title);
      }
      if (missingRate) {
        const warning = document.createElement('p');
        warning.textContent = '환율 또는 거래금액을 확인할 수 없어 해당 비중을 표시하지 못했습니다.';
        root.append(warning);
      }
      $('tradeBuys').hidden = false;
      panel.querySelectorAll('[data-trade-chart-group]').forEach(button => {
        button.setAttribute('aria-pressed', String(button.dataset.tradeChartGroup === chartGroup));
      });
      if (!root.children.length) root.textContent = '거래금액 확인 필요';
    }

    function amountSummary(group) {
      if (!group.length) return {won:'—',usd:''};
      const converted = group.map(tradeKrwAmount);
      const total = converted.every(v => v != null) ? exactAmounts(converted,'KRW') : null;
      const dollars = group.filter(r => r.currency === 'USD').map(r => r.amount);
      const usd = dollars.length ? exactAmounts(dollars,'USD') : null;
      const won = total ? new Intl.NumberFormat('ko-KR',{style:'currency',currency:'KRW',
        maximumFractionDigits:0}).format(total.whole(total.total)) : '원화 환산 미확인';
      const dollarText = usd ? '$' + usd.fixed(usd.total,2).replace(/\B(?=(\d{3})+(?!\d))/g,',') :
        dollars.length ? 'USD 금액 미확인' : '';
      return {won,usd:dollarText};
    }
    function showAmount(primary, secondary, group) {
      const summary = amountSummary(group);
      primary.textContent = summary.won;
      secondary.textContent = summary.usd ? summary.usd + ' · 해외 거래분' : '';
      secondary.hidden = !summary.usd;
    }
    return Object.freeze({ tradeKrwAmount, tradeBreakdown, amountSummary, showAmount });
  }

  window.WealthTradeJournalSummary = Object.freeze({ create });
})();
