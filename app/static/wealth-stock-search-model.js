(() => {
  'use strict';
  function localCandidates(all, raw) {
    const cleanRaw = raw.toLowerCase().replace(/\s+/g, '');
    // 1. 로컬 저장된 목록에서 즉각 검색

    const localMatches = all.filter(s => {
      const cleanStockName = s.name.toLowerCase().replace(/\s+/g, '');
      const cleanCode = s.code.toLowerCase().replace(/\s+/g, '');
      if (cleanStockName === '화이자' || cleanStockName.startsWith('화이자(')) {
        if (cleanRaw.includes('이자') && cleanRaw !== '화이자') return false;
      }
      return cleanStockName.includes(cleanRaw) || cleanCode.includes(cleanRaw);
    }).slice(0, 6);

    const exactMatch = all.find(s => {
      const cleanStockName = s.name.toLowerCase().replace(/\s+/g, '');
      if (cleanStockName === '화이자' || cleanStockName.startsWith('화이자(')) {
        if (cleanRaw.includes('이자') && cleanRaw !== '화이자') return false;
      }
      return cleanStockName === cleanRaw || s.name === raw;
    });

    return {localMatches, exactMatch};
  }
  function mergeCandidates(remote, local) {
    const candidates = [], seenCodes = new Set();
    for (const stock of [...(remote || []), ...local]) {
      const code = stock.code.toUpperCase();
      if (!seenCodes.has(code)) { seenCodes.add(code); candidates.push(stock); }
    }
    return candidates;
  }
  window.WealthStockSearchModel = Object.freeze({localCandidates, mergeCandidates});
})();
