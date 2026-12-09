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

  const hasConfirmedListing = (ipo, today = todayKst()) => {
    const listing = dateParts(ipo?.actual_listing_date)?.value;
    if (!listing || listing > today) return false;
    const sources = ipo.sources || {};
    const evidence = sources.schedule_fields?.actual_listing_date;
    const observations = Array.isArray(sources.npay_historical_observations) ? sources.npay_historical_observations : [];
    const code = String(ipo.stock_code || '').trim();
    const completedDates = new Set([...observations, sources.npay]
      .filter(row => row?.schedule_source === 'npay_stock_completed_ipo' && row.ipo_status === '상장' &&
        typeof row.actual_listing_date === 'string' && String(row.stock_code || '').trim().toUpperCase() === code.toUpperCase())
      .map(row => row.actual_listing_date));
    if (evidence?.source === 'npay' && typeof evidence.value === 'string' &&
        evidence.raw_field === 'lcalDate (LISTING response, ipoStatus=상장)') completedDates.add(evidence.value);
    const naver = sources.naver;
    const naverCode = String(naver?.ipo_code || '').trim().replace(/^A(?=[a-z0-9]{6}$)/i, '');
    if (naver?.listing_confirmation_source === 'ipo_progress_LISTING' && naver.ipo_status === '상장' &&
        naverCode.toUpperCase() === code.toUpperCase() && typeof naver.actual_listing_date === 'string') {
      completedDates.add(naver.actual_listing_date);
    }
    const sourceConfirmed = /^[A-Za-z0-9]{6}$/.test(code) && completedDates.size === 1 && completedDates.has(listing);
    return Boolean(sources.official_historical_import || sources.official_historical_online ||
      (sources.krx?.listing_confirmation_source === 'finder_stkisu' &&
       sources.naver?.actual_listing_date === listing) || (ipo.market_state === 'LISTED' && sourceConfirmed));
  };

  function classifySchedule(ipo, today = todayKst()) {
    if (hasConfirmedListing(ipo, today)) return { group: 'LISTED', status: 'LISTED' };

    const state = ipo.market_state;
    const uncertain = state === 'DATE_UNKNOWN';
    const past = status => ({ group: 'PAST_SCHEDULE', status });
    const active = status => ({ group: 'ACTIVE', status: uncertain ? state : status });
    if (state === 'POSTPONED' || state === 'WITHDRAWN') return past(state);
    if (uncertain && (ipo.identity_review_required || ipo.sources?.npay_offering_restriction ||
        ipo.sources?.schedule_reconciliation?.status === 'review_required')) return past(state);

    const start = dateParts(ipo.subscription_start)?.value;
    const end = dateParts(ipo.subscription_end)?.value;
    const expected = dateParts(ipo.expected_listing_date)?.value;
    const actual = dateParts(ipo.actual_listing_date)?.value;
    if ((start && end && start > end) || (expected && expected < (end || start || ''))) {
      return past('DATE_UNKNOWN');
    }

    if (start && start > today) return active('UPCOMING');
    if (end && end >= today && (start || state === 'SUBSCRIPTION_OPEN')) {
      return active('SUBSCRIPTION_OPEN');
    }
    if (expected && expected >= today) return active('LISTING_UPCOMING');
    if (uncertain) return past(state);
    if (expected || (actual && actual <= today)) return past('LISTING_UNCONFIRMED');
    if (end && end < today) return past('SUBSCRIPTION_CLOSED');
    return past('DATE_UNKNOWN');
  }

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
  window.WealthIpoDateRules = Object.freeze({ hasConfirmedListing, classifySchedule });
})();
