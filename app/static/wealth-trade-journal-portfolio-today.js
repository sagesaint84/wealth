(() => {
  'use strict';
  function create({ window, document, fixture, demo, getRecords, family, amountSummary, base }) {
    // One authorized month-to-date read supplies both periods.
    const periods = ['Month','Today'].flatMap(period => ['Buy','Sell'].map(side => ({
      period, side:side.toLowerCase(),
      amount:document.getElementById('portfolio' + period + side),
      label:document.getElementById('portfolio' + period + side + 'Label'),
      row:document.getElementById('portfolio' + period + side + 'Row'),
      count:document.getElementById('portfolio' + period + side + 'Count')
    })));
    // Counts add no information to the portfolio amount cards.
    periods.forEach(({count}) => count?.remove());
    let request = 0, rows = null, loadedDate = '';
    const cacheKey = 'wealth.portfolio.trade-amounts.v1';
    function cacheIdentity(today) {
      const user = window.WealthAuthSession?.capture()?.username;
      return user && user !== 'admin' ? JSON.stringify([user, family(), today]) : null;
    }
    function readAmounts(today) {
      const key = cacheIdentity(today);
      if (!key) return null;
      try { return JSON.parse(sessionStorage.getItem(cacheKey) || '{}')[key] || null; }
      catch { return null; }
    }
    function saveAmounts(today, values) {
      const key = cacheIdentity(today);
      if (!key) return;
      try {
        const saved = JSON.parse(sessionStorage.getItem(cacheKey) || '{}');
        saved[key] = values;
        sessionStorage.setItem(cacheKey, JSON.stringify(saved));
      } catch { /* Storage restrictions must not prevent live rendering. */ }
    }
    function paintAmounts(values) {
      const month = Number(window.WealthDateHelper.getKstIsoDate().slice(5, 7));
      periods.forEach(({period,side,amount,count,label,row}) => {
        if (!amount) return;
        const summary = values?.[period + side];
        if (period === 'Month' && label) label.textContent = window.WealthDateHelper.formatMonthLabel(month);
        if (period === 'Today') {
          const hide = summary?.hasTrades !== true;
          if (label) label.hidden = hide;
          if (row) row.hidden = hide;
        }
        amount.replaceChildren();
        const won = document.createElement('span');
        won.textContent = typeof summary?.won === 'string' ? summary.won : '—';
        amount.append(won);
        if (summary?.usd) {
          const usd = document.createElement('span');
          usd.className = 'portfolio-today-usd';
          usd.textContent = summary.usd;
          amount.append(usd);
        }
        if (count) count.textContent = '';
      });
    }
    paintAmounts(null);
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
      const values = {};
      periods.forEach(({period,side}) => {
        const trades = scoped.filter(r => r.side === side && (period === 'Month' || r.order_day === today));
        values[period + side] = {...amountSummary(trades), hasTrades:trades.length > 0};
      });
      paintAmounts(values);
      saveAmounts(today, values);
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
      // Keep the last successful amount visible during refresh.
      const cached = readAmounts(today);
      if (rows && loadedDate === today) render(rows, today);
      else paintAmounts(cached);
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
          // A failed refresh must not erase the last successful amounts.
          if (!readAmounts(today) && !(rows && loadedDate === today)) status('—');
        }
      }
    }
    function clearPortfolioToday() {
      request++; rows = null; loadedDate = '';
      const today = window.WealthDateHelper.getKstIsoDate();
      paintAmounts(readAmounts(today));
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
