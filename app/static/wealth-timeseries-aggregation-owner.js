/* Shared aggregation results for the unified charts and their axis modules. */
(() => {
  'use strict';

  const core = window.WealthTimeseriesPeriodCore;
  if (!core || window.WealthTimeseriesAggregationOwner) return;

  const latest = new Map();
  let rendered = new WeakMap();
  const capture = () => window.WealthAuthSession?.capture();
  const isCurrent = owner => !window.WealthAuthSession || window.WealthAuthSession.isCurrent(owner);

  function inferStateKind(options = {}) {
    if (options.valueField === 'total_value_krw') return 'stock';
    if (options.valueField === 'net_worth') return 'networth';
    return '';
  }

  function inferFlowKind(options = {}) {
    const fields = Array.isArray(options.fields) ? options.fields : [];
    if (fields.includes('pnl_value')) return 'pnl';
    if (fields.includes('dividend_value') || fields.includes('interest_value')) return 'dividend';
    if (fields.includes('income_value') || fields.includes('expense_value')) return 'ledger';
    return '';
  }

  function track(aggregate, inferKind) {
    return (records, mode, options = {}) => {
      const owner = capture();
      const result = aggregate(records, mode, options);
      const kind = inferKind(options);
      if (kind && isCurrent(owner)) latest.set(kind, { owner, result });
      return result;
    };
  }

  core.aggregateState = track(core.aggregateState.bind(core), inferStateKind);
  core.aggregateFlow = track(core.aggregateFlow.bind(core), inferFlowKind);

  function getLatest(kind) {
    const entry = latest.get(kind);
    return entry && isCurrent(entry.owner) ? entry.result : undefined;
  }

  function bindShell(shell, result) {
    const owner = capture();
    if (shell && isCurrent(owner)) rendered.set(shell, { owner, result });
  }

  function getForShell(shell) {
    const entry = rendered.get(shell);
    return entry && isCurrent(entry.owner) ? entry.result : undefined;
  }

  window.addEventListener('wealth:auth-session', ({ detail }) => {
    if (detail.authenticated) return;
    latest.clear();
    rendered = new WeakMap();
  });

  window.WealthTimeseriesAggregationOwner = Object.freeze({ getLatest, bindShell, getForShell });
})();

// Ship the axis observers alongside their prerequisite so either axis can load independently.
(() => {
  'use strict';
  const aggregation = window.WealthTimeseriesAggregationOwner;
  if (!aggregation || window.WealthTimeseriesAxisObservers) return;

  const VIEWBOX_WIDTH = 1000;
  const PLOT_LEFT = 20;
  const PLOT_RIGHT = 980;

  function bucketCenterPx(contentWidth, index, count) {
    const x = PLOT_LEFT + ((PLOT_RIGHT - PLOT_LEFT) * (index + 0.5)) / Math.max(1, count);
    return contentWidth * x / VIEWBOX_WIDTH;
  }

  function boundsForWidth(viewport, count, contentWidth) {
    if (!count) return { start: 0, end: -1 };
    const startPx = viewport.scrollLeft;
    const endPx = startPx + Math.max(viewport.clientWidth, 1);
    const slotPx = contentWidth * (PLOT_RIGHT - PLOT_LEFT) / VIEWBOX_WIDTH / Math.max(1, count);
    let start = 0;
    let end = count - 1;
    while (start < count - 1 && bucketCenterPx(contentWidth, start, count) + slotPx / 2 < startPx) start += 1;
    while (end > start && bucketCenterPx(contentWidth, end, count) - slotPx / 2 > endPx) end -= 1;
    return { start, end };
  }

  function installViewportWatcher(viewport, content, update, { syncGeometry = false } = {}) {
    let frame = 0;
    const queue = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(update);
    };
    if (syncGeometry) {
      // setScale emits only after both width and anchored scrollLeft are final.
      // Refresh synchronously so Chrome never paints pre-zoom label positions.
      viewport.addEventListener('wealth-timeseries-geometrychange', () => {
        cancelAnimationFrame(frame);
        update();
      });
    }
    viewport.addEventListener('scroll', queue, { passive: true });
    viewport.addEventListener('wheel', () => requestAnimationFrame(queue), { passive: true });
    window.addEventListener('resize', queue, { passive: true });
    if (typeof ResizeObserver === 'function') {
      const observer = new ResizeObserver(queue);
      observer.observe(viewport);
      observer.observe(content);
    }
    requestAnimationFrame(() => requestAnimationFrame(queue));
  }

  function observeShells(install) {
    const installed = new WeakSet();
    function installShell(shell) {
      if (!shell || installed.has(shell)) return;
      const kind = shell.dataset.unifiedKind;
      const aggregated = aggregation.getForShell(shell);
      if (!kind || !aggregated) return;
      installed.add(shell);
      install(shell, aggregated, kind);
    }

    function scan() {
      document.querySelectorAll('.wealth-unified-chart-shell[data-unified-kind]').forEach(installShell);
    }

    const observer = new MutationObserver(scan);
    const start = () => {
      observer.observe(document.body, { childList: true, subtree: true });
      scan();
    };
    if (document.body) start();
    else document.addEventListener('DOMContentLoaded', start, { once: true });
    return scan;
  }

  window.WealthTimeseriesAxisObservers = Object.freeze({ observeShells, installViewportWatcher, bucketCenterPx, boundsForWidth });
})();
