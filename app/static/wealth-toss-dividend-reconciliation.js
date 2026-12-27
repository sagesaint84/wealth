/* Merge account-level Toss estimates only into empty security/month slots. */
(() => {
  'use strict';
  const code = (value, currency) => {
    const text = String(value || '').trim().toUpperCase();
    return currency === 'KRW' && /^A[0-9A-Z]{6}$/.test(text) ? text.slice(1) : text;
  };
  const isToss = account => ['토스', '토스증권'].includes(String(account?.broker || '').trim());
  const normalizedName = value => String(value || '').normalize('NFKC').trim().replace(/\s+/g, ' ').toUpperCase();
  // Match identifiers first. An exact name is usable only when it identifies
  // one security in the same currency across the holdings.
  function matchingHoldings(stock, currency, holdings) {
    const eligible = holdings.filter(h => String(h.currency || 'KRW').toUpperCase() === currency
      && Number(h.quantity) > 0 && h.account_id != null);
    const ids = new Set([stock.code, stock.isin].map(v => code(v, currency)).filter(Boolean));
    const direct = eligible.filter(h => [h.code, h.isin].some(v => v && ids.has(code(v, currency))));
    if (direct.length) {
      if (new Set(direct.map(h => code(h.code, currency))).size === 1) return direct;
      return [];
    }
    const name = normalizedName(stock.name);
    if (!name) return [];
    const named = eligible.filter(h => normalizedName(h.name) === name);
    return new Set(named.map(h => code(h.code, currency)).filter(Boolean)).size === 1 ? named : [];
  }

  function wtsCode(stock, currency, holdings, accounts) {
    const matched = matchingHoldings(stock, currency, holdings);
    const tossIds = new Set(accounts.filter(a => isToss(a) && a.source === 'toss_api').map(a => String(a.id)));
    const primary = matched.filter(h => tossIds.has(String(h.account_id)));
    const ticker = String(stock.name || '').trim().toUpperCase();
    const raw = stock.code || stock.isin || '';
    // The same US security can be stored in holdings as an ISIN in one
    // account and as a ticker in another. Use the reported ticker consistently.
    if (currency === 'USD' && /^[A-Z][A-Z0-9.]{0,5}$/.test(ticker)
        && (code(raw, currency) === ticker || /^US[0-9A-Z]{9,12}$/i.test(raw))) return ticker;
    return code(primary[0]?.code || matched[0]?.code ||
      (currency === 'USD' && /^US[0-9A-Z]{9,12}$/.test(raw) && /^[A-Z][A-Z0-9.]{0,5}$/.test(ticker)
        ? ticker : raw), currency);
  }
  function scaleOtherAccounts(entries, accounts, holdings, period, fx) {
    const byId = new Map(accounts.map(a => [String(a.id), a]));
    const groups = new Map();
    for (const entry of entries) {
      if (entry.amountUnavailable || !(entry.amount > 0) || !(Number(entry.stock.quantity) > 0)) continue;
      const matches = matchingHoldings(entry.stock, entry.currency, holdings);
      if (!matches.some(h => isToss(byId.get(String(h.account_id))))) continue;
      const symbol = code(matches[0].code, entry.currency);
      if (!symbol) continue;
      const key = symbol + '|' + entry.currency;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push({entry, matches});
    }
    const additions = [];
    for (const group of groups.values()) {
      // Multiple payments in the same month cannot safely be distinguished
      // from duplicate WTS rows without an event identifier.
      if (group.length !== 1) continue;
      const {entry, matches} = group[0];
      const perShare = entry.amount / Number(entry.stock.quantity);
      for (const h of matches) {
        const account = byId.get(String(h.account_id));
        if (!account || isToss(account)) continue;
        const amount = perShare * Number(h.quantity);
        const krw = Math.round(amount * (entry.currency === 'USD' ? fx : 1));
        if (!Number.isFinite(krw) || !(krw > 0)) continue;
        additions.push({code:code(h.code, entry.currency), name:h.name || entry.stock.name || h.code,
          currency:entry.currency, account_id:account.id, quantity:Number(h.quantity),
          payout_orig:amount, payout_krw:krw, period, dated:false,
          forecast_source:'toss_wts_scaled', basis_label:'토스 WTS 주당 예상액 × 보유 수량',
          timing_label:period + ' 예상 · 토스 기준 환산'});
      }
    }
    return additions;
  }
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
    // WTS may include a KRW conversion alongside a USD payment, sometimes
    // under an ISIN and a ticker respectively. Keep the native USD row when
    // both identify the same security and quantity.
    const aliases = stock => [stock.code, stock.isin, stock.name]
      .map(normalizedName).filter(Boolean);
    const usdRows = entries.filter(x => x.currency === 'USD' && !x.amountUnavailable);
    const nativeEntries = entries.filter(x => {
      if (x.currency !== 'KRW') return true;
      const ids = new Set(aliases(x.stock));
      return !usdRows.some(y => Number(y.stock.quantity) === Number(x.stock.quantity)
        && aliases(y.stock).some(id => ids.has(id)));
    });
    return {entries:nativeEntries, unallocated};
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
    // Resolve an ISIN or ticker against holdings in this account only.
    // Ambiguous identifiers remain unchanged rather than suppressing another security.
    const accountCode = (id, symbol, currency) => {
      const normalized = code(symbol, currency);
      const matches = new Set(holdings.filter(h => String(h.account_id) === String(id)
        && String(h.currency || 'KRW').toUpperCase() === currency
        && [h.code, h.isin].some(value => value && code(value, currency) === normalized))
        .map(h => code(h.code, currency)).filter(Boolean));
      return matches.size === 1 ? [...matches][0] : normalized;
    };
    const identity = (id, symbol, currency, month) =>
      JSON.stringify([String(id), accountCode(id, symbol, currency), currency, month]);
    for (const r of receipts || []) {
      if (r.income_type === 'account_interest' || r.type === 'INTEREST') continue;
      const month = String(r.date || '').slice(0, 7);
      if (today && String(r.date || '') > today) continue;
      const currency = String(r.currency || 'KRW').toUpperCase();
      const symbol = r.code || r.symbol;
      if (!symbol || !/^\d{4}-\d{2}$/.test(month) || !(Number(r.amount) > 0)) continue;
      let matches = r.account_id ? eligible.filter(a => String(a.id) === String(r.account_id))
        : eligible.filter(a => a.name === r.account_name && (a.owner || '모두') === (r.owner || '모두')
          && (!r.broker || a.broker === r.broker));
      // Older Toss imports used a different account label. Resolve only when
      // the receipt explicitly names Toss and its owner has one Toss account.
      if (!r.account_id && matches.length === 0 && ['토스', '토스증권'].includes(String(r.broker || '').trim())) {
        const candidates = eligible.filter(a => isToss(a) && (a.owner || '모두') === (r.owner || '모두'));
        if (candidates.length === 1 && candidates[0].source === 'toss_api') matches = candidates;
      }
      if (matches.length === 1) received.add(identity(matches[0].id, symbol, currency, month));
    }
    return schedule.map(bucket => {
      const items = bucket.items.filter(item => {
        if (item.forecast_source === 'toss_wts_annual') {
          const tossAccounts = eligible.filter(isToss);
          const primary = tossAccounts.filter(a => a.source === 'toss_api');
          const candidates = primary.length ? primary : tossAccounts;
          if (candidates.length !== 1) return true;
          const account = candidates[0];
          const currency = String(item.currency || 'KRW').toUpperCase();
          return !received.has(identity(account.id, item.code, currency, bucket.period));
        }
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
      return {...bucket, items, received_excluded:bucket.items.filter(item => !items.includes(item)), total_krw:items.reduce((sum, item) => sum + Number(item.payout_krw || 0), 0) + Number(bucket.wts_unallocated_krw || 0)};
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
        const parsed = stockEntries(month);
        const seenEntries = new Set();
        const entries = parsed.entries.filter(({stock, currency}) => {
          const identity = JSON.stringify([wtsCode(stock, currency, holdings, accounts), currency, Number(stock.quantity || 0)]);
          if (seenEntries.has(identity)) return false;
          seenEntries.add(identity);
          return true;
        });
        const unallocated = parsed.unallocated;
        const scaled = scaleOtherAccounts(entries, accounts, holdings, bucket.period, fx);
        const scaledKeys = new Set(scaled.map(item => JSON.stringify([String(item.account_id), item.code, item.currency])));
        const remaining = nonTossItems.filter(item => !scaledKeys.has(JSON.stringify([
          String(item.account_id), code(item.code, item.currency), item.currency
        ])));
        const seenWts = new Set();
        for (const {stock, amount, currency, amountUnavailable} of entries) {
          const rate = currency === 'USD' ? fx : 1;
          const resolvedCode = wtsCode(stock, currency, holdings, accounts);
          const identity = JSON.stringify([code(resolvedCode, currency), currency, Number(stock.quantity || 0)]);
          // WTS can report the same holding as both an ISIN and a ticker.
          if (seenWts.has(identity)) continue;
          seenWts.add(identity);
          additions.push({
            code:resolvedCode, name:stock.name || stock.code || '토스 WTS',
            currency, quantity:stock.quantity || 0, payout_orig:amount, amountUnavailable,
            payout_krw:Math.round(amount * rate), period:bucket.period,
            forecast_source:'toss_wts_annual', basis_label:'토스 WTS · 기본 계좌',
            timing_label:bucket.period + ' 예상 · WTS 기본 계좌'
          });
        }
        const unallocatedKrw = Math.round((unallocated.krw || 0) + (unallocated.usd || 0) * fx);
        const items = [...remaining, ...additions, ...scaled];
        return {...bucket, items, wts_unallocated_krw:unallocatedKrw,
          total_krw:items.reduce((n, item) => n + Number(item.payout_krw || 0), 0) + unallocatedKrw};
      });
    }
    return result;
  }
  // Apply source replacement and account scaling before excluding received
  // dividends. All views consume the same resulting schedule.
  function composeForecast(schedule, {reports, accounts, holdings, owner, fx, receipts, today}) {
    const merged = mergeWts(schedule, reports, accounts, holdings, owner, fx);
    return excludeReceived(merged, receipts, accounts, holdings, owner, today);
  }

  window.WealthTossDividendReconciliation = Object.freeze({code, stockEntries, merge, excludeReceived, excludeTossLegacy, mergeWts, composeForecast});
})();
