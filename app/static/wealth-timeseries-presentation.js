/* Period controls and selected-bucket presentation for Unified charts. */
(() => {
  'use strict';

  function create({core, MODE_ORDER, MODE_LABEL, modes, getOwner, drilldown, markSelection}) {
    const { MODES } = core;

    function ensureInjectedControls(kind, anchor, mode = modes[kind]) {
      if (!anchor) return null;
      let controls = anchor.querySelector(`.wealth-unified-periods[data-kind="${kind}"]`);
      if (!controls) {
        controls = window.WealthPeriodFilter.createPeriodTabs();
        controls.classList.add('wealth-unified-periods');
        controls.dataset.kind = kind;
        controls.setAttribute('role', 'group');
        controls.setAttribute('aria-label', '차트 집계 간격');
        anchor.appendChild(controls);
      }
      syncPeriodControls(controls, mode, '[data-unified-period]');
      return controls;
    }

    function adoptExistingControls(kind, controls, mode = modes[kind]) {
      if (!controls) return;
      controls.classList.add('wealth-unified-periods');
      controls.dataset.kind = kind;
      controls.querySelectorAll('[data-period]').forEach(button => {
        button.dataset.unifiedPeriod = button.dataset.period;
      });
      syncPeriodControls(controls, mode, '[data-period]');
    }

    function syncPeriodControls(controls, mode, selector = '[data-period], [data-unified-period]') {
      window.WealthIncomeTabsController.applyTabSelection(
        controls.querySelectorAll(selector),
        button => button.dataset.unifiedPeriod || button.dataset.period,
        mode,
        false,
      );
    }

    const details = {pnl: null, dividend: null};
    const preferred = {pnl: MODES.DAY, dividend: MODES.DAY};
    function preferCurrent(kind, mode) { if (Object.hasOwn(preferred,kind)) preferred[kind] = mode; }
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
      const owner = getOwner();
      const [broker, filter] = (Object.hasOwn(drilldown, kind) ? drilldown[kind] : drilldown.dividend).filters();
      return `${owner}|${broker}|${filter}`;
    }
    function getDetailMode(kind) {
      const state = details[kind];
      return state?.context === detailContext(kind) ? state.aggregated.mode : null;
    }
    function getDetail(kind) {
      const state = details[kind];
      if (!state || state.context !== detailContext(kind) || !state.key || !supportsDetail(state.aggregated.mode)) return null;
      const bucket = state.aggregated.buckets.find(item => item.key === state.key);
      if (!bucket) return {key:state.key, mode:state.aggregated.mode, items:[]};
      return {key: bucket.key, mode: state.aggregated.mode,
        items: bucket.items.filter(item => bucketContains(item.date, bucket.key, state.aggregated.mode))};
    }
    function showDetail(kind) {
      const value = getDetail(kind);
      if (value) drilldown[kind].renderSelected(value);
    }
    function updateDetail(kind, aggregated) {
      const previous = details[kind], context = detailContext(kind);
      let key = previous?.context === context && previous.aggregated.mode === aggregated.mode &&
        supportsDetail(aggregated.mode) && aggregated.buckets.some(bucket => bucket.key === previous.key) ? previous.key : null;
      if (preferred[kind] === aggregated.mode && supportsDetail(aggregated.mode)) {
        key = core.bucketKey(window.WealthDateHelper.getKstIsoDate(),aggregated.mode);
      }
      preferred[kind] = null;
      details[kind] = {context, aggregated, key};
      if (key) showDetail(kind);
      else if (previous?.key) drilldown[kind]?.renderDefaultDetail();
    }
    function selectBucket(kind, bucket, mode) {
      const state = details[kind];
      if (!state || state.context !== detailContext(kind) || !supportsDetail(mode)) return;
      state.key = bucket.key; showDetail(kind); markSelection(kind);
    }
    function clearDetail(kind, {render = true} = {}) {
      preferred[kind] = null;
      if (details[kind]) details[kind].key = null;
      markSelection(kind);
      if (render && Object.hasOwn(drilldown, kind)) drilldown[kind].renderDefaultDetail();
    }

    function resetDetail(kind) {
      details[kind] = null;
      if (Object.hasOwn(preferred,kind)) preferred[kind] = MODES.DAY;
    }

    const getSelectedKey = kind => details[kind]?.key;
    return {
      ensureInjectedControls, adoptExistingControls, syncPeriodControls,
      supportsDetail, bucketContains, bucketHeading, getDetailMode, getDetail, getSelectedKey,
      updateDetail, selectBucket, clearDetail, resetDetail, preferCurrent,
    };
  }

  window.WealthTimeseriesPresentation = Object.freeze({ create });
})();
