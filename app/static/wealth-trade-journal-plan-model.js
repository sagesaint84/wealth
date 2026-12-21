(() => {
  'use strict';
  function holdingTargets(items,accounts,owner) {
    const choices = new Map();
    for (const h of items) {
      const account = accounts.find(a => a.id === h.account_id);
      if (!account || (owner !== '모두' && account.owner !== owner) ||
          (h.owner && h.owner !== account.owner)) continue;
      const market = ['KRX','KR'].includes(h.market) && h.currency === 'KRW' ? 'kr' :
        ['US','TOSS_US','NAS','NYS','AMX'].includes(h.market) && h.currency === 'USD' ? 'us' : null;
      if (!market || !(market === 'kr' ? /^[0-9A-Z]{6}$/ : /^[A-Z][A-Z0-9.-]{0,19}$/).test(h.code || '')) continue;
      choices.set(account.id,{owner:account.owner,account:account.label,account_id:account.id,
        market,currency:h.currency,code:h.code,name:h.name,sector:h.sector || '',method:'unknown',status:'보유'});
    }
    return [...choices.values()];
  }

  window.WealthTradeJournalPlanModel=Object.freeze({holdingTargets});
})();
