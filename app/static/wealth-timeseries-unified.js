/* Unified period/bucketing controls for Wealth financial time-series charts. */
(() => {
  'use strict';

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
    pnl: MODES.MONTH,
    dividend: MODES.MONTH,
    ledger: MODES.MONTH,
  };

  const cache = {
    networth: [],
    pnl: { key: '', raw: [] },
    dividend: { key: '', dividend: [], interest: [] },
    ledgerTransactions: new Map(),
    ledgerMonthly: new Map(),
    ledgerOwner: '',
  };

  const renderQueued = new Set();
  let pnlRenderGeneration = 0;
  let dividendRenderGeneration = 0;
  let internalNetWorthClick = false;
  let netWorthCapturePending = false;
  let ledgerLoadingOlder = false;

  const finite = value => Number.isFinite(Number(value)) ? Number(value) : 0;

  function currentOwnerValue() {
    try {
      return typeof currentOwner !== 'undefined' && currentOwner ? currentOwner : '모두';
    } catch (_) {
      return '모두';
    }
  }

  const details = {pnl: null, dividend: null};
  const supportsDetail = mode => [MODES.DAY, MODES.WEEK, MODES.MONTH, MODES.YEAR].includes(mode);
  function bucketContains(date, key, mode) {
    const text = String(date || '').trim();
    if (!core.parseDate(text) || !supportsDetail(mode)) return false;
    return core.bucketKey(text, mode) === key;
  }
  function bucketHeading(key, mode) {
    const [year, month, day] = String(key).split('-').map(Number);
    if (mode === MODES.YEAR) return `${year}년`;
    if (mode === MODES.WEEK) return `${year}년 ${month}월 ${day}일 주간`;
    return `${year}년 ${month}월${day ? ` ${day}일` : ''}`;
  }
  function detailContext(kind) {
    return kind === 'pnl' ? `${currentOwnerValue()}|${activeBroker('pnlBrokerFilter')}|${activePnlTradeType()}`
      : `${currentOwnerValue()}|${activeBroker('dividendBrokerFilter')}|${dividendMode()}`;
  }
  function getDetailMode(kind) {
    const state = details[kind];
    return state?.context === detailContext(kind) ? state.aggregated.mode : null;
  }
  function getDetail(kind) {
    const state = details[kind];
    if (!state || state.context !== detailContext(kind) || !state.key || !supportsDetail(state.aggregated.mode)) return null;
    const bucket = state.aggregated.buckets.find(item => item.key === state.key);
    if (!bucket) return null;
    return {key: bucket.key, mode: state.aggregated.mode,
      items: bucket.items.filter(item => bucketContains(item.date, bucket.key, state.aggregated.mode))};
  }
  function renderLegacyDetail(kind) {
    if (kind === 'pnl' && typeof renderPnlMonthlyDetail === 'function') renderPnlMonthlyDetail(selectedPnlMonth);
    if (kind === 'dividend' && typeof renderActualDividendDetail === 'function') renderActualDividendDetail(selectedDividendMonth);
  }
  function showDetail(kind) {
    const value = getDetail(kind);
    if (!value) return;
    if (kind === 'pnl' && typeof renderPnlMonthlyDetail === 'function') renderPnlMonthlyDetail(null, value);
    if (kind === 'dividend' && typeof renderActualDividendDetail === 'function') renderActualDividendDetail(null, value);
  }
  function updateDetail(kind, aggregated) {
    const previous = details[kind], context = detailContext(kind);
    const key = previous?.context === context && previous.aggregated.mode === aggregated.mode &&
      supportsDetail(aggregated.mode) && aggregated.buckets.some(bucket => bucket.key === previous.key) ? previous.key : null;
    details[kind] = {context, aggregated, key};
    if (key) showDetail(kind);
    else if (previous?.key) renderLegacyDetail(kind);
  }
  function selectBucket(kind, bucket, mode) {
    const state = details[kind];
    if (!state || state.context !== detailContext(kind) || !supportsDetail(mode)) return;
    state.key = bucket.key; showDetail(kind); markSelection(kind);
  }
  function clearDetail(kind, {render = true} = {}) {
    if (details[kind]) details[kind].key = null;
    markSelection(kind);
    if (render) renderLegacyDetail(kind);
  }

  const {
    renderStateChart, renderFlowChart, installAmountTooltip, hideAmountTooltip, markSelection, refreshVisiblePanZoom,
  } = chartRenderer.create({
    MODES, finite, supportsDetail, bucketHeading,
    getSelectedKey: kind => details[kind]?.key,
    bindShell: (shell, aggregated) => window.WealthTimeseriesAggregationOwner?.bindShell(shell, aggregated),
    countRender: () => globalThis.WealthStartup?.count('render'),
  });

  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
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
        font-size: 10px;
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
        font-size: 9px;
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
        font-size: 12px;
      }
      #assetChart, #pnlBarChartWrap, #dividendBarChartWrap, #ledgerTrendContainer, #wealthHistoryPlot {
        min-width: 0;
        max-width: 100%;
      }
      @media (max-width: 720px) {
        .wealth-unified-chart-shell { grid-template-columns: 62px minmax(0, 1fr); gap: 5px; }
        .wealth-unified-axis { width: 62px; min-width: 62px; font-size: 9px; }
        .wealth-unified-viewport::-webkit-scrollbar { height: 6px; }
      }
    `;
    document.head.append(style);
  }

  function ensureInjectedControls(kind, anchor, mode = modes[kind]) {
    if (!anchor) return null;
    let controls = anchor.querySelector(`.wealth-unified-periods[data-kind="${kind}"]`);
    if (!controls) {
      controls = document.createElement('div');
      controls.className = 'wealth-unified-periods heatmap-period-tabs';
      controls.dataset.kind = kind;
      controls.setAttribute('role', 'group');
      controls.setAttribute('aria-label', '차트 집계 간격');
      controls.innerHTML = MODE_ORDER.map(value => `<button type="button" class="heatmap-tab" data-unified-period="${value}">${MODE_LABEL[value]}</button>`).join('');
      anchor.appendChild(controls);
    }
    controls.querySelectorAll('[data-unified-period]').forEach(button => {
      button.classList.toggle('active', button.dataset.unifiedPeriod === mode);
    });
    return controls;
  }

  function adoptExistingControls(kind, controls, mode = modes[kind]) {
    if (!controls) return;
    controls.classList.add('wealth-unified-periods');
    controls.dataset.kind = kind;
    controls.querySelectorAll('[data-period]').forEach(button => {
      button.dataset.unifiedPeriod = button.dataset.period;
      button.classList.toggle('active', button.dataset.period === mode);
    });
  }

  function stockSource() {
    try {
      return Array.isArray(assetRecords) ? assetRecords : [];
    } catch (_) {
      return [];
    }
  }

  function renderStock() {
    if (globalThis.WealthAuthSession && !globalThis.WealthAuthSession.capture()) return;
    if (document.getElementById('recordsPanel')?.classList.contains('is-tax-view')) return;
    const host = document.getElementById('assetChart');
    const controls = document.getElementById('recordPeriodTabs');
    if (!host || !controls) return;
    adoptExistingControls('stock', controls);
    const source = stockSource().filter(row => row.total_value_krw != null && Number.isFinite(Number(row.total_value_krw)));
    const aggregated = aggregateState(source, modes.stock, {
      valueField: 'total_value_krw',
      changeField: 'day_profit_krw',
    });
    renderStateChart(host, aggregated, {
      kind: 'stock',
      ariaLabel: '주식기록 자산 및 기간별 가격변동 손익',
      changeLabel: `${MODE_LABEL[aggregated.mode]} 가격변동`,
    });
  }

  function captureNetWorthFromLegacy() {
    const plot = document.getElementById('wealthHistoryPlot');
    if (!plot) return false;
    const records = [];
    plot.querySelectorAll('.wealth-history-point[data-history-date]').forEach(point => {
      const date = point.dataset.historyDate;
      const title = point.querySelector('title')?.textContent || '';
      const match = title.match(/순자산\s*([+-]?[\d,]+)원/);
      if (!date || !match) return;
      records.push({ date, net_worth: Number(match[1].replace(/,/g, '')) });
    });
    if (!records.length) return false;
    cache.networth = records.sort((a, b) => a.date.localeCompare(b.date));
    return true;
  }

  function ensureNetWorthSource() {
    const panel = document.querySelector('.wealth-history');
    const controls = panel?.querySelector('.wealth-periods');
    const plot = document.getElementById('wealthHistoryPlot');
    if (!panel || !controls || !plot) return false;
    // A legacy redraw means records or owner changed; recapture the full saved
    // source rather than showing an old cached latest amount.
    if (!plot.querySelector('.wealth-unified-chart-shell, .wealth-unified-empty')) cache.networth = [];
    if (cache.networth.length) {
      adoptExistingControls('networth', controls);
      return true;
    }
    if (netWorthCapturePending) return false;
    const allButton = controls.querySelector('[data-period="ALL"]');
    if (!allButton) return false;
    netWorthCapturePending = true;
    const captureOwner = currentOwnerValue();
    const session = globalThis.WealthAuthSession;
    const requestOwner = session?.capture();
    internalNetWorthClick = true;
    allButton.click();
    internalNetWorthClick = false;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (session && !session.isCurrent(requestOwner)) return;
      if (captureOwner !== currentOwnerValue()) { netWorthCapturePending = false; return; }
      const captured = captureNetWorthFromLegacy();
      adoptExistingControls('networth', controls);
      netWorthCapturePending = false;
      // The legacy SVG still exists here. Re-entering source discovery would
      // mistake it for another redraw and discard the freshly captured cache.
      if (captured) renderNetWorthChart();
      else plot.innerHTML = '<div class="wealth-unified-empty">기록 없음</div>';
    }));
    return false;
  }

  function renderNetWorth() {
    if (globalThis.WealthAuthSession && !globalThis.WealthAuthSession.capture()) return;
    if (!ensureNetWorthSource()) return;
    renderNetWorthChart();
  }

  function renderNetWorthChart() {
    const host = document.getElementById('wealthHistoryPlot');
    const aggregated = aggregateState(cache.networth.filter(row => row.net_worth != null && Number.isFinite(Number(row.net_worth))), modes.networth, {
      valueField: 'net_worth',
    });
    renderStateChart(host, aggregated, {
      kind: 'networth',
      ariaLabel: '순자산 및 기간별 변화량',
      changeLabel: `${MODE_LABEL[aggregated.mode]} 순자산 변화`,
    });
  }

  function activePnlTradeType() {
    return document.querySelector('#pnlTradeTypeTabs .heatmap-tab.active')?.dataset.tradeType || 'all';
  }

  function activeBroker(selectId) {
    return document.getElementById(selectId)?.value || 'all';
  }

  const pnlPending = new Map();
  const dividendPending = new Map();

  async function pnlSource() {
    const session = globalThis.WealthAuthSession;
    const requestOwner = session?.capture();
    const owner = currentOwnerValue();
    const tradeType = activePnlTradeType();
    const key = `${owner}|${tradeType}`;
    let data = cache.pnl;
    if (data.key !== key) {
      if (!pnlPending.has(key)) {
        const pending = api(`/api/realized-pnl?owner=${encodeURIComponent(owner)}&year=all&trade_type=${encodeURIComponent(tradeType)}`)
          .then(response => ({ key, raw: Array.isArray(response?.records) ? response.records : [] }))
          .finally(() => { if (pnlPending.get(key) === pending) pnlPending.delete(key); });
        pnlPending.set(key, pending);
      }
      data = await pnlPending.get(key);
      if (session && !session.isCurrent(requestOwner)) return [];
      if (owner === currentOwnerValue() && tradeType === activePnlTradeType()) cache.pnl = data;
    }
    const broker = activeBroker('pnlBrokerFilter');
    if (broker === 'all') return data.raw;
    return data.raw.filter(record => {
      const label = String(record?.broker || '').trim();
      return broker === '__unassigned__' ? !label : label === broker;
    });
  }

  async function renderPnl() {
    if (globalThis.WealthStartup?.visible('pnlBarChartWrap') === false) return;
    const host = document.getElementById('pnlBarChartWrap');
    const header = host?.closest('.dividend-chart-section')?.querySelector('.dividend-chart-header');
    if (!host || !header || typeof api !== 'function') return;
    const session = globalThis.WealthAuthSession;
    const requestOwner = session?.capture();
    if (session && !requestOwner) return;
    ensureInjectedControls('pnl', header);
    const owner = currentOwnerValue();
    const generation = ++pnlRenderGeneration;
    try {
      const source = await pnlSource();
      if (session && !session.isCurrent(requestOwner)) return;
      if (generation !== pnlRenderGeneration || owner !== currentOwnerValue() || globalThis.WealthStartup?.visible('pnlBarChartWrap') === false) return;
      const rows = source.map(record => ({ ...record, pnl_value: finite(record?.pnl_krw) }));
      const aggregated = aggregateFlow(rows, modes.pnl, { fields: ['pnl_value'] });
      updateDetail('pnl', aggregated);
      renderFlowChart(host, aggregated, [
        { key: 'pnl_value', label: '실현손익', color: '#f05268', negativeColor: '#438ee6' },
      ], {
        kind: 'pnl',
        ariaLabel: '기간별 실현손익',
        onBucketClick: (bucket, resolvedMode) => selectBucket('pnl', bucket, resolvedMode),
      });
      const title = document.getElementById('pnlChartTitle');
      if (title) title.textContent = `📊 ${MODE_LABEL[aggregated.mode]} 실현손익 추이`;
    } catch (error) {
      if (!session || session.isCurrent(requestOwner)) console.error('실현손익 공통 차트 오류:', error);
    }
  }

  function dividendMode() {
    return document.querySelector('#dividendModeTabs .heatmap-tab.active')?.dataset.divMode || 'actual';
  }

  async function dividendSource() {
    const session = globalThis.WealthAuthSession;
    const requestOwner = session?.capture();
    const owner = currentOwnerValue();
    const key = owner;
    const readEpoch = typeof startupReadEpoch === 'undefined' ? 0 : startupReadEpoch;
    const pendingKey = JSON.stringify([owner, readEpoch]);
    let data = cache.dividend;
    if (data.key !== key || data.readEpoch !== readEpoch) {
      if (!dividendPending.has(pendingKey)) {
        const pending = api(`/api/actual-dividends?owner=${encodeURIComponent(owner)}&year=all`)
          .then(response => ({
            key,
            readEpoch,
            response,
            dividend: Array.isArray(response?.records) ? response.records : [],
            interest: Array.isArray(response?.interest_records) ? response.interest_records : [],
          })).finally(() => {
            if (dividendPending.get(pendingKey) === pending) dividendPending.delete(pendingKey);
          });
        dividendPending.set(pendingKey, pending);
      }
      data = await dividendPending.get(pendingKey);
      if (session && !session.isCurrent(requestOwner)) return;
      if (owner === currentOwnerValue()
          && readEpoch === (typeof startupReadEpoch === 'undefined' ? 0 : startupReadEpoch)) cache.dividend = data;
    }
    const broker = activeBroker('dividendBrokerFilter');
    const filterBroker = rows => broker === 'all' ? rows : rows.filter(record => {
      const label = String(record?.broker || '').trim();
      return broker === '__unassigned__' ? !label : label === broker;
    });
    return {
      response: data.response,
      dividend: filterBroker(data.dividend),
      interest: filterBroker(data.interest),
    };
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
    const scope = dividendScopeKey();
    if (dividendPreparations.has(scope)) return dividendPreparations.get(scope);
    if (refresh) cache.dividend.key = '';
    const owner = currentOwnerValue();
    const readEpoch = typeof startupReadEpoch === 'undefined' ? 0 : startupReadEpoch;
    const promise = (async () => {
      try {
        const source = await dividendSource();
        if (session && !session.isCurrent(requestOwner)) return null;
        const rows = [
          ...source.dividend.map(record => ({ ...record, income_kind: 'dividend', dividend_value: finite(record?.amount_krw), interest_value: 0 })),
          ...source.interest.map(record => ({ ...record, income_kind: 'interest', dividend_value: 0, interest_value: finite(record?.amount_krw) })),
        ];
        return {scope, owner, readEpoch, requestOwner, response:source.response,
          aggregated: aggregateFlow(rows, modes.dividend, {fields:['dividend_value','interest_value']})};
      } catch (error) {
        if (session && !session.isCurrent(requestOwner)) return null;
        console.error('배당·이자 공통 차트 오류:', error);
        return {scope, owner, readEpoch, requestOwner, error:true};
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
    if (session && (!prepared || !session.isCurrent(prepared.requestOwner))) return false;
    const host = document.getElementById('dividendBarChartWrap');
    const header = host?.closest('.dividend-chart-section')?.querySelector('.dividend-chart-header');
    if (!host || !header || !prepared || prepared.scope !== dividendScopeKey() || dividendMode() !== 'actual'
        || prepared.readEpoch !== (typeof startupReadEpoch === 'undefined' ? 0 : startupReadEpoch)
        || globalThis.WealthStartup?.visible('dividendBarChartWrap') === false) return false;
    if (committedDividend?.prepared === prepared && committedDividend.node === host.firstElementChild) return true;
    const controls = ensureInjectedControls('dividend', header);
    syncDividendPeriodControls(controls);
    if (prepared.error) {
      details.dividend = null;
      host.innerHTML = '<div class="wealth-unified-empty" role="alert">배당 차트를 불러오지 못했습니다. 배당 탭을 다시 선택해 주세요.</div>';
    } else {
      updateDetail('dividend', prepared.aggregated);
      renderFlowChart(host, prepared.aggregated, [
        {key:'dividend_value', label:'배당', color:'#fb7185'},
        {key:'interest_value', label:'이자', color:'#f6b84a'},
      ], {kind:'dividend', stacked:true, ariaLabel:'기간별 실제 배당 및 이자',
        onBucketClick:(bucket, mode) => selectBucket('dividend', bucket, mode)});
    }
    const owned = host.querySelector('.wealth-unified-chart-shell, .wealth-unified-empty');
    if (!owned) return false;
    host.dataset.unifiedState = prepared.error ? 'error' : prepared.aggregated.buckets.length ? 'ready' : 'empty';
    committedDividend = {prepared, node:host.firstElementChild};
    const title = document.getElementById('dividendChartTitle');
    if (title) title.textContent = `📊 ${MODE_LABEL[modes.dividend]} 실제 배당·이자 추이`;
    return true;
  }

  async function renderDividend() {
    syncDividendPeriodControls();
    if (globalThis.WealthStartup?.visible('dividendBarChartWrap') === false) return false;
    const host = document.getElementById('dividendBarChartWrap');
    if (!host || dividendMode() !== 'actual') return false;
    if (committedDividend?.prepared.scope === dividendScopeKey()
        && committedDividend.prepared.readEpoch === (typeof startupReadEpoch === 'undefined' ? 0 : startupReadEpoch)
        && (committedDividend.prepared.error || (cache.dividend.key === currentOwnerValue()
          && cache.dividend.readEpoch === (typeof startupReadEpoch === 'undefined' ? 0 : startupReadEpoch)))
        && committedDividend.node === host.firstElementChild) return true;
    const generation = ++dividendRenderGeneration;
    const prepared = await prepareDividend();
    if (generation !== dividendRenderGeneration) return false;
    return commitDividend(prepared);
  }

  function monthKey(year, month) {
    return `${Number(year)}-${String(Number(month)).padStart(2, '0')}`;
  }

  function shiftMonthKey(key, delta) {
    const [yearTextValue, monthTextValue] = String(key).split('-');
    let year = Number(yearTextValue);
    let month = Number(monthTextValue) + delta;
    while (month < 1) { month += 12; year -= 1; }
    while (month > 12) { month -= 12; year += 1; }
    return monthKey(year, month);
  }

  function seedLedgerMonthly() {
    if (typeof rawLedgerData !== 'undefined' && rawLedgerData === previousSessionLedgerData) return;
    const owner = currentOwnerValue();
    if (cache.ledgerOwner !== owner) {
      cache.ledgerOwner = owner;
      cache.ledgerTransactions.clear();
      cache.ledgerMonthly.clear();
    }
    try {
      const trend = typeof rawLedgerData !== 'undefined' && Array.isArray(rawLedgerData?.monthly_trend)
        ? rawLedgerData.monthly_trend : [];
      trend.forEach(row => {
        const key = monthKey(row.year, row.month);
        cache.ledgerMonthly.set(key, {
          date: `${key}-01`,
          income_value: finite(row.income),
          expense_value: finite(row.expense),
        });
      });
    } catch (_) {}
  }

  async function fetchLedgerMonth(key, includeTransactions = false) {
    const session = globalThis.WealthAuthSession;
    const requestOwner = session?.capture();
    if (session && !requestOwner) return false;
    const owner = currentOwnerValue();
    const version = ledgerDataVersion;
    const [year, month] = key.split('-').map(Number);
    const response = await api(`/api/ledger?year=${encodeURIComponent(year)}&month=${encodeURIComponent(month)}&owner=${encodeURIComponent(owner)}`);
    if ((session && !session.isCurrent(requestOwner)) || owner !== currentOwnerValue() || version !== ledgerDataVersion) return false;
    (Array.isArray(response?.monthly_trend) ? response.monthly_trend : []).forEach(row => {
      const rowKey = monthKey(row.year, row.month);
      cache.ledgerMonthly.set(rowKey, {
        date: `${rowKey}-01`,
        income_value: finite(row.income),
        expense_value: finite(row.expense),
      });
    });
    if (includeTransactions) {
      cache.ledgerTransactions.set(key, Array.isArray(response?.transactions) ? response.transactions : []);
    }
    return true;
  }

  function currentLedgerMonthKey() {
    try {
      return monthKey(currentLedgerYear, currentLedgerMonth);
    } catch (_) {
      const now = new Date();
      return monthKey(now.getFullYear(), now.getMonth() + 1);
    }
  }

  async function ensureLedgerTransactionMonths(count = 6) {
    seedLedgerMonthly();
    const end = currentLedgerMonthKey();
    const keys = Array.from({ length: count }, (_, index) => shiftMonthKey(end, -(count - 1 - index)));
    const missing = keys.filter(key => !cache.ledgerTransactions.has(key));
    for (const key of missing) {
      if (!await fetchLedgerMonth(key, true)) return false;
    }
    return true;
  }

  function ledgerTransactionRows() {
    return [...cache.ledgerTransactions.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .flatMap(([, rows]) => rows)
      .filter(record => record?.type === 'income' || record?.type === 'expense')
      .map(record => ({
        date: String(record.date || ''),
        income_value: record.type === 'income' ? finite(record.amount) : 0,
        expense_value: record.type === 'expense' ? finite(record.amount) : 0,
      }));
  }

  function ledgerMonthlyRows() {
    seedLedgerMonthly();
    return [...cache.ledgerMonthly.values()].sort((a, b) => a.date.localeCompare(b.date));
  }

  async function extendLedgerHistory() {
    const session = globalThis.WealthAuthSession;
    const requestOwner = session?.capture();
    if ((session && !requestOwner) || ledgerLoadingOlder || typeof api !== 'function') return false;
    if (typeof rawLedgerData !== 'undefined' && rawLedgerData === previousSessionLedgerData) return false;
    ledgerLoadingOlder = true;
    const owner = currentOwnerValue();
    const version = ledgerDataVersion;
    try {
      seedLedgerMonthly();
      const usingTransactions = modes.ledger === MODES.DAY || modes.ledger === MODES.WEEK;
      const keys = usingTransactions
        ? [...cache.ledgerTransactions.keys()].sort()
        : [...cache.ledgerMonthly.keys()].sort();
      const earliest = keys[0] || currentLedgerMonthKey();
      const previousEnd = shiftMonthKey(earliest, -1);
      if (usingTransactions) {
        const older = Array.from({ length: 6 }, (_, index) => shiftMonthKey(previousEnd, -(5 - index)));
        for (const key of older) {
          if (!cache.ledgerTransactions.has(key) && !await fetchLedgerMonth(key, true)) return false;
        }
      } else {
        if (!await fetchLedgerMonth(previousEnd, false)) return false;
      }
      if (owner !== currentOwnerValue() || version !== ledgerDataVersion) return false;
      await renderLedger();
      return true;
    } catch (error) {
      if (!session || session.isCurrent(requestOwner)) console.error('가계부 공통 차트 과거 데이터 확장 오류:', error);
      return false;
    } finally {
      if (!session || session.isCurrent(requestOwner)) ledgerLoadingOlder = false;
    }
  }

  let ledgerDataVersion = 0;
  let ledgerRenderGeneration = 0;
  let previousSessionLedgerData = null;
  async function renderLedger(data) {
    const session = globalThis.WealthAuthSession;
    const requestOwner = session?.capture();
    if (session && !requestOwner) return;
    if (typeof rawLedgerData === 'undefined' || !rawLedgerData || rawLedgerData === previousSessionLedgerData) return;
    if (rawLedgerData.owner && rawLedgerData.owner !== currentOwnerValue()) return;
    if (data) {
      ledgerDataVersion += 1;
      seedLedgerMonthly();
      if (!data.monthly_trend?.length) {
        cache.ledgerMonthly.clear();
        cache.ledgerTransactions.clear();
      }
      // Refresh the selected month's transaction cache as well as monthly totals.
      if (!data.__ledger_annual_view) {
        cache.ledgerTransactions.set(monthKey(data.year, data.month), data.transactions || []);
      } else {
        cache.ledgerTransactions.clear();
      }
    }
    const generation = ++ledgerRenderGeneration;
    const owner = currentOwnerValue();
    const host = document.getElementById('ledgerTrendContainer');
    const panel = host?.closest('.ledger-sub-panel');
    if (!host || !panel || typeof api !== 'function') return;
    let controlAnchor = panel.querySelector('.wealth-unified-ledger-controls');
    if (!controlAnchor) {
      controlAnchor = document.createElement('div');
      controlAnchor.className = 'wealth-unified-ledger-controls';
      const heading = panel.querySelector('h3');
      if (heading?.parentElement) heading.parentElement.appendChild(controlAnchor);
      else panel.prepend(controlAnchor);
    }
    ensureInjectedControls('ledger', controlAnchor);
    try {
      let rows;
      if (modes.ledger === MODES.DAY || modes.ledger === MODES.WEEK) {
        if (!await ensureLedgerTransactionMonths(6)) return;
        rows = ledgerTransactionRows();
      } else {
        rows = ledgerMonthlyRows();
      }
      if ((session && !session.isCurrent(requestOwner)) || generation !== ledgerRenderGeneration || owner !== currentOwnerValue()) return;
      const aggregated = aggregateFlow(rows, modes.ledger, { fields: ['income_value', 'expense_value'] });
      renderFlowChart(host, aggregated, [
        { key: 'income_value', label: '수입', color: '#42dc88' },
        { key: 'expense_value', label: '지출', color: '#ef476f' },
      ], {
        kind: 'ledger',
        ariaLabel: '기간별 가계부 수입 지출',
        onNeedOlder: extendLedgerHistory,
      });
      const title = panel.querySelector('h3');
      if (title) title.textContent = `${MODE_LABEL[aggregated.mode]} 현금흐름 추이`;
    } catch (error) {
      if (!session || session.isCurrent(requestOwner)) console.error('가계부 공통 차트 오류:', error);
    }
  }

  function queue(kind) {
    if (globalThis.WealthAuthSession && !globalThis.WealthAuthSession.capture()) return;
    const id = {stock:'assetChart', networth:'wealthHistoryPlot', pnl:'pnlBarChartWrap', dividend:'dividendBarChartWrap', ledger:'ledgerSectionPanel'}[kind];
    if (globalThis.WealthStartup?.visible(id) === false) return;
    if (renderQueued.has(kind)) return;
    renderQueued.add(kind);
    requestAnimationFrame(() => {
      renderQueued.delete(kind);
      if (kind === 'stock') renderStock();
      if (kind === 'networth') renderNetWorth();
      if (kind === 'pnl') void renderPnl();
      if (kind === 'dividend') void renderDividend();
      if (kind === 'ledger') void renderLedger();
    });
  }

  function handlePeriodClick(event) {
    if (internalNetWorthClick) return;
    const existing = event.target?.closest?.('#recordPeriodTabs [data-period], .wealth-history .wealth-periods [data-period]');
    const injected = event.target?.closest?.('.wealth-unified-periods [data-unified-period]');
    const button = existing || injected;
    if (!button) return;
    const controls = button.closest('.wealth-unified-periods, #recordPeriodTabs, .wealth-history .wealth-periods');
    let kind = controls?.dataset?.kind;
    if (!kind && controls?.id === 'recordPeriodTabs') kind = 'stock';
    if (!kind && controls?.classList?.contains('wealth-periods')) kind = 'networth';
    if (!kind) return;
    const mode = button.dataset.unifiedPeriod || button.dataset.period;
    if (!MODE_ORDER.includes(mode)) return;

    if (existing) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
    modes[kind] = mode;
    if (kind === 'pnl' || kind === 'dividend') clearDetail(kind);
    controls.querySelectorAll('[data-period], [data-unified-period]').forEach(item => {
      const value = item.dataset.unifiedPeriod || item.dataset.period;
      item.classList.toggle('active', value === mode);
    });
    queue(kind);
  }

  function handleExternalChange(event) {
    const target = event.target;
    if (!target) return;
    if (target.id === 'pnlBrokerFilter') {clearDetail('pnl', {render:false}); queue('pnl');}
    if (target.id === 'dividendBrokerFilter') {clearDetail('dividend', {render:false}); queue('dividend');}
  }

  function handleExternalClick(event) {
    if (event.target?.closest?.('#pnlTradeTypeTabs [data-trade-type]')) {
      clearDetail('pnl', {render:false});
      cache.pnl.key = '';
      setTimeout(() => queue('pnl'), 0);
    }
    if (event.target?.closest?.('#dividendModeTabs [data-div-mode]')) {
      syncDividendPeriodControls();
      clearDetail('dividend', {render:false});
      setTimeout(() => queue('dividend'), 0);
    }
    if (event.target?.closest?.('.family-tab')) {
      clearDetail('pnl', {render:false}); clearDetail('dividend', {render:false});
      hideAmountTooltip();
      cache.networth = [];
      cache.pnl.key = '';
      cache.dividend.key = '';
      committedDividend = null;
      const host = document.getElementById('dividendBarChartWrap');
      if (host && globalThis.WealthStartup?.visible('dividendBarChartWrap') !== false && dividendMode() === 'actual') {
        host.textContent = '선택한 소유자의 배당 차트를 준비 중입니다…';
        host.dataset.unifiedState = 'loading';
      }
      ledgerDataVersion += 1;
      ledgerRenderGeneration += 1;
      cache.ledgerOwner = '';
      setTimeout(() => ['pnl', 'dividend'].forEach(queue), 0);
    }
  }

  function hostNeedsUnified(hostId) {
    const host = document.getElementById(hostId);
    if (!host) return false;
    const child = host.firstElementChild;
    return !child?.classList?.contains('wealth-unified-chart-shell')
      && !child?.classList?.contains('wealth-unified-empty');
  }

  function installObserver() {
    const observer = new MutationObserver(mutations => {
      // Detail tables and unrelated panels do not invalidate chart ownership.
      // Avoid queue()'s geometry read unless this chart's DOM actually changed.
      const changed = id => {
        const host = document.getElementById(id);
        return host && mutations.some(mutation => host.contains(mutation.target)
          || Array.from(mutation.addedNodes).some(node => node.nodeType === 1 && node.contains(host)));
      };
      if (changed('assetChart') && !document.getElementById('recordsPanel')?.classList.contains('is-tax-view') && hostNeedsUnified('assetChart')) queue('stock');
      if (changed('wealthHistoryPlot') && !netWorthCapturePending && hostNeedsUnified('wealthHistoryPlot')) queue('networth');
      if (changed('pnlBarChartWrap') && hostNeedsUnified('pnlBarChartWrap')) queue('pnl');
      if (changed('dividendBarChartWrap') && dividendMode() === 'actual' && hostNeedsUnified('dividendBarChartWrap')) queue('dividend');
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }

  function resetSession({ detail }) {
    if (detail.authenticated) return;
    cache.networth = [];
    cache.pnl = { key: '', raw: [] };
    cache.dividend = { key: '', dividend: [], interest: [] };
    cache.ledgerTransactions.clear();
    cache.ledgerMonthly.clear();
    cache.ledgerOwner = '';
    previousSessionLedgerData = typeof rawLedgerData === 'undefined' ? null : rawLedgerData;
    pnlPending.clear();
    dividendPending.clear();
    dividendPreparations.clear();
    committedDividend = details.pnl = details.dividend = null;
    pnlRenderGeneration++;
    dividendRenderGeneration++;
    ledgerRenderGeneration++;
    ledgerDataVersion++;
    netWorthCapturePending = ledgerLoadingOlder = false;
    hideAmountTooltip();

    for (const id of ['assetChart', 'wealthHistoryPlot', 'pnlBarChartWrap', 'dividendBarChartWrap', 'ledgerTrendContainer']) {
      const host = document.getElementById(id);
      if (host?.querySelector('.wealth-unified-chart-shell, .wealth-unified-empty')) host.replaceChildren();
    }
  }

  function install() {
    window.addEventListener('wealth:auth-session', resetSession);
    injectStyles();
    document.addEventListener('click', handlePeriodClick, true);
    document.addEventListener('change', handleExternalChange, true);
    document.addEventListener('click', handleExternalClick, false);
    installObserver();
    ['stock', 'networth', 'pnl', 'dividend'].forEach(queue);
    window.addEventListener('wealth:assets-ready', () => ['stock','networth','pnl','dividend'].forEach(queue));
    const activate = () => {
      // Re-entry checks the server again; hidden charts never fetch here.
      pnlRenderGeneration++; dividendRenderGeneration++;
      if (globalThis.WealthStartup?.visible('pnlBarChartWrap')) cache.pnl.key = '';
      ['stock','networth','pnl','dividend'].forEach(queue);
    };
    window.addEventListener('wealth:view', activate);
    window.addEventListener('wealth:income-view', activate);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install, { once: true });
  else install();

  window.WealthUnifiedTimeseries = {
    modes,
    installAmountTooltip,
    getDetail, getDetailMode, clearDetail, bucketContains, bucketHeading,
    renderStock,
    renderNetWorth,
    renderPnl,
    renderDividend, prepareDividend, commitDividend, dividendScopeKey,
    refreshVisiblePanZoom,
    renderLedger,
    extendLedgerHistory,
  };
  window.dispatchEvent(new Event('wealth:unified-ready'));
})();
