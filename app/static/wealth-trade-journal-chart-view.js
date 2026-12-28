(() => {
  'use strict';
  const esc = value => window.WealthFormat.escapeHtml(String(value ?? ''));
  function buyChart(root,currency,items,total,mode = 'stock',side = '매수') {
    const chart = window.WealthDonutChart;
    const colors = window.WealthColorPreferences;
    const colorGroup = mode === 'sector' ? 'stock_category_colors' : 'journal_stock_colors';
    const segments = chart.segments(items.map((item,i) => {
      const registered = mode === 'sector' ? colors.findStockCategory(item.name) : null;
      const category = mode === 'sector' ? {name:item.name, ...(registered?.key.startsWith('id:') ? {key:decodeURIComponent(registered.key.slice(3))} : {})} : {key:'journal-stock:' + item.key,name:item.name};
      return {...item,key:String(i+1),colorKey:colors.keyFor(colorGroup,category),
        color:colors.register(colorGroup,category,chart.palette[i % chart.palette.length])};
    }),item => item.percent);
    const group = document.createElement('div');
    group.className = 'wealth-bucket-chart-row';
    const totalLabel = document.createElement('strong');
    totalLabel.className = 'trade-chart-total';
    totalLabel.textContent = total;
    root.append(totalLabel);
    group.innerHTML = '<div class="wealth-bucket-donut" role="img" aria-label="' + currency +
      ' ' + side + ' 비중"><span>' + side + ' 합계</span><strong>' + currency + '</strong></div>' +
      '<div class="wealth-bucket-legend">' + segments.map(item =>
        '<div class="wealth-bucket-legend-row has-color-control" data-donut-key="' + item.key +
        '" style="--bucket-color:' + item.color + '"><button type="button" class="wealth-inline-color-control" data-journal-color data-inline-color' +
        ' data-color-group="' + colorGroup + '" data-color-key="' + esc(item.colorKey) +
        '" data-color-label="' + esc(item.name) + '" aria-label="' + esc(item.name + ' 색상 변경') +
        '" aria-haspopup="dialog" style="--chosen-color:' + item.color + '"></button>' +
        '<button type="button" class="button text compact" data-donut-select aria-pressed="false" title="' +
        esc(item.name + (item.code ? ' · ' + item.code : '')) + '">' +
        esc(item.name) +
        '</button><strong>' + item.percent.toFixed(1) + '%</strong><small>' + esc(item.amount) +
        '</small><span class="journal-share-track" aria-hidden="true"><span style="width:' +
        Math.max(0,Math.min(100,item.percent)) + '%"></span></span></div>'
      ).join('') + '</div>';
    root.append(group);
    chart.bind(group.firstElementChild,segments,{root:group,legend:group.lastElementChild,pin:true});
  }

  window.WealthTradeJournalChartView = Object.freeze({buyChart});
})();
