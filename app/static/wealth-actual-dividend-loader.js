(() => {
  'use strict';

  function create({app, getYear, getMode, beginIncomeRead, isCurrentIncomeRead,
    preparedActualDividendResponse, setData, renderActualDividends, updateDividendYearOptions}) {
    async function loadActualDividends(owner = app.currentOwner, year = getYear(), preparedDividend = null) {
      if (getMode() !== 'actual') return;
      const generation = beginIncomeRead(loadActualDividends, 'dividendPanel');
      if (generation === null) return;
      loadActualDividends.generation = generation;
      const key = `actual-income:${year || ''}`;
      const preview = window.WealthHomePreview?.read(key, owner);
      window.WealthDashboardDisplayPreview?.showRows('dividendPanel', preview);
      try {
        const res = preparedActualDividendResponse(preparedDividend, owner, year)
          ?? await app.api(`/api/actual-dividends?owner=${encodeURIComponent(owner)}&year=${encodeURIComponent(year || '')}&include_tax_evidence=false`);
        if (!isCurrentIncomeRead(loadActualDividends, generation, owner, 'dividendPanel',
          () => year === getYear() && getMode() === 'actual')) return;
        setData(res);
        window.WealthHomePreview?.write(key, owner, {at:Date.now(), data:window.WealthDashboardDisplayPreview.projectRows(res.records)});
        window.WealthDashboardDisplayPreview?.clear('dividendPanel');
        if (getMode() === 'actual') {
          renderActualDividends(res);
        }
        updateDividendYearOptions(res?.available_years || []);
      } catch (err) {
        if (isCurrentIncomeRead(loadActualDividends, generation, owner, 'dividendPanel', () => year === getYear() && getMode() === 'actual'))
          window.WealthDashboardDisplayPreview?.showRows('dividendPanel', preview, 'error');
        console.error("실제 배당 정보를 불러오지 못했습니다.", err);
      }
    }

    return loadActualDividends;
  }

  window.WealthActualDividendLoader = Object.freeze({create});
})();
