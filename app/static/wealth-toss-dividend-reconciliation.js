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
        } else additions.set(group, {code:symbol, name:holding.name || symbol, currency,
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
  window.WealthTossDividendReconciliation = Object.freeze({code, merge});
})();
