(() => {
  'use strict';

  const dateParts = (value) => {
    const match = typeof value === 'string' ? value.match(/^(\d{4})-(\d{2})-(\d{2})$/) : null;
    if (!match) return null;
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const candidate = new Date(Date.UTC(year, month - 1, day));
    if (candidate.getUTCFullYear() !== year || candidate.getUTCMonth() !== month - 1 || candidate.getUTCDate() !== day) return null;
    return { year, month, day, value };
  };

  const todayKst = (now = new Date()) => window.WealthDateHelper.getKstIsoDate(now);

  const subscriptionStatus = (ipo, today = todayKst()) => {
    if (['POSTPONED','WITHDRAWN','DATE_UNKNOWN'].includes(ipo?.market_state)
        || ['postponed','withdrawn'].includes(ipo?.sources?.dart_schedule_status?.status)) return null;
    const start = dateParts(ipo?.subscription_start);
    const end = dateParts(ipo?.subscription_end);
    const current = dateParts(today);
    if (!start || !end || !current || start.value > end.value) return null;
    if (current.value < start.value) return '예정';
    if (current.value <= end.value) return '중';
    return '마감';
  };

  const hasConfirmedListing = ipo => {
    const date = ipo?.actual_listing_date;
    const sources = ipo?.sources || {};
    return /^\d{4}-\d{2}-\d{2}$/.test(date || '') &&
      Number.isFinite(Date.parse(date)) &&
      date <= new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10) &&
      Boolean(sources.official_historical_import || sources.official_historical_online ||
        (sources.krx?.listing_confirmation_source === 'finder_stkisu' &&
         sources.naver?.actual_listing_date === date));
  };

  const ipoMonthKey = (ipo) => {
    const raw = typeof ipo?.presentation_sort_date === 'string' ? ipo.presentation_sort_date.trim() : '';
    const parts = dateParts(raw);
    if (!parts) return null;
    const mm = String(parts.month).padStart(2, '0');
    return `${parts.year}-${mm}`;
  };

  const currentKstYearMonth = () => {
    const today = todayKst();
    const parts = dateParts(today);
    if (!parts) return { year: 2026, month: 9, key: '2026-09' };
    const mm = String(parts.month).padStart(2, '0');
    return { year: parts.year, month: parts.month, key: `${parts.year}-${mm}` };
  };

  const shiftIpoMonth = (year, month, delta) => window.WealthDateHelper.shiftYearMonth(year, month, delta);

  const getLatestPastMonth = (ipos) => {
    const pastIpos = (ipos || []).filter(item => item && hasConfirmedListing(item));
    const monthKeys = [];
    pastIpos.forEach(item => {
      const key = item.actual_listing_date.slice(0, 7);
      if (key) monthKeys.push(key);
    });
    if (monthKeys.length === 0) return null;
    monthKeys.sort().reverse();
    const latest = monthKeys[0];
    const [yStr, mStr] = latest.split('-');
    return { year: parseInt(yStr, 10), month: parseInt(mStr, 10), key: latest };
  };

  window.WealthIpoDate = {
    dateParts,
    todayKst,
    subscriptionStatus,
    ipoMonthKey,
    currentKstYearMonth,
    shiftIpoMonth,
    getLatestPastMonth,
  };

  // Internal dependency of the IPO schedule controller.
  window.WealthIpoDateRules = Object.freeze({ hasConfirmedListing });
})();
