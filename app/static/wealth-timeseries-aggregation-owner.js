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

  function bucketCenterPx(contentWidth, index, count, left = PLOT_LEFT, right = PLOT_RIGHT) {
    const x = left + ((right - left) * (index + 0.5)) / Math.max(1, count);
    return contentWidth * x / VIEWBOX_WIDTH;
  }

  function boundsForWidth(viewport, count, contentWidth, left = PLOT_LEFT, right = PLOT_RIGHT) {
    if (!count) return { start: 0, end: -1 };
    const startPx = viewport.scrollLeft;
    const endPx = startPx + Math.max(viewport.clientWidth, 1);
    const slotPx = contentWidth * (right - left) / VIEWBOX_WIDTH / Math.max(1, count);
    let start = 0;
    let end = count - 1;
    while (start < count - 1 && bucketCenterPx(contentWidth, start, count, left, right) + slotPx / 2 < startPx) start += 1;
    while (end > start && bucketCenterPx(contentWidth, end, count, left, right) - slotPx / 2 > endPx) end -= 1;
    return { start, end };
  }

  function installViewportWatcher(viewport, content, update, { syncGeometry = false } = {}) {
    // Keep the layout closure (including zoom) on the same DOM, but own live
    // listeners, animation frames and resize observation only while attached.
    return () => {
      const controller = new AbortController();
      const { signal } = controller;
      let frame = 0, wheel = 0, initial = 0;
      const draw = () => {
        if (!signal.aborted && viewport.isConnected && viewport.contains(content)) update();
      };
      const queue = () => {
        if (signal.aborted) return;
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(draw);
      };
      if (syncGeometry) {
        viewport.addEventListener('wealth-timeseries-geometrychange', () => {
          cancelAnimationFrame(frame);
          draw();
        }, { signal });
      }
      viewport.addEventListener('scroll', queue, { passive: true, signal });
      viewport.addEventListener('wheel', () => {
        cancelAnimationFrame(wheel);
        wheel = requestAnimationFrame(queue);
      }, { passive: true, signal });
      window.addEventListener('resize', queue, { passive: true, signal });
      const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(queue) : null;
      if (observer) {
        observer.observe(viewport);
        observer.observe(content);
      }
      initial = requestAnimationFrame(() => { initial = requestAnimationFrame(queue); });
      return () => {
        controller.abort();
        observer?.disconnect();
        for (const id of [initial, wheel, frame]) cancelAnimationFrame(id);
      };
    };
  }

  function observeShells(install) {
    const cached = new WeakMap();
    const active = new Map();

    function scan() {
      for (const [shell, stop] of active) {
        const entry = cached.get(shell);
        if (shell.isConnected && shell.contains(entry.viewport) && entry.viewport.contains(entry.content)
            && aggregation.getForShell(shell) === entry.aggregated && shell.dataset.unifiedKind === entry.kind) continue;
        stop();
        active.delete(shell);
      }
      document.querySelectorAll('.wealth-unified-chart-shell[data-unified-kind]').forEach(shell => {
        if (active.has(shell)) return;
        const kind = shell.dataset.unifiedKind;
        const aggregated = aggregation.getForShell(shell);
        const viewport = shell.querySelector('.wealth-unified-viewport');
        const content = viewport?.querySelector('.wealth-unified-content');
        if (!kind || !aggregated || !content) return;
        let entry = cached.get(shell);
        if (!entry || entry.viewport !== viewport || entry.content !== content ||
            entry.kind !== kind || entry.aggregated !== aggregated) {
          const connect = install(shell, aggregated, kind);
          if (!connect) return;
          entry = { viewport, content, kind, aggregated, connect };
          cached.set(shell, entry);
        }
        active.set(shell, entry.connect());
      });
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
