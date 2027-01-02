/* Unified period/bucketing controls for Wealth financial time-series charts. */
(() => {
  'use strict';
  function incomeColor(key) {
    return window.WealthColorPreferences?.incomeColors()[key] || (key === 'dividend' ? '#FFE082' : '#FFBE4D');
  }

  const core = window.WealthTimeseriesPeriodCore;
  const chartRenderer = window.WealthTimeseriesChartRenderer;
  if (!core) {
    console.error('WealthTimeseriesPeriodCore is required.');
    return;
  }

  if (!chartRenderer) {
    console.error('WealthTimeseriesChartRenderer is required.');
    return;
  }

  if (typeof window.WealthTimeseriesSources?.create !== 'function') {
    console.error('WealthTimeseriesSources is required.');
    return;
  }

  if (typeof window.WealthTimeseriesInteraction?.create !== 'function') {
    console.error('WealthTimeseriesInteraction is required.');
    return;
  }

  if (typeof window.WealthTimeseriesPresentation?.create !== 'function') {
    console.error('WealthTimeseriesPresentation is required.');
    return;
  }

  if (typeof window.WealthTimeseriesFlowCoordinator?.create !== 'function') {
    console.error('WealthTimeseriesFlowCoordinator is required.');
    return;
  }

  const { MODES, aggregateState, aggregateFlow } = core;
  const MODE_ORDER = [MODES.DAY, MODES.WEEK, MODES.MONTH, MODES.YEAR, MODES.ALL];
  const MODE_LABEL = {
    [MODES.DAY]: '일간',
    [MODES.WEEK]: '주간',
    [MODES.MONTH]: '월간',
    [MODES.YEAR]: '연간',
    [MODES.ALL]: '전체',
  };
  const STYLE_ID = 'wealthUnifiedTimeseriesStyles';
  const modes = {
    stock: MODES.DAY,
    networth: MODES.DAY,
    pnl: MODES.DAY,
    dividend: MODES.DAY,
    ledger: MODES.DAY,
  };
  const chartRanges={stock:null,networth:null};
  function inChartRange(row,kind) {
    const range=chartRanges[kind];
    return !range || (String(row.date || '').slice(0,10)>=range.from && String(row.date || '').slice(0,10)<=range.to);
  }
  window.addEventListener('wealth:chart-range',event=>{
    const {kind,range}=event.detail;
    if(!Object.hasOwn(chartRanges,kind)) return;
    chartRanges[kind]=range;
    if(kind==='stock') renderStock(); else renderNetWorth();
  });

  const sources = window.WealthTimeseriesSources.create({
    api: (...args) => api(...args),
    getSession: () => globalThis.WealthAuthSession,
    currentOwnerValue, activePnlTradeType, activeBroker,
    getReadEpoch: () => typeof startupReadEpoch === 'undefined' ? 0 : startupReadEpoch,
    getStockRecords: () => {
      try { return Array.isArray(assetRecords) ? assetRecords : []; }
      catch (_) { return []; }
    },
    getLedgerData: () => typeof rawLedgerData === 'undefined' ? null : rawLedgerData,
    getLedgerMonthSelection: () => {
      try { return {year: currentLedgerYear, month: currentLedgerMonth}; }
      catch (_) { return null; }
    },
  });

  const finite = value => Number.isFinite(Number(value)) ? Number(value) : 0;

  function currentOwnerValue() {
    try {
      return typeof currentOwner !== 'undefined' && currentOwner ? currentOwner : '모두';
    } catch (_) {
      return '모두';
    }
  }

  const {
    ensureInjectedControls, adoptExistingControls, syncPeriodControls,
    supportsDetail, bucketContains, bucketHeading, getDetailMode, getDetail, getSelectedKey,
    updateDetail, selectBucket, clearDetail, resetDetail, preferCurrent,
  } = window.WealthTimeseriesPresentation.create({
    core, MODE_ORDER, MODE_LABEL, modes,
    getOwner: currentOwnerValue,
    markSelection(kind) {
      markSelection(kind);
      if (kind === 'pnl') window.syncPnlYearSelect?.();
    },
    drilldown: {
      pnl: {
        filters: () => [activeBroker('pnlBrokerFilter'), activePnlTradeType()],
        renderDefaultDetail() {
          if (typeof renderPnlMonthlyDetail === 'function') renderPnlMonthlyDetail(selectedPnlMonth);
        },
        renderSelected(value) {
          if (typeof renderPnlMonthlyDetail === 'function') renderPnlMonthlyDetail(null, value);
        },
      },
      dividend: {
        filters: () => [activeBroker('dividendBrokerFilter'), dividendMode()],
        renderDefaultDetail() {
          if (typeof renderActualDividendDetail === 'function') renderActualDividendDetail(selectedDividendMonth);
        },
        renderSelected(value) {
          if (typeof renderActualDividendDetail === 'function') renderActualDividendDetail(null, value);
        },
      },
    },
  });

  const {
    renderStateChart, renderFlowChart, installAmountTooltip, hideAmountTooltip, markSelection, refreshVisiblePanZoom,
  } = chartRenderer.create({
    MODES, finite, supportsDetail, bucketHeading,
    getSelectedKey,
    bindShell: (shell, aggregated) => window.WealthTimeseriesAggregationOwner?.bindShell(shell, aggregated),
    countRender: () => globalThis.WealthStartup?.count('render'),
  });

  const flow = window.WealthTimeseriesFlowCoordinator.create({
    sources, currentOwnerValue, modeLabels: MODE_LABEL, updateDetail, renderFlowChart,
  });

  function injectStyles() {
    window.WealthOperationFeedback.installStyleOnce(document, STYLE_ID, `
      /* Slot targets are hit areas only: stretched SVG strokes can obscure DAY bars. */
      .wealth-unified-bucket-target { fill:none; stroke:none; pointer-events:all; outline:none; cursor:pointer; }
      .wealth-unified-bucket-target.wealth-unified-day-target { pointer-events:none; }
      .wealth-unified-flow-bar.is-selected,
      .wealth-unified-flow-bar.is-bucket-focused { stroke:currentColor; stroke-width:2; stroke-dasharray:4 2; vector-effect:non-scaling-stroke; }

      .wealth-unified-periods {
        display: inline-flex;
        align-items: center;
        gap: 3px;
        padding: 3px;
        border: 1px solid #26385f;
        border-radius: 10px;
        background: #0f1830;
        flex-wrap: wrap;
      }
      .wealth-unified-periods .heatmap-tab { min-width: 42px; }
      .wealth-chart-style-controls {
        display:flex; align-items:center; justify-content:flex-end; gap:4px;
        margin:8px 0; flex-wrap:wrap;
      }
      .wealth-chart-style-frame { min-width:0; }
      .wealth-unified-periods[data-kind="dividend"][hidden] { display: none !important; }
      .wealth-unified-chart-shell {
        display: grid;
        grid-template-columns: 74px minmax(0, 1fr);
        gap: 8px;
        width: 100%;
        max-width: 100%;
        min-width: 0;
        overflow: hidden;
      }
      .wealth-unified-axis {
        position: relative;
        width: 74px;
        min-width: 74px;
        height: 292px;
        color: #8291b4;
        font-size:calc(10px * var(--wealth-font-scale,1));
        font-variant-numeric: tabular-nums;
        user-select: none;
        pointer-events: none;
      }
      .wealth-unified-axis-section {
        position: absolute;
        left: 0;
        right: 0;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        align-items: flex-end;
        padding-right: 7px;
        box-sizing: border-box;
      }
      .wealth-unified-axis-section::after {
        content: '';
        position: absolute;
        right: 0;
        top: 0;
        bottom: 0;
        border-right: 1px solid rgba(130,145,180,.28);
      }
      .wealth-unified-axis-label {
        position: relative;
        white-space: nowrap;
        transform: translateY(-50%);
      }
      .wealth-unified-axis-label:last-child { transform: translateY(50%); }
      .wealth-unified-axis-label::after {
        content: '';
        position: absolute;
        right: -8px;
        top: 50%;
        width: 5px;
        border-top: 1px solid rgba(130,145,180,.38);
      }
      .wealth-unified-axis-caption {
        position: absolute;
        right: 8px;
        color: #7182a6;
        font-size:calc(9px * var(--wealth-font-scale,1));
        font-weight: 700;
      }
      .wealth-unified-viewport {
        position: relative;
        width: 100%;
        max-width: 100%;
        min-width: 0;
        overflow-x: auto;
        overflow-y: hidden;
        scrollbar-width: thin;
        scrollbar-color: #42547d #111a33;
        scrollbar-gutter: stable;
        overscroll-behavior-x: contain;
        cursor: grab;
        touch-action: pan-x pan-y;
        -webkit-overflow-scrolling: touch;
      }
      .wealth-unified-viewport.is-dragging {
        cursor: grabbing;
        user-select: none;
      }
      .wealth-unified-viewport::-webkit-scrollbar { height: 9px; }
      .wealth-unified-viewport::-webkit-scrollbar-track {
        background: #111a33;
        border-radius: 999px;
      }
      .wealth-unified-viewport::-webkit-scrollbar-thumb {
        background: #42547d;
        border: 2px solid #111a33;
        border-radius: 999px;
      }
      .wealth-unified-content {
        min-width: 100%;
        height: 292px;
        transform-origin: left center;
      }
      .wealth-unified-chart {
        display: block;
        width: 100%;
        height: 292px;
        overflow: visible;
      }
      .wealth-unified-flow-bar.is-clickable { cursor: pointer; }
      .wealth-unified-flow-bar.is-clickable:hover { opacity: .78; }
      .wealth-unified-empty {
        padding: 42px 12px;
        text-align: center;
        color: #8291b4;
        font-size:calc(12px * var(--wealth-font-scale,1));
      }
      #assetChart, #pnlBarChartWrap, #dividendBarChartWrap, #ledgerTrendContainer, #wealthHistoryPlot {
        min-width: 0;
        max-width: 100%;
      }
      @media (max-width: 720px) {
        .wealth-unified-chart-shell { grid-template-columns: 62px minmax(0, 1fr); gap: 5px; }
        .wealth-unified-axis { width: 62px; min-width: 62px; font-size:calc(9px * var(--wealth-font-scale,1)); }
        .wealth-unified-viewport::-webkit-scrollbar { height: 6px; }
      }
    `);
  }

  let previousStockChart = null;
  let previousForecastChart = null;
  const chartStyles = Object.freeze({stock:'line', networth:'bar'});
  const temporaryChartStyles = new Map();
  window.addEventListener('wealth:auth-session', () => temporaryChartStyles.clear());
  function chartStyleKey(kind) {
    const profile = window.currentUserProfile;
    const id = profile?.id || profile?.username;
    return id ? `wealth.chart-style.v1:${encodeURIComponent(String(id))}:${kind}` : null;
  }
  function chartStyle(kind) {
    const key = chartStyleKey(kind);
    const temporary = temporaryChartStyles.get(key || kind);
    if (temporary) return temporary;
    try {
      const saved = key && localStorage.getItem(key);
      return ['line','bar'].includes(saved) ? saved : chartStyles[kind];
    } catch (_) { return chartStyles[kind]; }
  }
  function ensureChartStyleControls(kind, host, style) {
    if (!host) return;
    let frame = host.parentElement;
    if (!frame?.classList.contains('wealth-chart-style-frame')) {
      frame = document.createElement('div');
      frame.className = 'wealth-chart-style-frame';
      host.before(frame);
      frame.append(host);
    }
    let controls = frame.querySelector(`[data-chart-style-kind="${kind}"]`);
    if (!controls) {
      controls = document.createElement('div');
      controls.className = 'wealth-chart-style-controls';
      controls.dataset.chartStyleKind = kind;
      controls.setAttribute('role','group');
      controls.setAttribute('aria-label','그래프 모양');
      for (const [value,label] of [['bar','막대'],['line','선']]) {
        const button = document.createElement('button');
        button.type = 'button'; button.className = 'heatmap-tab';
        button.dataset.chartStyle = value; button.textContent = label;
        button.addEventListener('click', () => {
          const key = chartStyleKey(kind);
          temporaryChartStyles.set(key || kind,value);
          if (key) { try { localStorage.setItem(key,value); } catch (_) {} }
          if (kind === 'stock') renderStock(); else renderNetWorthChart();
        });
        controls.append(button);
      }
      frame.prepend(controls);
    }
    controls.querySelectorAll('button').forEach(button => {
      const active = button.dataset.chartStyle === style;
      button.setAttribute('aria-pressed',String(active));
      button.classList.toggle('active',active);
    });
  }
  function stockSectorBars(aggregated) {
    const labels = new Set();
    const valuesByBucket = aggregated.buckets.map(bucket => {
      const raw = bucket.last?.sector_values_krw;
      const valid = raw && typeof raw === 'object' && Object.keys(raw).length
        && Object.values(raw).every(value => Number.isFinite(Number(value)) && Number(value) >= 0)
        && Math.abs(Object.values(raw).reduce((sum,value)=>sum+Number(value),0)-bucket.close) <= Math.max(0.02,Object.keys(raw).length * 0.005 + 0.01);
      const values = valid ? raw : {'분류 기록 없음':bucket.close};
      Object.keys(values).forEach(key => labels.add(key));
      return values;
    });
    const series = [...labels].map((label,index) => {
      const fallback = window.WealthDonutChart.palette[index % window.WealthDonutChart.palette.length];
      const colors = window.WealthColorPreferences;
      const key = colors.keyFor('stock_category_colors',label);
      const color = colors.register('stock_category_colors',label,fallback);
      return {key,label,color,negativeColor:color};
    });
    const buckets = aggregated.buckets.map((bucket,index) => ({...bucket,
      values:Object.fromEntries(series.map(item => [item.key,Number(valuesByBucket[index][item.label]) || 0]))}));
    return {series, aggregated:{...aggregated,buckets}};
  }
  function renderStock() {
    if (globalThis.WealthAuthSession && !globalThis.WealthAuthSession.capture()) return;
    if (document.getElementById('recordsPanel')?.classList.contains('is-tax-view')) return;
    const host = document.getElementById('assetChart');
    const controls = document.getElementById('recordPeriodTabs');
    if (!host || !controls) return;
    adoptExistingControls('stock', controls);
    const style = chartStyle('stock');
    ensureChartStyleControls('stock',host,style);
    const live = sources.stockSource();
    const cached = live.length ? null : globalThis.WealthHomePreview?.read('stock-chart', currentOwnerValue());
    const source = (Array.isArray(cached) ? cached : live).filter(row => inChartRange(row,'stock') && row.total_value_krw != null && Number.isFinite(Number(row.total_value_krw)));
    const aggregated = aggregateState(source, modes.stock, {
      valueField: 'total_value_krw',
      changeField: 'day_profit_krw',
    });
    // Replacing an identical SVG resets its mobile scroll and zoom position.
    const key = JSON.stringify([currentOwnerValue(), modes.stock, style, chartRanges.stock, aggregated]);
    if (previousStockChart?.key === key && previousStockChart.node === host.firstElementChild) return;
    if (style === 'bar' && aggregated.buckets.length) {
      const bars = stockSectorBars(aggregated);
      renderFlowChart(host,bars.aggregated,bars.series,{kind:'stock',stacked:true,showLatest:true,
        ariaLabel:'주식자산 섹터별 누적 막대그래프'});
    } else {
      renderStateChart(host, window.WealthTimeseriesPeriodCore.expandStateTimeline(aggregated), {
        kind: 'stock', ariaLabel: '주식기록 자산 및 기간별 가격변동 손익',
        changeLabel: `${MODE_LABEL[aggregated.mode]} 가격변동`,
      });
    }
    previousStockChart = {key, node:host.firstElementChild};
  }

  function ensureNetWorthSource() {
    const controls = document.querySelector('.wealth-history .wealth-periods');
    if (!controls || !sources.netWorthSource().length) return false;
    adoptExistingControls('networth', controls);
    return true;
  }

  function showNetWorthRecords(records, owner) {
    if (owner !== currentOwnerValue() || !sources.setNetWorthRecords(records)) return false;
    const controls = document.querySelector('.wealth-history .wealth-periods');
    if (controls) adoptExistingControls('networth', controls);
    renderNetWorthChart();
    return true;
  }
  function renderNetWorth() {
    if (globalThis.WealthAuthSession && !globalThis.WealthAuthSession.capture()) return;
    if (!ensureNetWorthSource()) return;
    renderNetWorthChart();
  }

  let previousNetWorthChart = null;
  function renderNetWorthChart() {
    const host = document.getElementById('wealthHistoryPlot');
    const source = sources.netWorthSource();
    const style = chartStyle('networth');
    ensureChartStyleControls('networth',host,style);
    const key = JSON.stringify([currentOwnerValue(), modes.networth, style, chartRanges.networth, host?.clientWidth, source]);
    if (previousNetWorthChart?.key === key && previousNetWorthChart.node === host?.firstElementChild) return;
    const aggregated = aggregateState(source.filter(row => inChartRange(row,'networth') && row.net_worth != null && Number.isFinite(Number(row.net_worth))), modes.networth, {
      valueField: 'net_worth',
    });
    if (style === 'line') {
      renderStateChart(host,window.WealthTimeseriesPeriodCore.expandStateTimeline(aggregated),{
        kind:'networth',ariaLabel:'순자산 추이 선 그래프',changeLabel:'기록 대비 변화',
      });
      previousNetWorthChart = {key,node:host?.firstElementChild};
      return;
    }
    const series = [
      {key:'real_estate',label:'부동산',color:'#14b8a6'},
      {key:'tenant_deposit',label:'임차보증금',color:'#38bdf8'},
      {key:'domestic_stock',label:'국내주식',color:'#f87171'},
      {key:'overseas_stock',label:'해외주식',color:'#a78bfa'},
      {key:'cash',label:'현금·예수금',color:'#60a5fa'},
      {key:'savings',label:'예·적금',color:'#fbbf24'},
      {key:'insurance',label:'보험',color:'#4ade80'},
      {key:'unknown',label:'미지정',color:'#94a3b8'},
      {key:'debt',label:'부채',color:'#c084fc'},
    ];
    series.forEach(item => {
      const color = window.WealthColorPreferences?.register('asset_category_colors', item.label, item.color) || item.color;
      item.color = color;
      item.negativeColor = color;
      item.label = window.WealthFormat.assetCategoryLabel(item.label);
    });
    const componentKeys = new Set(series.filter(item=>item.key!=='debt').map(item => item.key));
    const buckets = aggregated.buckets.map(bucket => {
      const row = bucket.last;
      const components = row.components || {};
      const total = Object.values(components).reduce((sum,v)=>sum+Number(v),0);
      const known = Object.keys(components).length && Object.keys(components).every(key => componentKeys.has(key)) && Number.isFinite(total) &&
        Number.isFinite(Number(row.assets)) && Math.abs(total-Number(row.assets))<.02;
      const debt = Number(row.debt) || 0;
      return {...bucket, values: known ? {...components, debt:-debt} :
        {unknown:Number(row.net_worth)+debt, debt:-debt}};
    });
    renderFlowChart(host, {...aggregated,buckets}, series, {
      kind:'networth', stacked:true, showLatest:true, ariaLabel:'자산 구성과 부채의 기간별 누적 막대그래프',
    });
    previousNetWorthChart = {key, node: host?.firstElementChild};
  }

  function activePnlTradeType() {
    return document.querySelector('#pnlTradeTypeTabs .heatmap-tab.active')?.dataset.tradeType || 'all';
  }

  function activeBroker(selectId) {
    return document.getElementById(selectId)?.value || 'all';
  }

  // Cached buckets contain only totals and chart labels, never editable transaction rows.
  function flowPreviewKey(kind) {
    const selection = kind === 'pnl' ? [activePnlTradeType(), activeBroker('pnlBrokerFilter')]
      : kind === 'dividend' ? [activeBroker('dividendBrokerFilter'), dividendMode()]
      : [typeof currentLedgerYear === 'undefined' ? null : currentLedgerYear,
         typeof currentLedgerMonth === 'undefined' ? null : currentLedgerMonth, ledgerHistoryRequested];
    return 'chart:' + JSON.stringify([kind, modes[kind], selection]);
  }
  function rememberFlow(kind, aggregated) {
    const buckets = aggregated.buckets.map(({key,label,year,yearMarker,values}) =>
      ({key,label,year,yearMarker,values,items:[]}));
    window.WealthHomePreview?.write(flowPreviewKey(kind), currentOwnerValue(), {mode:aggregated.mode,buckets});
  }
  function showFlowPreview(kind, host, series, ariaLabel) {
    if (!host) return false;
    const owner = currentOwnerValue();
    if (host.dataset.displayOwner && host.dataset.displayOwner !== owner) {
      host.replaceChildren();
      delete host.dataset.previewScope;
      delete host.dataset.liveScope;
      delete host.dataset.unifiedState;
    }
    if (!window.WealthHomePreview) return false;
    const key = flowPreviewKey(kind);
    if ((host.dataset.previewScope && host.dataset.previewScope !== key)
        || (host.dataset.liveScope && host.dataset.liveScope !== key)) {
      host.replaceChildren();
      delete host.dataset.previewScope;
      delete host.dataset.liveScope;
      delete host.dataset.unifiedState;
    }
    const cached = window.WealthHomePreview?.read(key, currentOwnerValue());
    if (!host || !Array.isArray(cached?.buckets)) return false;
    const chartPresent = !!host.querySelector('.wealth-unified-chart-shell, .wealth-unified-empty');
    if (host.dataset.previewScope === key && chartPresent) return true;
    if (host.dataset.liveScope === key && chartPresent) return true;
    flow.draw(kind, host, cached, series, {ariaLabel, stacked:kind === 'dividend'});
    host.dataset.displayOwner = owner;
    host.dataset.previewScope = key;
    host.dataset.unifiedState = 'preview';
    host.setAttribute('aria-label', '이전 자료 · 최신 정보 확인 중');
    return true;
  }
  function restoreVisibleIncomeCharts() {
    if (!window.WealthAuthSession?.capture()) return;
    for (const kind of ['pnl', 'dividend']) {
      if (kind === 'dividend' && dividendMode() !== 'actual') continue;
      const frame = flow.findFrame(kind);
      if (!frame?.host.getClientRects().length) continue;
      ensureInjectedControls(kind, frame.anchor);
      if (showFlowPreview(kind, frame.host, kind === 'pnl' ? pnlSeries : dividendSeries(), '기간별 기록')) {
        flow.setTitle(kind, modes[kind], frame.anchor);
      } else if (!frame.host.firstElementChild) {
        // Reserve the chart area in the normal panel until the first response.
        frame.host.innerHTML = '<div class="wealth-unified-empty" role="status">자료를 불러오는 중입니다.</div>';
      }
    }
  }

  function finishFlow(kind, host, aggregated) {
    if (!window.WealthHomePreview) return;
    rememberFlow(kind, aggregated);
    delete host.dataset.previewScope;
    host.dataset.displayOwner = currentOwnerValue();
    host.dataset.liveScope = flowPreviewKey(kind);
    host.removeAttribute('aria-label');
  }
  const pnlSeries = [{key:'pnl_value', label:'실현손익', color:'#f05268', negativeColor:'#438ee6'}];
  const dividendSeries = () => [
    {key:'dividend_value', label:'배당', color:incomeColor('dividend')},
    {key:'interest_value', label:'이자', color:incomeColor('interest')},
  ];
  const ledgerSeries = [
    {key:'income_value', label:'수입', color:'#42dc88'},
    {key:'expense_value', label:'지출', color:'#ef476f'},
  ];

  async function renderPnl() {
    if (!flow.isVisible('pnl')) return;
    const frame = flow.findFrame('pnl');
    if (!frame || typeof api !== 'function') return;
    const ticket = sources.capture();
    const session = globalThis.WealthAuthSession;
    const requestOwner = session?.capture();
    if (session && !requestOwner) return;
    ensureInjectedControls('pnl', frame.anchor);
    const owner = currentOwnerValue();
    const generation = flow.nextRender('pnl');
    showFlowPreview('pnl', frame.host, pnlSeries, '기간별 실현손익');
    try {
      const source = await sources.pnlSource();
      if (!flow.canRender('pnl', ticket, generation, owner)) return;
      const rows = source.map(record => ({ ...record, pnl_value: finite(record?.pnl_krw) }));
      const aggregated = aggregateFlow(rows, modes.pnl, { fields: ['pnl_value'] });
      flow.draw('pnl', frame.host, aggregated, pnlSeries, {
        ariaLabel: '기간별 실현손익',
        onBucketClick: (bucket, resolvedMode) => {
          if (!window.WealthDateScope?.selectChartBucket?.('pnl',bucket.key,resolvedMode)) selectBucket('pnl',bucket,resolvedMode);
        },
      });
      finishFlow('pnl', frame.host, aggregated);
      flow.setTitle('pnl', aggregated.mode);
    } catch (error) {
      flow.reportError('pnl', ticket, error);
    }
  }

  function dividendMode() {
    return document.querySelector('#dividendModeTabs .heatmap-tab.active')?.dataset.divMode || 'actual';
  }

  const dividendPreparations = new Map();
  let committedDividend = null;

  function dividendScopeKey() {
    const year = typeof selectedDividendYear === 'undefined' ? 'all' : selectedDividendYear;
    const readEpoch = typeof startupReadEpoch === 'undefined' ? 0 : startupReadEpoch;
    // Preparation, commit and the committed-frame fast path share this scope.
    return JSON.stringify([currentOwnerValue(), year, dividendMode(), modes.dividend, activeBroker('dividendBrokerFilter'), readEpoch]);
  }

  // Explicit navigation may prepare data while hidden; background rendering may not.
  function prepareDividend({refresh = false} = {}) {
    const session = globalThis.WealthAuthSession;
    const requestOwner = session?.capture();
    if (session && !requestOwner) return Promise.resolve(null);
    const ticket = sources.capture();
    const scope = dividendScopeKey();
    if (dividendPreparations.has(scope)) return dividendPreparations.get(scope);
    if (refresh) sources.invalidateDividend();
    const owner = currentOwnerValue();
    const readEpoch = typeof startupReadEpoch === 'undefined' ? 0 : startupReadEpoch;
    const promise = (async () => {
      try {
        const source = await sources.dividendSource();
        if (!sources.isCurrent(ticket)) return null;
        const rows = [
          ...source.dividend.map(record => ({ ...record, income_kind: 'dividend', dividend_value: finite(record?.amount_krw), interest_value: 0 })),
          ...source.interest.map(record => ({ ...record, income_kind: 'interest', dividend_value: 0, interest_value: finite(record?.amount_krw) })),
        ];
        return {scope, owner, readEpoch, requestOwner, ticket, response:source.response,
          aggregated: aggregateFlow(rows, modes.dividend, {fields:['dividend_value','interest_value']})};
      } catch (error) {
        if (!flow.reportError('dividend', ticket, error)) return null;
        return {scope, owner, readEpoch, requestOwner, ticket, error:true};
      }
    })().finally(() => { if (dividendPreparations.get(scope) === promise) dividendPreparations.delete(scope); });
    dividendPreparations.set(scope, promise);
    return promise;
  }

  function syncDividendPeriodControls(controls = document.querySelector('.wealth-unified-periods[data-kind="dividend"]')) {
    if (controls) controls.hidden = dividendMode() !== 'actual';
    return controls;
  }

  function commitDividend(prepared) {
    const session = globalThis.WealthAuthSession;
    if (!prepared || !sources.isCurrent(prepared.ticket) || (session && !session.isCurrent(prepared.requestOwner))) return false;
    const frame = flow.findFrame('dividend');
    if (!frame || prepared.scope !== dividendScopeKey() || dividendMode() !== 'actual'
        || prepared.readEpoch !== (typeof startupReadEpoch === 'undefined' ? 0 : startupReadEpoch)
        || !flow.isVisible('dividend')) return false;
    const {host, anchor} = frame;
    if (committedDividend?.prepared === prepared && committedDividend.node === host.firstElementChild) return true;
    const controls = ensureInjectedControls('dividend', anchor);
    syncDividendPeriodControls(controls);
    if (prepared.error) {
      if (showFlowPreview('dividend', host, dividendSeries(), '기간별 실제 배당 및 이자')) return true;
      resetDetail('dividend');
      host.innerHTML = '<div class="wealth-unified-empty" role="alert">배당 차트를 불러오지 못했습니다. 배당 탭을 다시 선택해 주세요.</div>';
    } else {
      flow.draw('dividend', host, prepared.aggregated, dividendSeries(), {stacked:true, ariaLabel:'기간별 실제 배당 및 이자',
        onBucketClick:(bucket, mode) => {
          if (!window.WealthDateScope?.selectChartBucket?.('dividend',bucket.key,mode)) selectBucket('dividend',bucket,mode);
        }});
    }
    if (!prepared.error) finishFlow('dividend', host, prepared.aggregated);
    const owned = host.querySelector('.wealth-unified-chart-shell, .wealth-unified-empty');
    if (!owned) return false;
    host.dataset.unifiedState = prepared.error ? 'error' : prepared.aggregated.buckets.length ? 'ready' : 'empty';
    committedDividend = {prepared, node:host.firstElementChild};
    flow.setTitle('dividend', modes.dividend);
    return true;
  }

  async function renderDividend() {
    syncDividendPeriodControls();
    if (!flow.isVisible('dividend')) return false;
    const host = document.getElementById('dividendBarChartWrap');
    if (!host || dividendMode() !== 'actual') return false;
    if (committedDividend && sources.isCurrent(committedDividend.prepared.ticket)
        && committedDividend.prepared.scope === dividendScopeKey()
        && committedDividend.prepared.readEpoch === (typeof startupReadEpoch === 'undefined' ? 0 : startupReadEpoch)
        && (committedDividend.prepared.error || sources.hasDividendSource())
        && committedDividend.node === host.firstElementChild) return true;
    const generation = flow.nextRender('dividend');
    showFlowPreview('dividend', host, dividendSeries(), '기간별 실제 배당 및 이자');
    const prepared = await prepareDividend();
    if (!flow.isLatest('dividend', generation)) return false;
    return commitDividend(prepared);
  }

  let ledgerExtension = null;
  let ledgerHistoryRequested = false;
  async function extendLedgerHistory() {
    if (ledgerExtension) return false;
    const ticket = sources.capture();
    const owner = currentOwnerValue();
    const extension = {};
    ledgerExtension = extension;
    try {
      const extended = await sources.extendLedgerHistory(modes.ledger === MODES.DAY || modes.ledger === MODES.WEEK);
      if (!extended || !sources.isCurrent(ticket) || owner !== currentOwnerValue()) return false;
      await renderLedger();
      return true;
    } catch (error) {
      if (sources.isCurrent(ticket)) console.error('가계부 공통 차트 과거 데이터 확장 오류:', error);
      return false;
    } finally {
      if (ledgerExtension === extension) ledgerExtension = null;
    }
  }

  async function renderLedger(data) {
    const ticket = sources.capture();
    const session = globalThis.WealthAuthSession;
    const requestOwner = session?.capture();
    if (session && !requestOwner) return;
    if (!sources.acceptLedgerData(data)) return;
    const generation = flow.nextRender('ledger');
    const owner = currentOwnerValue();
    const frame = flow.findFrame('ledger');
    if (!frame || typeof api !== 'function') return;
    const {host, anchor: panel} = frame;
    let controlAnchor = panel.querySelector('.wealth-unified-ledger-controls');
    if (!controlAnchor) {
      controlAnchor = document.createElement('div');
      controlAnchor.className = 'wealth-unified-ledger-controls';
      const heading = panel.querySelector('h3');
      if (heading?.parentElement) heading.parentElement.appendChild(controlAnchor);
      else panel.prepend(controlAnchor);
    }
    ensureInjectedControls('ledger', controlAnchor);
    showFlowPreview('ledger', host, ledgerSeries, '기간별 가계부 수입 지출');
    try {
      let rows;
      if (modes.ledger === MODES.DAY || modes.ledger === MODES.WEEK) {
        if (ledgerHistoryRequested && !await sources.ensureLedgerTransactionMonths(6)) return;
        const transactions = ledgerHistoryRequested ? sources.ledgerTransactionRows() : (data?.transactions || []);
        rows = transactions
          .filter(record => record?.type === 'income' || record?.type === 'expense')
          .map(record => ({
            date: String(record.date || ''),
            income_value: record.type === 'income' ? finite(record.amount) : 0,
            expense_value: record.type === 'expense' ? finite(record.amount) : 0,
          }));
      } else {
        rows = sources.ledgerMonthlyRows().map(row => ({
          date: `${Number(row.year)}-${String(Number(row.month)).padStart(2, '0')}-01`,
          income_value: finite(row.income), expense_value: finite(row.expense),
        }));
      }
      if (!flow.canRender('ledger', ticket, generation, owner)) return;
      const aggregated = aggregateFlow(rows, modes.ledger, { fields: ['income_value', 'expense_value'] });
      flow.draw('ledger', host, aggregated, ledgerSeries, {
        ariaLabel: '기간별 가계부 수입 지출',
        onNeedOlder: extendLedgerHistory,
      });
      finishFlow('ledger', host, aggregated);
      flow.setTitle('ledger', aggregated.mode, panel);
    } catch (error) {
      flow.reportError('ledger', ticket, error);
    }
  }

  function onFamilyChange() {
    clearDetail('pnl', {render:false}); clearDetail('dividend', {render:false});
    hideAmountTooltip();
    sources.invalidateOwner();
    ledgerExtension = null;
    dividendPreparations.clear();
    committedDividend = null;
    const host = document.getElementById('dividendBarChartWrap');
    if (host && globalThis.WealthStartup?.visible('dividendBarChartWrap') !== false && dividendMode() === 'actual') {
      host.replaceChildren();
      delete host.dataset.previewScope;
      delete host.dataset.liveScope;
      delete host.dataset.displayOwner;
      restoreVisibleIncomeCharts();
    }
    flow.nextRender('ledger');
  }

  function resetSession() {
    sources.resetSession();
    ledgerExtension = null;
    dividendPreparations.clear();
    committedDividend = null;
    resetDetail('pnl');
    window.syncPnlYearSelect?.(null);
    resetDetail('dividend');
    flow.nextRender('pnl');
    flow.nextRender('dividend');
    flow.nextRender('ledger');
    hideAmountTooltip();

    for (const id of ['assetChart', 'wealthHistoryPlot', 'pnlBarChartWrap', 'dividendBarChartWrap', 'ledgerTrendContainer']) {
      const host = document.getElementById(id);
      if (host?.querySelector('.wealth-unified-chart-shell, .wealth-unified-empty')) host.replaceChildren();
    }
  }

  const interaction = window.WealthTimeseriesInteraction.create({
    periodModes: MODE_ORDER,
    render: {stock: renderStock, networth: renderNetWorth, pnl: renderPnl, dividend: renderDividend, ledger: renderLedger},
    isActualDividend: () => dividendMode() === 'actual',
    onPeriod(kind, mode, controls) {
      modes[kind] = mode;
      if (kind==='ledger') ledgerHistoryRequested=true;
      if (['pnl','dividend','ledger'].includes(kind) && window.WealthDateScope?.setMode(kind,mode)) {
        syncPeriodControls(controls,mode);
        return;
      }
      if (kind === 'pnl' || kind === 'dividend') { clearDetail(kind); preferCurrent(kind,mode); }
      if (kind === 'ledger') { ledgerHistoryRequested = true; window.WealthLedgerFeature?.renderSelectedPeriod?.(mode); }
      syncPeriodControls(controls, mode);
    },
    onBrokerChange: kind => clearDetail(kind, {render:false}),
    onPnlTradeType() {
      clearDetail('pnl', {render:false});
      sources.invalidatePnl();
    },
    onDividendMode() {
      syncDividendPeriodControls();
      clearDetail('dividend', {render:false});
    },
    onFamilyChange,
    onActivate() {
      // Re-entry checks the server again; hidden charts never fetch here.
      flow.nextRender('pnl');
      flow.nextRender('dividend');
      if (globalThis.WealthStartup?.visible('pnlBarChartWrap')) sources.invalidatePnl();
    },
    onSessionEnd: resetSession,
  });

  window.addEventListener('wealth:date-scope',event=>{
    const {kind,scope}=event.detail;
    if (!['pnl','dividend','ledger'].includes(kind) || !['1D','1W','1M','1Y','ALL','RANGE'].includes(scope.mode)) return;
    const chartMode=scope.mode==='RANGE'?'1D':scope.mode;
    modes[kind]=chartMode;
    const controls=document.querySelector(`.wealth-unified-periods[data-kind="${kind}"]`);
    if (controls) syncPeriodControls(controls,chartMode);
    if (kind==='pnl') void renderPnl();
    if (kind==='dividend' && dividendMode()==='actual') void renderDividend();
  });

  function install() {
    injectStyles();
    interaction.install();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install, { once: true });
  else install();

  window.addEventListener('wealth:colors', () => {
    previousNetWorthChart = null;
    previousStockChart = null;
    if (document.getElementById('assetChart')?.firstElementChild) renderStock();
    renderNetWorthChart();
    if (dividendMode() === 'actual') {
      committedDividend = null;
      void renderDividend();
    }
  });

  function setNavigationMode(kind, mode) {
    if (!['pnl','dividend'].includes(kind) || !MODE_ORDER.includes(mode)) return;
    modes[kind] = mode;
    clearDetail(kind,{render:false});
    const controls = document.querySelector(`.wealth-unified-periods[data-kind="${kind}"]`);
    if (controls) syncPeriodControls(controls,mode);
    void (kind === 'pnl' ? renderPnl() : renderDividend());
  }

  for (const event of ['wealth:assets-ready', 'wealth:workspace-visible', 'wealth:income-view', 'wealth:view', 'wealth:owner-selected']) {
    window.addEventListener(event, restoreVisibleIncomeCharts);
  }

  window.WealthUnifiedTimeseries = {
    modes, setNavigationMode,
    installAmountTooltip,
    getDetail, getDetailMode, clearDetail, bucketContains, bucketHeading,
    renderStock,
    renderNetWorth, showNetWorthRecords,
    renderPnl,
    renderForecast(host, schedule, selectedMonth, onSelect) {
      if (!host) return;
      const key = JSON.stringify([currentOwnerValue(), schedule.map(row => [row.period, row.total_krw]),
        incomeColor('dividend')]);
      if (previousForecastChart?.key === key && previousForecastChart.node === host.firstElementChild) {
        host.querySelectorAll('[data-bucket-key]').forEach(node => {
          const selected = Number(node.dataset.bucketKey.slice(5, 7)) === selectedMonth;
          node.classList.toggle('is-selected', selected);
          if (node.hasAttribute('aria-pressed')) node.setAttribute('aria-pressed', String(selected));
        });
        return;
      }
      const aggregated = aggregateFlow(schedule.map(row => ({
        date: row.period + '-01', forecast_value: row.total_krw,
      })), MODES.MONTH, {fields:['forecast_value']});
      renderFlowChart(host, aggregated, [
        {key:'forecast_value', label:'예상 배당', color:incomeColor('dividend')},
      ], {kind:'dividend-forecast', compactYearMarkers:true, ariaLabel:'향후 12개월 예상 배당금',
        onBucketClick: bucket => onSelect(Number(bucket.key.slice(5, 7)))});
      host?.querySelectorAll('[data-bucket-key]').forEach(node => {
        const selected = Number(node.dataset.bucketKey.slice(5, 7)) === selectedMonth;
        node.classList.toggle('is-selected', selected);
        if (node.hasAttribute('aria-pressed')) node.setAttribute('aria-pressed', String(selected));
      });
      previousForecastChart = {key, node:host.firstElementChild};
    },
    renderDividend, prepareDividend, commitDividend, dividendScopeKey,
    refreshVisiblePanZoom,
    renderLedger,
    extendLedgerHistory,
  };
  restoreVisibleIncomeCharts();
  window.dispatchEvent(new Event('wealth:unified-ready'));
})();
