(() => {
  'use strict';

  function create({app, state, getMode, dividendReads, loadWtsReports, beginIncomeRead, isCurrentIncomeRead}) {
    async function loadDividends(owner = app.currentOwner, {reuse = false, forceRefresh = false, fullScan = false} = {}) {
      if (getMode() !== 'estimated') return;
      const generation = beginIncomeRead(loadDividends, 'dividendPanel');
      if (generation === null || owner !== app.currentOwner) return;
      const readEpoch = app.startupReadEpoch;
      loadDividends.generation = generation;
      const key = 'estimated-income';
      const preview = window.WealthHomePreview?.read(key, owner);
      window.WealthDashboardDisplayPreview?.showRows('dividendPanel', preview);
      if (forceRefresh || fullScan) state.lastWtsRefresh = null;
      await dividendReads.loadReceipts({force:true});
      if (!isCurrentIncomeRead(loadDividends, generation, owner, 'dividendPanel',
        () => readEpoch === app.startupReadEpoch && getMode() === 'estimated')) return;
      if (reuse && !forceRefresh && !fullScan && state.dividendData && state.dividendDataOwner === owner && state.dividendDataEpoch === app.startupReadEpoch) {
        window.renderDividends(state.dividendData);
        window.WealthDashboardDisplayPreview?.clear('dividendPanel');
        return state.dividendData;
      }
      // A failed explicit refresh must not leave an older success marked reusable.
      state.dividendDataEpoch = -1;
      try {
        const res = await app.api(`/api/dividends?owner=${encodeURIComponent(owner)}${fullScan ? "&full_scan=true" : forceRefresh ? "&refresh=true" : ""}`, {cache:"no-store", freshRead: !!(fullScan || forceRefresh)});
        if (!isCurrentIncomeRead(loadDividends, generation, owner, 'dividendPanel',
          () => readEpoch === app.startupReadEpoch && getMode() === 'estimated')) return;
        state.dividendData = res;
        state.dividendDataOwner = owner;
        state.dividendDataEpoch = readEpoch;
        const forecastRows = (res.monthly_schedule || []).flatMap(bucket =>
          (bucket.items || []).map(item => ({...item, date:item.payment_date || bucket.period})));
        window.WealthHomePreview?.write(key, owner, {at:Date.now(), data:window.WealthDashboardDisplayPreview.projectRows(forecastRows)});
        window.WealthDashboardDisplayPreview?.clear('dividendPanel');
        if (getMode() === 'estimated') {
          window.renderDividends(res);
          if (forceRefresh || fullScan) {
            const reports = await loadWtsReports({force:true});
            if (!isCurrentIncomeRead(loadDividends, generation, owner, 'dividendPanel',
              () => readEpoch === app.startupReadEpoch && getMode() === 'estimated')) return;
            state.lastWtsRefresh = reports;
          } else {
            void loadWtsReports();
          }
        }
        return res;
      } catch (err) {
        if (isCurrentIncomeRead(loadDividends, generation, owner, 'dividendPanel', () => readEpoch === app.startupReadEpoch && getMode() === 'estimated'))
          window.WealthDashboardDisplayPreview?.showRows('dividendPanel', preview, 'error');
        console.error("배당 정보를 불러오지 못했습니다.", err);
        if (forceRefresh || fullScan) throw err;
      }
    }

    return loadDividends;
  }

  window.WealthEstimatedDividendLoader = Object.freeze({create});
})();
