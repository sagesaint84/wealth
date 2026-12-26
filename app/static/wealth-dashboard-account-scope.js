(() => {
  'use strict';
  function selectOwnedAccounts(accounts, owner, {includeUnassigned = false} = {}) {
    return owner === '모두' ? accounts : accounts.filter(account => {
      const assigned = account.owner || '모두';
      return assigned === owner || (includeUnassigned && assigned === '모두');
    });
  }

  function accountCashKrw(account, fxRates = {}) {
    if (!account) return null;
    const finite = value => (typeof value === 'number' || typeof value === 'string' && value.trim() !== '') && Number.isFinite(Number(value)) ? Number(value) : null;
    if (Array.isArray(account.cash_known_currencies) && !account.cash_known_currencies.length) return null;
    const total = finite(account.cash_total_krw);
    if (total !== null) return total;
    const krw = finite(account.cash_krw ?? account.cash);
    const usd = finite(account.cash_usd);
    if (krw === null && usd === null) return null;
    const rate = finite(fxRates.USD);
    if (usd && !(rate > 0)) return null;
    return (krw ?? 0) + (usd ?? 0) * (rate || 0);
  }

  function usdKrwRate(fxRates = {}) {
    const rate = Number(fxRates?.USD);
    return Number.isFinite(rate) && rate > 0 ? rate : 1385;
  }

  function selectAccountsAndHoldings(source, owner) {
    if (owner === '모두') {
      return { accounts: source.accounts || [], holdings: source.holdings || [] };
    }

    const accounts = selectOwnedAccounts(source.accounts || [], owner);
    const ownedIds = new Set(accounts.map(account => account.id));
    const holdings = (source.holdings || []).filter(holding =>
      ownedIds.has(holding.account_id) || (holding.owner && holding.owner === owner)
    );
    return { accounts, holdings };
  }

  function propertyOwnerShare(r, owner) {
    const ownerships = (r.ownerships && r.ownerships.length)
      ? r.ownerships
      : [{ owner: r.owner || '모두', ratio: 100 }];

    let share = 1.0;
    if (owner !== '모두') {
      let matched = ownerships.find(x => x.owner === owner);
      if (!matched && r.owner && r.owner.includes(owner)) {
        const m = r.owner.match(new RegExp(`${owner}\\s*([0-9.]+)%`));
        if (m) {
          share = parseFloat(m[1]) / 100;
        } else {
          share = 0.5;
        }
      } else if (matched && matched.ratio > 0) {
        share = (matched.ratio || 100) / 100;
      } else {
        return null;
      }
    }

    return share;
  }

  window.WealthDashboardAccountScope=Object.freeze({selectOwnedAccounts,accountCashKrw,usdKrwRate,selectAccountsAndHoldings,propertyOwnerShare});
})();
