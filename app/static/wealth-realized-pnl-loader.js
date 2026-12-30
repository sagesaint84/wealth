(() => {
  'use strict';
  function create({app, state, beginIncomeRead, isCurrentIncomeRead, render, updatePnlYearOptions}) {
    async function loadRealizedPnl(owner = app.currentOwner, year = state.year, tradeType = state.tradeType) {
      const generation = beginIncomeRead(loadRealizedPnl, 'realizedPnlPanel');
      if (generation === null) return;
      loadRealizedPnl.generation = generation;
      const key = `pnl:${year || ''}:${tradeType || 'all'}`;
      const preview = window.WealthHomePreview?.read(key, owner);
      if (preview?.response) {
        state.data = preview.response;
        window.WealthDashboardDisplayPreview?.clear('realizedPnlPanel');
        render(preview.response);
      }
      try {
        const res = await app.api(`/api/realized-pnl?owner=${encodeURIComponent(owner)}&year=${encodeURIComponent(year || '')}&trade_type=${encodeURIComponent(tradeType || 'all')}`);
        if (!isCurrentIncomeRead(loadRealizedPnl, generation, owner, 'realizedPnlPanel',
          () => year === state.year && tradeType === state.tradeType)) return;
        state.data = res;
        window.WealthHomePreview?.write(key, owner, {at:Date.now(), response:res});
        window.WealthDashboardDisplayPreview?.clear('realizedPnlPanel');
        render(res);
        updatePnlYearOptions(res?.available_years || []);

        if (window.WealthRealizedPnlView.hasRealEstateRecords(res?.records, app.realEstateFeature.rawRealEstates)) {
          app.renderRealEstate(app.realEstateFeature.rawRealEstates, app.currentOwner, null);
        }
      } catch (err) {
        console.error("매도 실현손익을 불러오지 못했습니다.", err);
      }
    }

    return loadRealizedPnl;
  }
  window.WealthRealizedPnlLoader = Object.freeze({create});
})();
