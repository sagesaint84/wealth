/* Pure display formatting. No DOM, feature state, input events or API access. */
(() => {
  'use strict';

  function roundGroupedKoKr(value) {
    return Math.round(value).toLocaleString('ko-KR');
  }

  function formatWon(value) {
    if (value === null || value === undefined || value === '' || !Number.isFinite(Number(value))) return '—';
    return `${roundGroupedKoKr(Number(value))}원`;
  }

  function trimWonUnit(value) {
    const digits = Math.abs(value) >= 100 ? 0 : (Math.abs(value) >= 10 ? 1 : 2);
    return Number(value.toFixed(digits)).toLocaleString('ko-KR');
  }

  function compactWon(value) {
    const amount = Number(value) || 0;
    const abs = Math.abs(amount);
    if (abs >= 1e12) return `₩${trimWonUnit(amount / 1e12)}조`;
    if (abs >= 1e8) return `₩${trimWonUnit(amount / 1e8)}억`;
    if (abs >= 1e4) return `₩${trimWonUnit(amount / 1e4)}만`;
    return `₩${Math.round(amount).toLocaleString('ko-KR')}`;
  }

  function createTextMatcher(searchText) {
    const query = searchText.trim().toLowerCase();
    return value => !query || value.toLowerCase().includes(query);
  }

  function formatRecordCount(count) {
    return `${count}건`;
  }

  function formatMoney(num) {
    if (num === null || num === undefined || isNaN(num)) return '—';
    return roundGroupedKoKr(num);
  }

  function formatDecimalKoKr(value, maximumFractionDigits = 3) {
    if (value === null || value === undefined || value === '') return '—';
    const number = Number(value);
    return Number.isFinite(number)
      ? number.toLocaleString('ko-KR', { maximumFractionDigits }) : '—';
  }

  function fixedNumberKoKr(value, digits = 0) {
    if (value === null || value === undefined || value === '') return '—';
    const number = Number(value);
    return Number.isFinite(number) ? number.toLocaleString('ko-KR', { minimumFractionDigits: digits, maximumFractionDigits: digits }) : '—';
  }

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, character => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[character]));
  }

  // Reuse Intl for one display pass; callers retain their existing fallback.
  function createCurrencyFormatter(currency, fallback) {
    let formatter;
    try {
      formatter = new Intl.NumberFormat('ko-KR', {
        style: 'currency', currency, maximumFractionDigits: currency === 'KRW' ? 0 : 2,
      });
    } catch { /* Preserve the caller's legacy fallback. */ }
    return value => {
      if (value === null || value === undefined || value === '' || !Number.isFinite(Number(value))) return '—';
      if (currency === 'KRW') return formatWon(value);
      if (!formatter) return fallback(value);
      try { return formatter.format(Number(value || 0)); }
      catch { return fallback(value); }
    };
  }

  function escapeHtmlWithPaddedApostrophe(value) {
    return escapeHtml(value).replaceAll('&#39;', '&#039;');
  }

  function escapeOptionalHtml(value) {
    return value ? escapeHtml(value) : '';
  }

  function assetCategoryLabel(name) {
    return name === '현금·예수금' ? '현금' : name;
  }

  window.WealthFormat = Object.freeze({ assetCategoryLabel, createTextMatcher, formatRecordCount, formatMoney, formatWon, compactWon, roundGroupedKoKr, formatDecimalKoKr, fixedNumberKoKr, createCurrencyFormatter, escapeHtml, escapeHtmlWithPaddedApostrophe, escapeOptionalHtml });
})();
