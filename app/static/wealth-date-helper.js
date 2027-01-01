(() => {
  'use strict';

  function getKstDateParts(now = new Date()) {
    try {
      const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: 'Asia/Seoul',
        year: 'numeric',
        month: 'numeric',
        day: 'numeric',
      }).formatToParts(now).reduce((acc, p) => {
        if (p.type !== 'literal') acc[p.type] = p.value;
        return acc;
      }, {});
      const year = parseInt(parts.year, 10);
      const month = parseInt(parts.month, 10);
      const day = parseInt(parts.day, 10);
      return { year, month, day };
    } catch (e) {
      const d = new Date(new Date(now).getTime() + 9 * 60 * 60 * 1000);
      return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
    }
  }

  function formatMonthLabel(month) {
    const n = Number(month);
    return Number.isInteger(n) && n >= 1 && n <= 12 ? String(n).padStart(2, '0') + '월' : '—';
  }

  function getKstYearMonth(now = new Date()) {
    const { year, month } = getKstDateParts(now);
    const key = `${year}-${String(month).padStart(2, '0')}`;
    return { year, month, key };
  }

  function getKstIsoDate(now = new Date()) {
    const { year, month, day } = getKstDateParts(now);
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }

  function getKstDateRange(dayCount = 30, now = new Date()) {
    const count = Number(dayCount);
    if (!Number.isInteger(count) || count < 1) throw new RangeError('dayCount must be a positive integer');
    const { year, month, day } = getKstDateParts(now);
    const todayUtc = Date.UTC(year, month - 1, day);
    const start = new Date(todayUtc - (count - 1) * 24 * 60 * 60 * 1000);
    const format = date => `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
    return { fromDate: format(start), toDate: format(new Date(todayUtc)) };
  }

  function shiftYearMonth(year, month, delta) {
    let y = Number(year);
    let m = Number(month) + Number(delta);
    while (m < 1) {
      m += 12;
      y -= 1;
    }
    while (m > 12) {
      m -= 12;
      y += 1;
    }
    const key = `${y}-${String(m).padStart(2, '0')}`;
    return { year: y, month: m, key };
  }

  function parseYearMonth(str) {
    if (typeof str !== 'string') return null;
    const trimmed = str.trim();
    const m1 = trimmed.match(/^(\d{4})-(\d{1,2})$/);
    if (m1) {
      const y = parseInt(m1[1], 10);
      const m = parseInt(m1[2], 10);
      if (m >= 1 && m <= 12) {
        return { year: y, month: m, key: `${y}-${String(m).padStart(2, '0')}` };
      }
    }
    const m2 = trimmed.match(/^(\d{4})년\s*(\d{1,2})월$/);
    if (m2) {
      const y = parseInt(m2[1], 10);
      const m = parseInt(m2[2], 10);
      if (m >= 1 && m <= 12) {
        return { year: y, month: m, key: `${y}-${String(m).padStart(2, '0')}` };
      }
    }
    return null;
  }

  function getMonthDateRange(year, month) {
    const startDate = new Date(Date.UTC(year, month - 1, 1));
    const endDate = new Date(Date.UTC(year, month, 0));
    const fromStr = startDate.toISOString().slice(0, 10);
    const toStr = endDate.toISOString().slice(0, 10);
    return { fromStr, toStr, lastDay: endDate.getUTCDate(), firstDayOfWeek: startDate.getUTCDay() };
  }

  // Split inputs use calendar month lengths while keeping their browser-local fallback date.
  function getDaysInMonth(year, month) {
    return new Date(year, month, 0).getDate();
  }

  function formatKstTimestamp(value, { invalid, includeYear = false } = {}) {
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return invalid;
    return parsed.toLocaleString('ko-KR', {
      timeZone: 'Asia/Seoul',
      ...(includeYear ? { year: 'numeric' } : {}),
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  }

  const api = { getKstDateParts, getKstYearMonth, getKstIsoDate, getKstDateRange, shiftYearMonth, parseYearMonth };
  window.WealthDateHelper = { ...api, formatMonthLabel, getDaysInMonth, getMonthDateRange, formatKstTimestamp };
  // Preserve legacy classic-script globals as references to the same owner.
  Object.assign(window, api);
})();
