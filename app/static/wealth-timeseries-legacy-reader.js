(() => {
  'use strict';
  function readLegacyNetWorthRecords() {
    const plot = document.getElementById('wealthHistoryPlot');
    if (!plot) return [];
    const records = [];
    plot.querySelectorAll('.wealth-history-point[data-history-date]').forEach(point => {
      const date = point.dataset.historyDate;
      const title = point.querySelector('title')?.textContent || '';
      const match = title.match(/순자산\s*([+-]?[\d,]+)원/);
      if (!date || !match) return;
      records.push({ date, net_worth: Number(match[1].replace(/,/g, '')) });
    });
    return records;
  }

  window.WealthTimeseriesLegacyReader=Object.freeze({readLegacyNetWorthRecords});
})();
