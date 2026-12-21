/* Event delegation and render scheduling for Unified financial time-series charts. */
(() => {
  'use strict';

  const chartHosts = {
    stock: 'assetChart',
    networth: 'wealthHistoryPlot',
    pnl: 'pnlBarChartWrap',
    dividend: 'dividendBarChartWrap',
    ledger: 'ledgerSectionPanel',
  };
  const visibleCharts = ['stock', 'networth', 'pnl', 'dividend'];

  function create({
    periodModes, render, isInternalNetWorthClick, isNetWorthCapturePending, isActualDividend,
    onPeriod, onBrokerChange, onPnlTradeType, onDividendMode, onFamilyChange, onActivate, onSessionEnd,
  }) {
    const frames = new Map();
    const timers = new Set();
    let listeners;
    let observer;

    function queue(kind) {
      const session = globalThis.WealthAuthSession;
      const requestOwner = session?.capture();
      if ((session && !requestOwner) || globalThis.WealthStartup?.visible(chartHosts[kind]) === false || frames.has(kind)) return;
      frames.set(kind, requestAnimationFrame(() => {
        frames.delete(kind);
        if ((session && !session.isCurrent(requestOwner)) || globalThis.WealthStartup?.visible(chartHosts[kind]) === false) return;
        void render[kind]();
      }));
    }

    function queueAfterClick(...kinds) {
      const session = globalThis.WealthAuthSession;
      const requestOwner = session?.capture();
      const timer = setTimeout(() => {
        timers.delete(timer);
        if (!session || session.isCurrent(requestOwner)) kinds.forEach(queue);
      }, 0);
      timers.add(timer);
    }

    function handlePeriodClick(event) {
      if (isInternalNetWorthClick()) return;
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
      if (!periodModes.includes(mode)) return;

      if (existing) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
      // The investment record tabs share the dashboard period, including their chart mode.
      if (existing && kind === 'stock' && typeof window.setDashboardPeriod === 'function') {
        window.setDashboardPeriod(mode);
        return;
      }
      onPeriod(kind, mode, controls);
      queue(kind);
    }

    function handleExternalChange(event) {
      const id = event.target?.id;
      const kind = id === 'pnlBrokerFilter' ? 'pnl' : id === 'dividendBrokerFilter' ? 'dividend' : null;
      if (!kind) return;
      onBrokerChange(kind);
      queue(kind);
    }

    function handleExternalClick(event) {
      if (event.target?.closest?.('#pnlTradeTypeTabs [data-trade-type]')) {
        onPnlTradeType();
        queueAfterClick('pnl');
      }
      if (event.target?.closest?.('#dividendModeTabs [data-div-mode]')) {
        onDividendMode();
        queueAfterClick('dividend');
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
        if (changed('wealthHistoryPlot') && !isNetWorthCapturePending() && hostNeedsUnified('wealthHistoryPlot')) queue('networth');
        if (changed('pnlBarChartWrap') && hostNeedsUnified('pnlBarChartWrap')) queue('pnl');
        if (changed('dividendBarChartWrap') && isActualDividend() && hostNeedsUnified('dividendBarChartWrap')) queue('dividend');
      });
      observer.observe(document.body, { childList: true, subtree: true });
      return observer;
    }

    function cancelPending() {
      frames.forEach(id => cancelAnimationFrame(id));
      timers.forEach(id => clearTimeout(id));
      frames.clear();
      timers.clear();
    }

    function install() {
      if (listeners) return;
      listeners = new AbortController();
      const { signal } = listeners;
      const queueVisible = () => visibleCharts.forEach(queue);
      const activate = () => {
        onActivate();
        queueVisible();
      };
      window.addEventListener('wealth:auth-session', event => {
        if (event.detail.authenticated) return;
        cancelPending();
        onSessionEnd();
      }, { signal });
      document.addEventListener('click', handlePeriodClick, { capture: true, signal });
      document.addEventListener('change', handleExternalChange, { capture: true, signal });
      document.addEventListener('click', handleExternalClick, { signal });
      observer = installObserver();
      queueVisible();
      window.addEventListener('wealth:assets-ready', queueVisible, { signal });
      window.addEventListener('wealth:view', activate, { signal });
      window.addEventListener('wealth:owner-selected', () => {
        onFamilyChange();
        queueAfterClick('networth', 'stock', 'pnl', 'dividend');
      }, { signal });
      window.addEventListener('wealth:income-view', activate, { signal });
      window.addEventListener('pagehide', event => {
        if (!event.persisted) dispose();
      }, { signal });
    }

    function dispose() {
      listeners?.abort();
      listeners = null;
      observer?.disconnect();
      observer = null;
      cancelPending();
    }

    return { install };
  }

  window.WealthTimeseriesInteraction = Object.freeze({ create });
})();
