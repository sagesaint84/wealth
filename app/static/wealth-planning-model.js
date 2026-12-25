/* Pure view calculations, shared by browser and dependency-free Node tests. */
(function (root) {
  'use strict';
  function cashBucket(state) {
    return state.buckets.find(b => String(b.name || '').trim() === '현금')
      || state.buckets.find(b => String(b.name || '').trim().toLowerCase() === 'cash')
      || {id: '__cash__', name: '현금', color: '#1D4ED8'};
  }
  function bucketConstituents(state, view) {
    const buckets = new Map(state.buckets.map(b => [b.id, b.name]));
    const cash = cashBucket(state);
    buckets.set(cash.id, cash.name);
    const rows = [];
    const amount = value => {
      const number = Number(value || 0);
      if (!Number.isFinite(number)) throw new Error('평가액이 유효하지 않습니다. 자산 정보를 확인하세요.');
      return number;
    };
    const add = (id, value, account, holding = null) => {
      const key = buckets.has(id) ? id : '';
      rows.push({bucket_id:key, bucket_name:buckets.get(key) || '미분류',
        account_id:String(account.id), broker:account.broker || '', account_name:account.name || '',
        kind:holding ? 'holding' : 'cash', holding_id:holding ? String(holding.id) : null,
        name:holding ? (holding.name || holding.code || '보유종목') : '현금', value:amount(value)});
    };
    const accountsById = new Map(view.accounts.map(a => [String(a.id), a]));
    view.accounts.forEach(a => {
      const usd = amount(a.cash_usd);
      const fx = Number(view.fxRates?.USD);
      if (usd && (!Number.isFinite(fx) || fx <= 0)) throw new Error('USD 환율을 확인할 수 없어 버킷 합계를 계산하지 않았습니다.');
      add(cash.id, amount(a.cash_krw) + (usd ? usd * fx : 0), a);
    });
    view.holdings.filter(h => accountsById.has(String(h.account_id))).forEach(h => {
      const id = Object.hasOwn(state.holdings, h.id) ? state.holdings[h.id] : state.accounts[h.account_id];
      add(id, h.market_value_krw, accountsById.get(String(h.account_id)), h);
    });
    return rows;
  }
  function bucketTotals(state, view) {
    const totals = new Map(state.buckets.map(b => [b.id, 0]));
    totals.set('', 0);
    bucketConstituents(state, view).forEach(row => totals.set(row.bucket_id, (totals.get(row.bucket_id) || 0) + row.value));
    return { totals, total: [...totals.values()].reduce((a, b) => a + b, 0) };
  }
  function bucketAllocationComparison(state, view) {
    const { totals, total } = bucketTotals(state, view);
    const buckets = state.buckets.map(bucket => ({
      id: String(bucket.id),
      name: String(bucket.name || ''),
      purpose: String(bucket.purpose || ''),
      target: Number(bucket.target || 0),
      value: totals.get(bucket.id) || 0,
    }));
    const targetTotal = buckets.reduce((sum, bucket) => sum + bucket.target, 0);
    const targetConfigured = targetTotal > 0;
    const target = targetConfigured ? buckets.map(bucket => ({
      id: bucket.id, name: bucket.name, value: bucket.target,
    })) : [];
    if (targetConfigured && targetTotal < 100) {
      // Align the remaining target share with the single unclassified row
      // used by the current allocation legend.
      target.push({ id: '__unclassified__', name: '미분류', value: 100 - targetTotal });
    }
    const current = buckets.map(bucket => ({
      id: bucket.id,
      name: bucket.name,
      value: bucket.value,
      percent: total > 0 ? bucket.value / total * 100 : 0,
    }));
    const unclassified = totals.get('') || 0;
    if (cashBucket(state).id === '__cash__') {
      const value = totals.get('__cash__') || 0;
      current.push({id: '__cash__', name: '현금', value, percent: total > 0 ? value / total * 100 : 0});
    }
    current.push({
      id: '__unclassified__',
      name: '미분류',
      value: unclassified,
      percent: total > 0 ? unclassified / total * 100 : 0,
    });
    return { buckets, current, target, total, targetTotal, targetConfigured };
  }
  function historyView(history, owner, days, selectedDate, now=Date.now()) {
    const cutoff=now-days*86400000;
    const records=history.filter(r=>r.owner===owner && (!days || Date.parse(r.date+'T23:59:59+09:00')>=cutoff)).sort((a,b)=>a.date.localeCompare(b.date));
    const selected=records.find(r=>r.date===selectedDate) || records.at(-1) || null;
    return {records,selectedDate:selected?.date || '',canEdit:!!selected};
  }
  const model = { cashBucket, bucketConstituents, bucketTotals, bucketAllocationComparison, historyView };
  if (typeof module !== 'undefined' && module.exports) module.exports = model;
  else root.WealthPlanningModel = model;
})(typeof window !== 'undefined' ? window : this);

