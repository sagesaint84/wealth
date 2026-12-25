/* Merge account-level Toss estimates only into empty security/month slots. */
(() => {
  'use strict';
  const code = (value, currency) => {
    const text = String(value || '').trim().toUpperCase();
    return currency === 'KRW' && /^A[0-9A-Z]{6}$/.test(text) ? text.slice(1) : text;
  };
  function merge(schedule, items, accounts, holdings, fx) {
    const key = (symbol, currency) => code(symbol, currency) + '|' + currency;
    const result = schedule.map(row => ({...row, items:[...row.items]}));
    for (const bucket of result) {
      const existing = new Set(bucket.items.map(item => key(item.code, item.currency || 'KRW')));
      const additions = new Map();
      for (const item of items || []) {
        if (item.type !== 'DIVIDEND' || !item.symbol || !item.estimated_date?.startsWith(bucket.period)) continue;
        const currency = item.currency, symbol = code(item.symbol, currency), identity = key(symbol, currency);
        if (existing.has(identity)) continue;
        const account = accounts.find(a => a.source === 'toss_api' &&
          (item.account_id ? String(a.id) === String(item.account_id) :
            a.name === item.account_name && (a.owner || '모두') === item.owner));
        const holding = account && holdings.find(h => String(h.account_id) === String(account.id) &&
          code(h.code, currency) === symbol && h.currency === currency);
        const amount = Number(item.amount), krw = Math.round(amount * (currency === 'USD' ? fx : 1));
        if (!holding || !(krw > 0)) continue;
        const group = identity + '|' + account.id;
        const prior = additions.get(group);
        if (prior) {
          prior.payout_orig += amount;
          prior.payout_krw += krw;
        } else additions.set(group, {code:symbol, name:holding.name || symbol, currency, account_id:account.id,
          quantity:holding.quantity, payout_orig:amount, payout_krw:krw, period:bucket.period,
          dated:false, basis_label:'토스 과거 세후 입금 예상', timing_label:bucket.period + ' 예상 · 토스'});
      }
      for (const item of additions.values()) {
        bucket.items.push(item);
        bucket.total_krw += item.payout_krw;
      }
    }
    return result;
  }
  // Forecast sources may omit account IDs. Resolve only unique holdings so a
  // receipt in one account cannot suppress another account's forecast.
  function excludeReceived(schedule, receipts, accounts, holdings, owner, today = null) {
    const eligible = accounts.filter(a => owner === '모두' || (a.owner || '모두') === owner);
    const accountById = new Map(eligible.map(a => [String(a.id), a]));
    const received = new Set();
    const identity = (id, symbol, currency, month) =>
      JSON.stringify([String(id), code(symbol, currency), currency, month]);
    for (const r of receipts || []) {
      if (r.income_type === 'account_interest' || r.type === 'INTEREST') continue;
      const month = String(r.date || '').slice(0, 7);
      if (today && String(r.date || '') > today) continue;
      const currency = String(r.currency || 'KRW').toUpperCase();
      const symbol = r.code || r.symbol;
      if (!symbol || !/^\d{4}-\d{2}$/.test(month) || !(Number(r.amount) > 0)) continue;
      const matches = r.account_id ? eligible.filter(a => String(a.id) === String(r.account_id))
        : eligible.filter(a => a.name === r.account_name && (a.owner || '모두') === (r.owner || '모두')
          && (!r.broker || a.broker === r.broker));
      if (matches.length === 1) received.add(identity(matches[0].id, symbol, currency, month));
    }
    return schedule.map(bucket => {
      const items = bucket.items.filter(item => {
        const currency = String(item.currency || 'KRW').toUpperCase();
        let id = item.account_id;
        if (id == null) {
          const matches = holdings.filter(h => accountById.has(String(h.account_id))
            && h.currency === currency && code(h.code, currency) === code(item.code, currency)
            && Number(h.quantity) === Number(item.quantity));
          if (matches.length !== 1) return true;
          id = matches[0].account_id;
        }
        return !received.has(identity(id, item.code, currency, bucket.period));
      });
      return {...bucket, items, total_krw:items.reduce((sum, item) => sum + Number(item.payout_krw || 0), 0)};
    });
  }
  window.WealthTossDividendReconciliation = Object.freeze({code, merge, excludeReceived});
})();
