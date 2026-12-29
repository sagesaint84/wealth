(() => {
  'use strict';
  function create({ window, document, fixture, demo, getRecords, family, amountSummary, base }) {
    // One authorized month-to-date read supplies both periods.
    const periods = ['Month','Today'].flatMap(period => ['Buy','Sell'].map(side => ({
      period, side:side.toLowerCase(),
      amount:document.getElementById('portfolio' + period + side),
      count:document.getElementById('portfolio' + period + side + 'Count')
    })));
    // Counts add no information to the portfolio amount cards.
    periods.forEach(({count}) => count?.remove());
    let request = 0, rows = null, loadedDate = '';
    function portfolioVisible() {
      return document.documentElement.dataset.wealthInvestTab === 'overview' &&
        !document.querySelector('[data-wealth-page="invest"]')?.hidden;
    }
    function status(message) {
      periods.forEach(({amount,count}) => {
        if (amount) amount.textContent = message;
        if (count) count.textContent = '';
      });
    }
    function render(records, today) {
      const month = today.slice(0, 7), owner = family();
      const scoped = records.filter(r => (owner === '모두' || r.owner === owner) &&
        typeof r.order_day === 'string' && r.order_day.startsWith(month) && r.order_day <= today);
      periods.forEach(({period,side,amount,count}) => {
        if (!amount) return;
        const trades = scoped.filter(r => r.side === side && (period === 'Month' || r.order_day === today));
        const summary = amountSummary(trades);
        amount.replaceChildren();
        const won = document.createElement('span');
        won.textContent = summary.won;
        amount.append(won);
        if (summary.usd) {
          const usd = document.createElement('span');
          usd.className = 'portfolio-today-usd';
          usd.textContent = summary.usd;
          amount.append(usd);
        }
      });
    }
    async function loadPortfolioToday() {
      if (!periods.some(({amount}) => amount) || !portfolioVisible()) return;
      const id = ++request, owner = family();
      const today = window.WealthDateHelper.getKstIsoDate();
      if (fixture) {
        if (demo) { rows = getRecords(); loadedDate = today; render(rows, today); }
        return;
      }
      const session = window.WealthAuthSession?.capture();
      if (!session) return;
      status('조회 중…');
      try {
        const query = new URLSearchParams({from_date:today.slice(0, 7) + '-01',to_date:today});
        const response = await fetch(base + 'records?' + query,{cache:'no-store',signal:session.signal});
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (id !== request || owner !== family() || !window.WealthAuthSession.isCurrent(session)) return;
        if (!Array.isArray(data.items)) throw new Error();
        rows = data.items;
        loadedDate = today;
        render(rows, today);
      } catch (_) {
        if (id === request && owner === family() && window.WealthAuthSession.isCurrent(session)) {
          rows = null; loadedDate = ''; status('조회 실패');
        }
      }
    }
    function clearPortfolioToday() {
      request++; rows = null; loadedDate = '';
      status('—');
      void loadPortfolioToday();
    }
    window.addEventListener('wealth:auth-session', clearPortfolioToday);
    window.addEventListener('wealth:journal-owner-change', clearPortfolioToday);
    window.addEventListener('wealth:portfolio', () => {
      if (!portfolioVisible()) return;
      const today = window.WealthDateHelper.getKstIsoDate();
      if (rows && loadedDate === today) render(rows, today);
      else void loadPortfolioToday();
    });
    window.addEventListener('wealth:view', ({detail}) => { if (detail === 'invest') void loadPortfolioToday(); });
    return Object.freeze({ loadPortfolioToday });
  }
  window.WealthTradeJournalPortfolioToday = Object.freeze({ create });
})();
