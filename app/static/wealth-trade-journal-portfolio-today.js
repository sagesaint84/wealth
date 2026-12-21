(() => {
  'use strict';
  function create({ window, document, fixture, demo, getRecords, family, amountSummary, base }) {
    // Read the same authorized journal records for the portfolio summary.
    const todayAmounts = ['Buy','Sell'].map(side => ({
      side:side.toLowerCase(), amount:document.getElementById('portfolioToday' + side),
      count:document.getElementById('portfolioToday' + side + 'Count')
    }));
    let todayRequest = 0;
    let todayRows = null;
    function portfolioVisible() {
      return document.documentElement.dataset.wealthInvestTab === 'overview' &&
        !document.querySelector('[data-wealth-page="invest"]')?.hidden;
    }
    function todayStatus(message) {
      todayAmounts.forEach(({amount,count}) => {
        if (amount) amount.textContent = message;
        if (count) count.textContent = '';
      });
    }
    function renderToday(rows) {
      const today = window.WealthDateHelper.getKstIsoDate();
      const items = rows.filter(r => r.order_day === today && (family() === '모두' || r.owner === family()));
      todayAmounts.forEach(({side,amount,count}) => {
        if (!amount || !count) return;
        const trades = items.filter(r => r.side === side);
        const summary = amountSummary(trades);
        amount.replaceChildren();
        const won = document.createElement('span');
        won.textContent = summary.won;
        amount.append(won);
        if (summary.usd) {
          const usd = document.createElement('span');
          usd.className = 'portfolio-today-usd';
          usd.textContent = summary.usd + ' · 해외 거래분';
          amount.append(usd);
        }
        count.textContent = trades.length + '건';
      });
    }
    async function loadPortfolioToday() {
      if (!todayAmounts[0].amount || !portfolioVisible()) return;
      const id = ++todayRequest, owner = family();
      if (fixture) { if (demo) { todayRows = getRecords(); renderToday(todayRows); } return; }
      const session = window.WealthAuthSession?.capture();
      if (!session) return;
      todayStatus('조회 중…');
      try {
        const today = window.WealthDateHelper.getKstIsoDate();
        const query = new URLSearchParams({from_date:today,to_date:today});
        const response = await fetch(base + 'records?' + query,{cache:'no-store',signal:session.signal});
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (id !== todayRequest || owner !== family() || !window.WealthAuthSession.isCurrent(session)) return;
        if (!Array.isArray(data.items)) throw new Error();
        todayRows = data.items;
        renderToday(todayRows);
      } catch (_) {
        if (id === todayRequest && owner === family() && window.WealthAuthSession.isCurrent(session))
          todayStatus('조회 실패');
      }
    }
    function clearPortfolioToday() {
      todayRequest++;
      todayRows = null;
      todayStatus('—');
      void loadPortfolioToday();
    }
    window.addEventListener('wealth:auth-session', clearPortfolioToday);
    window.addEventListener('wealth:journal-owner-change', clearPortfolioToday);
    window.addEventListener('wealth:portfolio', () => {
      if (todayRows && portfolioVisible()) renderToday(todayRows);
    });
    window.addEventListener('wealth:view', ({detail}) => { if (detail === 'invest') void loadPortfolioToday(); });
    return Object.freeze({ loadPortfolioToday });
  }
  window.WealthTradeJournalPortfolioToday = Object.freeze({ create });
})();
