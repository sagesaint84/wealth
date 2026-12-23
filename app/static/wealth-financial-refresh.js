(() => {
  let pending = null, lastFocusRead = 0;
  // Read saved data for visible panels after a financial change.
  async function refreshViews(app, options = {}) {
    const current = options.isCurrent || (() => true);
    if (!current() || !window.WealthStartup?.canRead()) return;
    app.invalidateStartupReads?.();
    const panelVisible = id => {
      const panel = document.getElementById(id);
      return !!panel && panel.getClientRects().length > 0;
    };
    await Promise.allSettled([
      window.WealthStartup.loadVisible(),
      window.WealthTradeJournal?.reloadVisible?.(),
      panelVisible('calendarPanel') ? window.loadCalendar?.() : undefined,
      panelVisible('ipoPanel') ? window.loadIpoSchedule?.() : undefined,
    ]);
    if (!current()) return;
    window.dispatchEvent(new CustomEvent('wealth:financial-data'));
  }

  async function refresh(app, options = {}) {
    const current = options.isCurrent || (() => true);
    if (!current()) return;
    await app.loadDashboard(!!options.recordStock);
    if (!current()) return;
    if (options.views) await refreshViews(app, {isCurrent: current});
    else {
      if (options.records) {
        app.invalidateStartupReads?.();
        await app.loadAssetRecords(app.currentOwner);
        if (!current()) return;
      }
      if (options.journal) await window.WealthTradeJournal?.reloadVisible?.();
    }
    if (!current()) return;
    if (options.markets) await app.loadMarkets();
  }

  function bindFocus(app) {
    const onFocus = () => {
      const session = window.WealthAuthSession;
      const owner = session?.capture();
      if (!owner || document.visibilityState === 'hidden' || !window.WealthStartup?.canRead()) return;
      if (document.querySelector('dialog[open], input:focus, textarea:focus, select:focus, [contenteditable="true"]:focus')) return;
      if (pending || Date.now() - lastFocusRead < 60000) return;
      const current = () => session.isCurrent(owner);
      lastFocusRead = Date.now();
      const task = refresh(app, {views:true, isCurrent:current}).catch(() => {});
      pending = task;
      void task.finally(() => { if (pending === task) pending = null; });
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    window.addEventListener('wealth:auth-session', () => { lastFocusRead = 0; });
  }
  window.WealthFinancialRefresh = Object.freeze({refresh, refreshViews, bindFocus});
})();
