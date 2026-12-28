(() => {
  'use strict';

  function create({app, getYear, getMode, beginIncomeRead, isCurrentIncomeRead,
    preparedActualDividendResponse, setData, renderActualDividends, updateDividendYearOptions}) {
    async function loadActualDividends(owner = app.currentOwner, year = getYear(), preparedDividend = null) {
      if (getMode() !== 'actual') return;
      const generation = beginIncomeRead(loadActualDividends, 'dividendPanel');
      if (generation === null) return;
      loadActualDividends.generation = generation;
      try {
        const res = preparedActualDividendResponse(preparedDividend, owner, year)
          ?? await app.api(`/api/actual-dividends?owner=${encodeURIComponent(owner)}&year=${encodeURIComponent(year || '')}&include_tax_evidence=false`);
        if (!isCurrentIncomeRead(loadActualDividends, generation, owner, 'dividendPanel',
          () => year === getYear() && getMode() === 'actual')) return;
        setData(res);
        if (getMode() === 'actual') {
          renderActualDividends(res);
        }
        updateDividendYearOptions(res?.available_years || []);
      } catch (err) {
        console.error("실제 배당 정보를 불러오지 못했습니다.", err);
      }
    }

    return loadActualDividends;
  }

  window.WealthActualDividendLoader = Object.freeze({create});
})();
