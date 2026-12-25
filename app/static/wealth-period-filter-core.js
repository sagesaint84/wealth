(() => {
  'use strict';
  if (window.WealthPeriodFilter) return;

  const periodLabels = Object.freeze({'1D':'일간','1W':'주간','1M':'월간','1Y':'연간','ALL':'전체'});
  function createPeriodTabs(attribute = 'unifiedPeriod') {
    const controls = document.createElement('div');
    controls.className = 'heatmap-period-tabs';
    controls.setAttribute('role','group');
    controls.setAttribute('aria-label','조회 기간');
    for (const [mode,label] of Object.entries(periodLabels)) {
      const button = document.createElement('button');
      button.type = 'button'; button.className = 'heatmap-tab';
      button.dataset[attribute] = mode; button.textContent = label;
      controls.append(button);
    }
    return controls;
  }
  function dateRangeForMode(day, mode) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day || '');
    if (!match) return null;
    const [,y,m,d] = match.map(Number);
    const date = new Date(Date.UTC(y,m-1,d));
    if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m-1 || date.getUTCDate() !== d) return null;
    if (mode === 'ALL') return {from:'',to:''};
    let first = new Date(date), last = new Date(date);
    if (mode === '1W') {
      first.setUTCDate(d - (date.getUTCDay()+6)%7);
      last = new Date(first); last.setUTCDate(first.getUTCDate()+6);
    } else if (mode === '1M') {
      first = new Date(Date.UTC(y,m-1,1)); last = new Date(Date.UTC(y,m,0));
    } else if (mode === '1Y') {
      first = new Date(Date.UTC(y,0,1)); last = new Date(Date.UTC(y,11,31));
    } else if (mode !== '1D') return null;
    return {from:first.toISOString().slice(0,10),to:last.toISOString().slice(0,10)};
  }

  // Chart bucket keys use different formats for day, month and year.
  // Resolve them to a validated date before navigating a record screen.
  function bucketAnchor(key, mode) {
    if (typeof key !== 'string') return null;
    let day;
    if (mode === '1D' || mode === '1W') day = key;
    else if (mode === '1M' && /^\d{4}-\d{2}$/.test(key)) day = key + '-01';
    else if (mode === '1Y' && /^\d{4}$/.test(key)) day = key + '-01-01';
    else return null;
    return dateRangeForMode(day, mode) ? day : null;
  }

  const text = (value) => String(value ?? '').normalize('NFKC').replace(/\s+/g, ' ').trim();

  function normalizeYear(value, fallback = 'all') {
    const normalized = text(value);
    if (!normalized || normalized === '전체') return fallback;
    if (normalized === 'all') return 'all';
    return /^\d{4}$/.test(normalized) ? normalized : fallback;
  }

  function normalizeMonth(value) {
    if (value === null || value === undefined || value === '' || value === 'all' || value === '전체') return null;
    const month = Number(value);
    return Number.isInteger(month) && month >= 1 && month <= 12 ? month : null;
  }

  function recordYear(record, dateField = 'date') {
    return text(record?.[dateField]).slice(0, 4);
  }

  function recordMonth(record, dateField = 'date') {
    const month = Number(text(record?.[dateField]).slice(5, 7));
    return Number.isInteger(month) && month >= 1 && month <= 12 ? month : null;
  }

  function matchesPeriod(record, { year = 'all', month = null, dateField = 'date' } = {}) {
    const normalizedYear = normalizeYear(year, 'all');
    const normalizedMonth = normalizeMonth(month);
    if (normalizedYear !== 'all' && recordYear(record, dateField) !== normalizedYear) return false;
    if (normalizedMonth !== null && recordMonth(record, dateField) !== normalizedMonth) return false;
    return true;
  }

  function filterRecords(records, scope = {}) {
    return (Array.isArray(records) ? records : []).filter((record) => matchesPeriod(record, scope));
  }

  function compareRecordDatesNewestFirst(a, b) {
    return text(b?.date).localeCompare(text(a?.date));
  }

  function availableYears(records, { dateField = 'date', fallbackYear = null } = {}) {
    const years = [...new Set((Array.isArray(records) ? records : [])
      .map((record) => recordYear(record, dateField))
      .filter((year) => /^\d{4}$/.test(year)))];
    if (!years.length && fallbackYear && /^\d{4}$/.test(String(fallbackYear))) years.push(String(fallbackYear));
    return years.sort((a, b) => b.localeCompare(a));
  }

  function fixedYearRange(anchorYear, count = 6, selectedYear = null) {
    const anchor = Number(anchorYear);
    const years = [];
    if (Number.isInteger(anchor) && anchor >= 1900) {
      for (let offset = 0; offset < Math.max(1, Number(count) || 1); offset += 1) {
        years.push(String(anchor - offset));
      }
    }
    const selected = normalizeYear(selectedYear, 'all');
    if (selected !== 'all' && !years.includes(selected)) years.push(selected);
    return [...new Set(years)].sort((a, b) => b.localeCompare(a));
  }

  function scopeLabel(year, month, { allLabel = '전체 기간', annualSuffix = '년 전체' } = {}) {
    const normalizedYear = normalizeYear(year, 'all');
    const normalizedMonth = normalizeMonth(month);
    if (normalizedYear === 'all') return allLabel;
    if (normalizedMonth === null) return `${normalizedYear}${annualSuffix}`;
    return `${normalizedYear}년 ${normalizedMonth}월`;
  }

  function groupByMonth(records, year = 'all', dateField = 'date') {
    const normalizedYear = normalizeYear(year, 'all');
    return Array.from({ length: 12 }, (_, idx) => {
      const month = idx + 1;
      return {
        month,
        items: filterRecords(records, { year: normalizedYear, month, dateField }),
      };
    });
  }

  function groupByYear(records, years, dateField = 'date') {
    return (Array.isArray(years) ? years : []).map((year) => ({
      year: String(year),
      items: filterRecords(records, { year: String(year), month: null, dateField }),
    }));
  }

  window.WealthPeriodFilter = {
    createPeriodTabs, dateRangeForMode, bucketAnchor,
    text,
    normalizeYear,
    normalizeMonth,
    recordYear,
    recordMonth,
    matchesPeriod,
    filterRecords,
    compareRecordDatesNewestFirst,
    availableYears,
    fixedYearRange,
    scopeLabel,
    groupByMonth,
    groupByYear,
  };
})();
