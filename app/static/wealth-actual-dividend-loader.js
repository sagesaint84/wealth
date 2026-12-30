(() => {
  'use strict';

  function create({app, getYear, getMode, beginIncomeRead, isCurrentIncomeRead,
    preparedActualDividendResponse, setData, renderActualDividends, updateDividendYearOptions}) {
    function restore(owner = app.currentOwner, year = getYear()) {
      if (getMode() !== 'actual') return;
      const preview = window.WealthHomePreview?.read(`actual-income:${year || ''}`, owner);
      if (!preview?.response) return;
      setData(preview.response);
      renderActualDividends(preview.response);
    }
    window.WealthSavedViews?.register('dividendPanel', () => restore());

    async function loadActualDividends(owner = app.currentOwner, year = getYear(), preparedDividend = null) {
      if (getMode() !== 'actual') return;
      const generation = beginIncomeRead(loadActualDividends, 'dividendPanel');
      if (generation === null) return;
      loadActualDividends.generation = generation;
      const key = `actual-income:${year || ''}`;
      const preview = window.WealthHomePreview?.read(key, owner);
      if (preview?.response) {
        setData(preview.response);
        renderActualDividends(preview.response);
      }
      try {
        const res = preparedActualDividendResponse(preparedDividend, owner, year)
          ?? await app.api(`/api/actual-dividends?owner=${encodeURIComponent(owner)}&year=${encodeURIComponent(year || '')}&include_tax_evidence=false`);
        if (!isCurrentIncomeRead(loadActualDividends, generation, owner, 'dividendPanel',
          () => year === getYear() && getMode() === 'actual')) return;
        setData(res);
        window.WealthHomePreview?.write(key, owner, {at:Date.now(), response:res});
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
