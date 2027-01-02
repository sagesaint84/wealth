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
                    getUserProfile, document, window }) {
let expanded = false;
function preferenceKey() {
  const profile = getUserProfile?.();
  const id = profile?.id || profile?.username;
  return id ? `wealth.stock-sector-limit.v1:${encodeURIComponent(String(id))}` : null;
}
function displayLimit() {
  try {
    const value = localStorage.getItem(preferenceKey());
    return ['5','10','15','all'].includes(value) ? value : '10';
  } catch (_) { return '10'; }
}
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
  if (!rows.length) return;
  const limit = displayLimit();
  const controls = document.createElement('div');
  controls.className = 'stock-sector-display-controls';
  const label = document.createElement('label');
  label.append('목록 표시 ');
  const select = document.createElement('select');
  select.className = 'wealth-ui-select';
  for (const value of ['5','10','15','all']) select.add(new Option(value === 'all' ? '전체' : value + '개', value));
  select.value = limit;
  select.disabled = !preferenceKey();
  select.addEventListener('change', () => {
    const key = preferenceKey();
    if (!key) return;
    try { localStorage.setItem(key, select.value); }
    catch (_) { select.value = limit; return; }
    expanded = false;
    renderAllocationDonut(items);
  });
  label.append(select); controls.append(label);
  root.querySelector('.wealth-portfolio-chart-head')?.after(controls);
  const count = limit === 'all' ? rows.length : Number(limit);
  const legend = root.querySelector('.wealth-portfolio-legend');
  if (!legend || rows.length <= count) return;
  const legendRows = [...legend.querySelectorAll('.wealth-portfolio-legend-row')];
  legendRows.slice(count).forEach(row => { row.hidden = !expanded; });
  const remainder = rows.slice(count).reduce((sum, row) => sum + row.value, 0);
  const toggle = document.createElement('button');
  toggle.type = 'button'; toggle.className = 'button secondary stock-sector-remainder';
  toggle.textContent = expanded ? '나머지 접기' : `나머지 ${rows.length-count}개 · ${window.WealthFormat.formatWon(remainder)} (${(remainder/total*100).toFixed(1)}%) 펼치기`;
  toggle.setAttribute('aria-expanded', String(expanded));
  toggle.addEventListener('click', () => { expanded = !expanded; renderAllocationDonut(items); });
  legend.append(toggle);
}

// ── 자산 분류 (섹터/자산군) 클릭 시 보유종목 자동 검색 & 스크롤 연동 ─────────────
function filterHoldingsByClassification(name) {
  const dashboard = getDashboard();
  if (!name) return;
  const searchInput = $("#searchInput");
  if (!searchInput) return;

  // Select the existing holdings tab before using its normal search.
  document.querySelector('.wealth-invest-tabs button[data-invest="holdings"]')?.click();
  const currentVal = searchInput.value.trim();
  // 동일 항목 재클릭 시 검색어 해제(토글)
  if (currentVal.toLowerCase() === name.toLowerCase()) {
    searchInput.value = '';
  } else {
    searchInput.value = name;
  }

  searchInput.dispatchEvent(new Event('input', { bubbles:true }));

  const holdingsPanel = document.getElementById('holdingsPanel');

  // 보유종목 섹션으로 부드럽게 스크롤 & 검색창 하이라이트
  if (holdingsPanel) {
    holdingsPanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  searchInput.focus();
  searchInput.classList.remove('search-pulse');
  void searchInput.offsetWidth; // re-flow
  searchInput.classList.add('search-pulse');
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
