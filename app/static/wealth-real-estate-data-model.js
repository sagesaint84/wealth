/* Existing sold-property identification rules, independent of DOM and requests. */
(() => {
  'use strict';
  function soldRecords(properties, soldList, dashboard, pnlData) {
    const candidates = [
      ...(soldList || []), ...(dashboard?.sold_real_estates || []),
      ...(dashboard?.realized_pnl_records || []), ...(pnlData?.records || []),
    ];
    const names = properties.map(r => (r.name || '').trim()).filter(n => n.length >= 2);
    const keywords = /부동산|아파트|오피스텔|빌라|주택|단지|상가|토지|건물|원룸|분양권|재개발/i;
    const records = new Map();
    for (const row of candidates) {
      if (!row || !row.id) continue;
      const name = row.name || '', memo = row.memo || '';
      if (row.asset_type === 'real_estate' || row.code === 'REAL_ESTATE' || row.broker === '부동산'
          || name.includes('[부동산]') || name.includes('부동산') || names.some(n => name.includes(n))
          || keywords.test(name) || (memo && keywords.test(memo) && row.asset_type !== 'stock')) {
        records.set(row.id, row);
      }
    }
    return [...records.values()].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  }
  const api = Object.freeze({soldRecords});
  if (typeof window !== 'undefined') window.WealthRealEstateDataModel = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
