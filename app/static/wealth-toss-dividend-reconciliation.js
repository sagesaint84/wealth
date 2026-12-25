/* Merge account-level Toss estimates only into empty security/month slots. */
(() => {
  'use strict';
  const code = (value, currency) => {
    const text = String(value || '').trim().toUpperCase();
    return currency === 'KRW' && /^A[0-9A-Z]{6}$/.test(text) ? text.slice(1) : text;
  };
  // WTS responses can contain either per-share or account amounts. Match the
  // monthly estimate before assigning amounts to individual securities.
  function stockEntries(month) {
    const entries = [], unallocated = {};
    for (const [field, currency, tolerance] of [['krw','KRW',0.5], ['usd','USD',0.005]]) {
      const expected = Number(month.estimated?.[field] || 0);
      if (!(expected > 0)) continue;
      const candidates = (month.stocks || []).filter(stock => stock.paid !== true).map(stock => {
        const total = Number(stock.total_amount?.[field] || 0);
        return {stock, currency, hasTotal:total > 0,
          amount:total > 0 ? total : Number(stock.amount?.[field] || 0)};
      }).filter(x => Number.isFinite(x.amount) && x.amount > 0);
      const sum = candidates.reduce((n, x) => n + x.amount, 0);
      const scaled = candidates.map(x => ({...x, amount:x.hasTotal ? x.amount : x.amount * Number(x.stock.quantity)}));
      const scaledSum = scaled.reduce((n, x) => n + x.amount, 0);
      const matched = Math.abs(sum - expected) < tolerance ? candidates
        : Number.isFinite(scaledSum) && Math.abs(scaledSum - expected) < tolerance ? scaled : null;
      if (!matched) {
        unallocated[field] = expected;
        for (const entry of candidates) {
          if (entry.stock.name || entry.stock.code) entries.push({...entry, amount:0, amountUnavailable:true});
        }
        continue;
      }
      for (const entry of matched) {
        if (entry.stock.name || entry.stock.code) entries.push(entry);
        else unallocated[field] = (unallocated[field] || 0) + entry.amount;
      }
    }
    return {entries, unallocated};
  }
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
        if (item.forecast_source === 'toss_wts_annual') return true;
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
      return {...bucket, items, total_krw:items.reduce((sum, item) => sum + Number(item.payout_krw || 0), 0) + Number(bucket.wts_unallocated_krw || 0)};
    });
  }
  // WTS is a separate, unverified primary-account report. Keep Toss legacy
  // estimates out of the combined schedule while that report is displayed.
  function excludeTossLegacy(schedule, accounts, holdings, owner, year) {
    const eligible = accounts.filter(a => owner === '모두' || (a.owner || '모두') === owner);
    const byId = new Map(eligible.map(a => [String(a.id), a]));
    const isToss = a => ['토스', '토스증권'].includes(String(a?.broker || '').trim());
    return schedule.map(bucket => {
      if (Number(bucket.year) !== Number(year)) return bucket;
      const items = bucket.items.filter(item => {
        if (item.account_id != null) return !isToss(byId.get(String(item.account_id)));
        const currency = String(item.currency || 'KRW').toUpperCase();
        const matches = holdings.filter(h => byId.has(String(h.account_id))
          && String(h.currency || 'KRW').toUpperCase() === currency
          && code(h.code, currency) === code(item.code, currency)
          && Number(h.quantity) === Number(item.quantity));
        // Ambiguous rows involving Toss stay outside the total until mapped.
        return !matches.some(h => isToss(byId.get(String(h.account_id))));
      });
      return {...bucket, items, total_krw:items.reduce((sum, item) => sum + Number(item.payout_krw || 0), 0)};
    });
  }
  function mergeWts(schedule, reports, accounts, holdings, owner, fx) {
    // WTS reports the primary account without a verified Wealth owner.
    // Only the all-owner view can include that unassigned report.
    if (owner !== '모두') return schedule;
    let result = schedule;
    for (const report of reports || []) {
      if (!report || report.status !== 'ok') continue;
      result = excludeTossLegacy(result, accounts, holdings, owner, report.year);
      result = result.map(bucket => {
        if (Number(bucket.year) !== Number(report.year)) return bucket;
        const accountById = new Map(accounts.map(a => [String(a.id), a]));
        const nonTossItems = bucket.items.flatMap(item => {
          const currency = String(item.currency || 'KRW').toUpperCase();
          const ids = item.account_id != null ? [String(item.account_id)] :
            [...new Set(holdings.filter(h => String(h.currency || 'KRW').toUpperCase() === currency
              && code(h.code, currency) === code(item.code, currency)
              && Number(h.quantity) === Number(item.quantity)).map(h => String(h.account_id)))];
          const account = ids.length === 1 ? accountById.get(ids[0]) : null;
          if (!account || ['토스', '토스증권'].includes(String(account.broker || '').trim())) return [];
          return [{...item, account_id:account.id}];
        });
        const month = (report.monthly || []).find(m => Number(m.month) === Number(bucket.month));
        if (!month) return {...bucket, items:nonTossItems,
          total_krw:nonTossItems.reduce((n, item) => n + Number(item.payout_krw || 0), 0)};
        const additions = [];
        const {entries, unallocated} = stockEntries(month);
        for (const {stock, amount, currency, amountUnavailable} of entries) {
          const rate = currency === 'USD' ? fx : 1;
          additions.push({
            code:stock.code || '', name:stock.name || stock.code || '토스 WTS',
            currency, quantity:stock.quantity || 0, payout_orig:amount, amountUnavailable,
            payout_krw:Math.round(amount * rate), period:bucket.period,
            forecast_source:'toss_wts_annual', basis_label:'토스 WTS · 기본 계좌',
            timing_label:bucket.period + ' 예상 · WTS 기본 계좌'
          });
        }
        const unallocatedKrw = Math.round((unallocated.krw || 0) + (unallocated.usd || 0) * fx);
        const items = [...nonTossItems, ...additions];
        return {...bucket, items, wts_unallocated_krw:unallocatedKrw,
          total_krw:items.reduce((n, item) => n + Number(item.payout_krw || 0), 0) + unallocatedKrw};
      });
    }
    return result;
  }
  window.WealthTossDividendReconciliation = Object.freeze({code, stockEntries, merge, excludeReceived, excludeTossLegacy, mergeWts});
})();
