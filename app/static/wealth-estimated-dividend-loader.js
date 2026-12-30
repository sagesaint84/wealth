(() => {
  'use strict';

  function create({app, state, getMode, dividendReads, loadWtsReports, beginIncomeRead, isCurrentIncomeRead}) {
    window.WealthSavedViews?.register('dividendPanel', () => {
      if (getMode() !== 'estimated') return;
      const preview = window.WealthHomePreview?.read('estimated-income', app.currentOwner);
      if (preview?.response) window.renderDividends(preview.response);
    });

    async function loadDividends(owner = app.currentOwner, {reuse = false, forceRefresh = false, fullScan = false} = {}) {
      if (getMode() !== 'estimated') return;
      const generation = beginIncomeRead(loadDividends, 'dividendPanel');
      if (generation === null || owner !== app.currentOwner) return;
      const readEpoch = app.startupReadEpoch;
      loadDividends.generation = generation;
      const key = 'estimated-income';
      const preview = window.WealthHomePreview?.read(key, owner);
      if (preview?.response) {
        window.renderDividends(preview.response);
      }
      if (forceRefresh || fullScan) state.lastWtsRefresh = null;
      await dividendReads.loadReceipts({force:true});
      if (!isCurrentIncomeRead(loadDividends, generation, owner, 'dividendPanel',
        () => readEpoch === app.startupReadEpoch && getMode() === 'estimated')) return;
      if (reuse && !forceRefresh && !fullScan && state.dividendData && state.dividendDataOwner === owner && state.dividendDataEpoch === app.startupReadEpoch) {
        window.renderDividends(state.dividendData);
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
        window.WealthHomePreview?.write(key, owner, {at:Date.now(), response:res});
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
        console.error("배당 정보를 불러오지 못했습니다.", err);
        if (forceRefresh || fullScan) throw err;
      }
    }

    return loadDividends;
  }

  window.WealthEstimatedDividendLoader = Object.freeze({create});
})();
