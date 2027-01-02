/* Sector/classification View. Shared donut geometry remains owned by WealthDonutChart. */
(() => {
  'use strict';

const SECTOR_COLORS = [
  '#8e70fa', '#38bdf8', '#34d399', '#f59e0b', '#ec4899',
  '#a78bfa', '#06b6d4', '#10b981', '#f97316', '#fb7185',
  '#6366f1', '#14b8a6', '#84cc16', '#eab308', '#d946ef', '#64748b'
];

  function registerCategories(items) {
    return (items || []).filter(item => Number(item.market_value_krw) > 0).map((item,index) => {
      const colors=window.WealthColorPreferences;
      return {key:colors.keyFor('stock_category_colors',item),
        color:colors.register('stock_category_colors',item,SECTOR_COLORS[index % SECTOR_COLORS.length])};
    });
  }

  function create({ $, html, money, number, signClass, getDashboard, getRawDashboard,
                    openHoldingsSearch, document, window }) {
// Stock page remains stock-focused; the former asset/stock UI toggle is not user-facing.


function renderAllocationDonut(items) {
  const root = $("#sectorDonutWrap");
  if (!root) return;
  registerCategories(items);
  const rows = (items || []).filter(item => Number(item.market_value_krw) > 0).map((item,index) => ({
    ...item, key:'classification:' + String(item.name || ''), value:Number(item.market_value_krw),
    colorKey:window.WealthColorPreferences.keyFor('stock_category_colors',item),
    color:window.WealthColorPreferences.register('stock_category_colors',item,SECTOR_COLORS[index % SECTOR_COLORS.length]),
    amountText:window.WealthFormat.formatWon(item.market_value_krw), detail:number(item.holding_count,0) + '종목',
    metricText:(item.return_rate >= 0 ? '+' : '') + number(item.return_rate,2) + '%',
    metricClass:signClass(item.profit_krw)
  }));
  const total = rows.reduce((sum,item) => sum + item.value,0);
  window.WealthDonutChart.renderPortfolio(root, {title:'주식 자산 구성',caption:'섹터별 평가금액 비중',
    totalText:window.WealthFormat.formatWon(total),centerLabel:'주식 자산',centerText:window.WealthFormat.compactWon(total),
    items:rows,colorGroup:'stock_category_colors',onSelect:item => filterHoldingsByClassification(item.name)});
}

// Portfolio sectors and heatmap symbols share the holdings navigation path.
function filterHoldingsByClassification(name) {
  if (name) openHoldingsSearch(name, { sector:name });
}

function renderClassifications(previewItems = null) {
  const dashboard = getDashboard();
  const rawDashboard = getRawDashboard();
  renderAllocationDonut(previewItems || dashboard?.sector_classifications || rawDashboard?.sector_classifications || []);
}

    return Object.freeze({ renderClassifications, filterHoldingsByClassification });
  }

  window.WealthSectorView = Object.freeze({ create, registerCategories });
})();