// Browser-only loaders. Keep the pure model above dependency-free for Node tests.
if (typeof document !== 'undefined') {
  if (!document.querySelector('script[data-wealth-timeseries-panzoom]')) {
    const script = document.createElement('script');
    script.src = '/static/wealth-timeseries-panzoom.js?v=2.1.25-chart-style1';
    script.async = false;
    script.dataset.wealthTimeseriesPanzoom = '1';
    document.head.append(script);
  }
  if (!document.querySelector('script[data-wealth-ledger-timeseries-history]')) {
    const script = document.createElement('script');
    script.src = '/static/wealth-ledger-timeseries-history.js?v=2.1.25-ledger-period-display1';
    script.async = false;
    script.dataset.wealthLedgerTimeseriesHistory = '1';
    document.head.append(script);
  }

  const loadUnifiedTimeseries = () => {
    if (!window.WealthTimeseriesPeriodCore) {
      window.WealthLedgerChartModule?.settle('failed');
      return;
    }

    const loadUnified = () => {
      if (typeof window.WealthTimeseriesChartRenderer?.create !== 'function') {
        window.WealthLedgerChartModule?.settle('failed');
        return;
      }
      if (document.querySelector('script[data-wealth-timeseries-unified]')) return;
      const script = document.createElement('script');
      script.src = '/static/wealth-timeseries-unified.js?v=2.2.3-forecast-chart1';
      script.async = false;
      script.dataset.wealthTimeseriesUnified = '1';
      script.addEventListener('error', () => window.WealthLedgerChartModule?.settle('failed'), { once: true });
      script.addEventListener('load', () => window.WealthLedgerChartModule?.settle(
        typeof window.WealthUnifiedTimeseries?.renderLedger === 'function' ? 'ready' : 'failed'
      ), { once: true });
      document.head.append(script);
    };

    const loadFlowCoordinator = () => {
      if (typeof window.WealthTimeseriesFlowCoordinator?.create === 'function') { loadUnified(); return; }
      if (document.querySelector('script[data-wealth-timeseries-flow-coordinator]')) return;
      const script = document.createElement('script');
      script.src = '/static/wealth-timeseries-flow-coordinator.js?v=2.1.23-flow-coordinator1';
      script.async = false;
      script.dataset.wealthTimeseriesFlowCoordinator = '1';
      script.addEventListener('load', loadUnified, { once: true });
      script.addEventListener('error', () => window.WealthLedgerChartModule?.settle('failed'), { once: true });
      document.head.append(script);
    };

    const loadPresentation = () => {
      if (typeof window.WealthTimeseriesPresentation?.create === 'function') { loadFlowCoordinator(); return; }
      if (document.querySelector('script[data-wealth-timeseries-presentation]')) return;
      const script = document.createElement('script');
      script.src = '/static/wealth-timeseries-presentation.js?v=2.2.2-daily1';
      script.async = false;
      script.dataset.wealthTimeseriesPresentation = '1';
      script.addEventListener('load', loadFlowCoordinator, { once: true });
      script.addEventListener('error', () => window.WealthLedgerChartModule?.settle('failed'), { once: true });
      document.head.append(script);
    };

    const loadInteraction = () => {
      if (typeof window.WealthTimeseriesInteraction?.create === 'function') { loadPresentation(); return; }
      if (document.querySelector('script[data-wealth-timeseries-interaction]')) return;
      const script = document.createElement('script');
      script.src = '/static/wealth-timeseries-interaction.js?v=2.2.2-historycompact2';
      script.async = false;
      script.dataset.wealthTimeseriesInteraction = '1';
      script.addEventListener('load', loadPresentation, { once: true });
      script.addEventListener('error', () => window.WealthLedgerChartModule?.settle('failed'), { once: true });
      document.head.append(script);
    };

    const loadSources = () => {
      if (typeof window.WealthTimeseriesSources?.create === 'function') { loadInteraction(); return; }
      const existing = document.querySelector('script[data-wealth-timeseries-sources]');
      if (existing) {
        existing.addEventListener('load', loadInteraction, { once: true });
        return;
      }
      const script = document.createElement('script');
      script.src = '/static/wealth-timeseries-sources.js?v=2.2.3-dividend-read1';
      script.async = false;
      script.dataset.wealthTimeseriesSources = '1';
      script.addEventListener('load', loadInteraction, { once: true });
      script.addEventListener('error', () => window.WealthLedgerChartModule?.settle('failed'), { once: true });
      document.head.append(script);
    };

    const loadChartRenderer = () => {
      const existing = document.querySelector('script[data-wealth-timeseries-chart-renderer]');
      if (existing) {
        if (window.WealthTimeseriesChartRenderer) loadSources();
        return;
      }
      const script = document.createElement('script');
      script.src = '/static/wealth-timeseries-chart-renderer.js?v=2.2.4-forecast-markers1';
      script.async = false;
      script.dataset.wealthTimeseriesChartRenderer = '1';
      script.addEventListener('load', loadSources, { once: true });
      script.addEventListener('error', () => window.WealthLedgerChartModule?.settle('failed'), { once: true });
      document.head.append(script);
    };

    const loadLabelLayout = () => {
      if (document.querySelector('script[data-wealth-timeseries-label-layout]')) {
        if (window.WealthTimeseriesLabelLayout) loadChartRenderer();
        return;
      }
      const script = document.createElement('script');
      script.src = '/static/wealth-timeseries-label-layout.js?v=2.1.25-chart-style1-lifetime1';
      script.async = false;
      script.dataset.wealthTimeseriesLabelLayout = '1';
      script.addEventListener('load', loadChartRenderer, { once: true });
      script.addEventListener('error', loadChartRenderer, { once: true });
      document.head.append(script);
    };

    const loadVisibleRange = () => {
      let visibleRange = document.querySelector('script[data-wealth-timeseries-visible-range]');
      if (!visibleRange) {
        visibleRange = document.createElement('script');
        visibleRange.src = '/static/wealth-timeseries-visible-range.js?v=2.2.4-daily-viewport2';
        visibleRange.async = false;
        visibleRange.dataset.wealthTimeseriesVisibleRange = '1';
        visibleRange.addEventListener('load', loadLabelLayout, { once: true });
        visibleRange.addEventListener('error', loadLabelLayout, { once: true });
        document.head.append(visibleRange);
      } else if (window.WealthTimeseriesVisibleRange) {
        loadLabelLayout();
      } else {
        visibleRange.addEventListener('load', loadLabelLayout, { once: true });
        visibleRange.addEventListener('error', loadLabelLayout, { once: true });
      }
    };

    let aggregationOwner = document.querySelector('script[data-wealth-timeseries-aggregation-owner]');
    if (!aggregationOwner) {
      aggregationOwner = document.createElement('script');
      aggregationOwner.src = '/static/wealth-timeseries-aggregation-owner.js?v=2.2.4-daily-viewport2';
      aggregationOwner.async = false;
      aggregationOwner.dataset.wealthTimeseriesAggregationOwner = '1';
      aggregationOwner.addEventListener('load', loadVisibleRange, { once: true });
      aggregationOwner.addEventListener('error', loadChartRenderer, { once: true });
      document.head.append(aggregationOwner);
    } else if (window.WealthTimeseriesAggregationOwner) {
      loadVisibleRange();
    } else {
      aggregationOwner.addEventListener('load', loadVisibleRange, { once: true });
      aggregationOwner.addEventListener('error', loadChartRenderer, { once: true });
    }
  };

  let periodCore = document.querySelector('script[data-wealth-timeseries-period-core]');
  if (!periodCore) {
    periodCore = document.createElement('script');
    periodCore.src = '/static/wealth-timeseries-period-core.js?v=2.2.2-historycompact1';
    periodCore.async = false;
    periodCore.dataset.wealthTimeseriesPeriodCore = '1';
    periodCore.addEventListener('load', loadUnifiedTimeseries, { once: true });
    periodCore.addEventListener('error', () => window.WealthLedgerChartModule?.settle('failed'), { once: true });
    document.head.append(periodCore);
  } else if (window.WealthTimeseriesPeriodCore) {
    loadUnifiedTimeseries();
  } else {
    periodCore.addEventListener('load', loadUnifiedTimeseries, { once: true });
    periodCore.addEventListener('error', () => window.WealthLedgerChartModule?.settle('failed'), { once: true });
  }
}
