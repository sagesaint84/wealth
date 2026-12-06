(() => {
  'use strict';

  const period = window.WealthPeriodFilter;
  if (!period) {
    console.error('WealthPeriodFilter core is required before income period filters.');
    return;
  }

  const text = period.text;

  function brokerLabel(record) {
    return text(record?.broker);
  }

  function brokerMatches(record, broker) {
    const label = brokerLabel(record);
    if (broker === '__unassigned__') return !label;
    return label === broker;
  }

  function brokerChoicesFromRecords(records) {
    const counts = new Map();
    let unassigned = 0;
    (Array.isArray(records) ? records : []).forEach((record) => {
      const broker = brokerLabel(record);
      if (!broker) {
        unassigned += 1;
        return;
      }
      counts.set(broker, (counts.get(broker) || 0) + 1);
    });
    return {
      rows: [...counts.entries()].sort((a, b) => a[0].localeCompare(b[0], 'ko')),
      unassigned,
    };
  }

  function compareRecordDatesNewestFirst(a, b) {
    return text(b?.date).localeCompare(text(a?.date));
  }

  function filterNewestRecords(records, scope) {
    return period.filterRecords(records, scope).sort(compareRecordDatesNewestFirst);
  }

  function escapeOption(value) {
    return window.WealthFormat.escapeHtml(text(value));
  }

  function ensureBrokerSelect(yearId, selectId, label, onChange) {
    const yearSelect = document.getElementById(yearId);
    if (!yearSelect?.parentElement) return null;

    let select = document.getElementById(selectId);
    if (!select) {
      select = document.createElement('select');
      select.id = selectId;
      select.className = 'heatmap-select';
      select.style.minWidth = '130px';
      select.style.fontSize = '12px';
      select.setAttribute('aria-label', label);
      yearSelect.parentElement.appendChild(select);
      select.addEventListener('change', () => onChange(select.value || 'all'));
    }
    return select;
  }

  function syncBrokerOptions(select, { rows, unassigned }, currentBroker) {
    const values = new Set(['all', ...rows.map(([broker]) => broker)]);
    if (unassigned) values.add('__unassigned__');
    const selected = values.has(currentBroker) ? currentBroker : 'all';

    const options = [
      '<option value="all">전체 증권사</option>',
      ...rows.map(([broker, count]) => `<option value="${escapeOption(broker)}">${escapeOption(broker)} (${count})</option>`),
      ...(unassigned ? [`<option value="__unassigned__">증권사 미지정 (${unassigned})</option>`] : []),
    ];
    const html = options.join('');
    if (select.innerHTML !== html) select.innerHTML = html;
    select.value = selected;
    return selected;
  }

  const shared = {
    period, brokerMatches, brokerChoicesFromRecords, ensureBrokerSelect, syncBrokerOptions,
    compareRecordDatesNewestFirst, filterNewestRecords,
  };
  const dividend = window.WealthDividendPeriodBrokerFilter.create(shared);
  dividend.replaceLoader();
  const pnl = window.WealthRealizedPnlBrokerFilter.create(shared);
  pnl.replaceRenderer();
  pnl.bindBulkClear();
  dividend.bindYearSelection();

  const observer = new MutationObserver(() => {
    if (!document.getElementById('pnlBrokerFilter')) pnl.restoreBrokerFilter();
    if (!document.getElementById('dividendBrokerFilter')) dividend.ensureDividendBrokerFilter();
  });

  function install() {
    pnl.installBrokerFilter();
    dividend.ensureDividendBrokerFilter();
    observer.observe(document.body, { childList: true, subtree: true });
    dividend.catchUpActiveView();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install, { once: true });
  else install();

  window.WealthIncomePeriodBrokerFilter = {
    text,
    buildBrokerFilteredData: pnl.buildBrokerFilteredData,
    brokerChoices: pnl.brokerChoices,
    buildDividendFilteredData: dividend.buildDividendFilteredData,
    dividendAvailableYears: dividend.dividendAvailableYears,
    dividendBrokerChoices: dividend.dividendBrokerChoices,
    clearDividendMonthForYearSelection: dividend.clearDividendMonthForYearSelection,
    syncDividendAnnualLabel: dividend.syncDividendAnnualLabel,
    pnlClearErrorMessage: pnl.pnlClearErrorMessage,
    clearPnlRequestUrl: pnl.clearPnlRequestUrl,
    clearAllPnlConfirmationMessage: pnl.clearAllPnlConfirmationMessage,
  };
})();
