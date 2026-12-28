(() => {
  'use strict';
  // Search results may include a best suggestion even when the query is partial.
  // Only use an exact identity for unattended form submission.
  const isMixedDomesticCode = value => /^(?=.*[a-z])(?=.*[0-9])[a-z0-9]{6}$/i.test(value);
  function confirmedSearchResult(result, query) {
    const normalize = value => String(value || '').trim().replace(/\s+/g, '').toUpperCase();
    const key = normalize(query);
    if (!key || !result?.found || !result.code) return null;
    return [result.code, result.name].some(value => normalize(value) === key) ? result : null;
  }

  function lookupStock(api, query) {
    return api(`/api/stock-search?q=${encodeURIComponent(query)}`);
  }

  async function lookupConfirmed(api, query) {
    const result = await lookupStock(api, query);
    return confirmedSearchResult(result, query);
  }

  window.WealthStockIdentity = Object.freeze({confirmedSearchResult, lookupStock, lookupConfirmed, isMixedDomesticCode});
})();
