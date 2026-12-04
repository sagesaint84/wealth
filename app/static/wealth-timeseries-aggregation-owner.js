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
