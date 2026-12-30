(() => {
  'use strict';

  function create({
    period, brokerMatches, brokerChoicesFromRecords, ensureBrokerSelect, syncBrokerOptions,
    compareRecordDatesNewestFirst, filterNewestRecords,
  }) {
    const text = period.text;

    let selectedDividendBroker = 'all';
    let latestRawDividendData = null;
    let dividendRequestSequence = 0;

    function restoreSavedDividend() {
      if (!isActualDividendActive()) return;
      const owner = typeof currentOwner !== 'undefined' ? currentOwner : '모두';
      const preview = window.WealthHomePreview?.read('actual-income-raw', owner);
      if (!Array.isArray(preview?.response?.records)) return;
      latestRawDividendData = preview.response;
      renderDividendView();
    }

    function syncDividendAnnualLabel() {
      const label = document.getElementById('dividendCurrentMonthText');
      const picker = document.getElementById('dividendMonthPicker');
      if (label && typeof selectedDividendYear !== 'undefined') {
        label.textContent = period.scopeLabel(selectedDividendYear, null);
      }
      if (picker) picker.value = '';
    }

    function clearDividendMonthForYearSelection() {
      const activeBucket = Boolean(window.WealthUnifiedTimeseries?.getDetail('dividend'));
      window.WealthUnifiedTimeseries?.clearDetail('dividend', {render:false});
      if (typeof selectedDividendMonth === 'undefined' || (selectedDividendMonth === null && !activeBucket)) return;
      selectedDividendMonth = null;
      if (typeof syncDividendMonthNavUI === 'function') syncDividendMonthNavUI();

      if (typeof currentDividendMode !== 'undefined' && currentDividendMode === 'actual') {
        if (typeof actualDividendData !== 'undefined' && actualDividendData && typeof renderActualDividends === 'function') {
          renderActualDividends(actualDividendData);
        }
        syncDividendAnnualLabel();
        return;
      }
      if (typeof dividendData !== 'undefined' && dividendData && typeof renderDividends === 'function') {
        renderDividends(dividendData);
      }
      syncDividendAnnualLabel();
    }

    function allDividendIncomeRecords(rawData) {
      return [
        ...(Array.isArray(rawData?.records) ? rawData.records : []),
        ...(Array.isArray(rawData?.interest_records) ? rawData.interest_records : []),
      ];
    }

    function dividendAvailableYears(rawData) {
      const fallbackYear = typeof selectedDividendYear !== 'undefined' ? selectedDividendYear : null;
      return period.availableYears(allDividendIncomeRecords(rawData), { fallbackYear });
    }

    function dividendBrokerChoices(rawData, year = (typeof selectedDividendYear !== 'undefined' ? selectedDividendYear : 'all')) {
      const scoped = period.filterRecords(allDividendIncomeRecords(rawData), { year, month: null });
      return brokerChoicesFromRecords(scoped);
    }

    function dividendAmountKrw(record) {
      const value = Number(record?.amount_krw);
      return Number.isFinite(value) ? value : 0;
    }

    function dividendRecordMatches(record, year, broker) {
      return period.matchesPeriod(record, { year, month: null })
        && (broker === 'all' || brokerMatches(record, broker));
    }

    function buildDividendMonthBucket(records, month) {
      const items = filterNewestRecords(records, { year: 'all', month });
      return {
        month,
        total_krw: Math.round(items.reduce((sum, record) => sum + dividendAmountKrw(record), 0)),
        items,
      };
    }

    function buildDividendYearBucket(records, year) {
      const items = filterNewestRecords(records, { year, month: null });
      return {
        year: String(year),
        total_krw: Math.round(items.reduce((sum, record) => sum + dividendAmountKrw(record), 0)),
        items,
      };
    }

    function buildDividendFilteredData(rawData, year, broker = selectedDividendBroker) {
      if (!rawData) return rawData;
      const selectedYear = period.normalizeYear(year, 'all');
      const availableYears = dividendAvailableYears(rawData);
      const allDividends = Array.isArray(rawData.records) ? rawData.records : [];
      const allInterest = Array.isArray(rawData.interest_records) ? rawData.interest_records : [];
      const brokerScopedDividends = broker === 'all'
        ? allDividends
        : allDividends.filter((record) => brokerMatches(record, broker));
      const records = allDividends
        .filter((record) => dividendRecordMatches(record, selectedYear, broker))
        .sort(compareRecordDatesNewestFirst);
      const interestRecords = allInterest
        .filter((record) => dividendRecordMatches(record, selectedYear, broker))
        .sort(compareRecordDatesNewestFirst);
      const totalDividend = records.reduce((sum, record) => sum + dividendAmountKrw(record), 0);
      const totalInterest = interestRecords.reduce((sum, record) => sum + dividendAmountKrw(record), 0);
      const payingCodes = new Set(records.map((record) => text(record?.code)).filter(Boolean));

      return {
        ...rawData,
        year: String(selectedYear),
        available_years: availableYears,
        total_actual_dividend_krw: Math.round(totalDividend),
        monthly_avg_dividend_krw: Math.round(totalDividend / 12),
        record_count: records.length,
        paying_stock_count: payingCodes.size,
        monthly_schedule: Array.from({ length: 12 }, (_, idx) => buildDividendMonthBucket(records, idx + 1)),
        yearly_schedule: [...availableYears]
          .sort()
          .map((availableYear) => buildDividendYearBucket(brokerScopedDividends, availableYear)),
        records,
        total_actual_interest_krw: Math.round(totalInterest),
        interest_record_count: interestRecords.length,
        interest_records: interestRecords,
        __dividend_filtered_view: true,
      };
    }

    function ensureDividendBrokerFilter(rawData = latestRawDividendData) {
      const select = ensureBrokerSelect('dividendYearSelect', 'dividendBrokerFilter', '배당·이자 증권사 선택', (value) => {
        selectedDividendBroker = value;
        renderDividendView();
      });
      if (!select) return null;

      const activeYear = typeof selectedDividendYear !== 'undefined' ? selectedDividendYear : 'all';
      const choices = dividendBrokerChoices(rawData, activeYear);
      selectedDividendBroker = syncBrokerOptions(select, choices, selectedDividendBroker);
      return select;
    }

    function renderDividendView() {
      if (!latestRawDividendData) return;
      ensureDividendBrokerFilter(latestRawDividendData);
      const year = typeof selectedDividendYear !== 'undefined' ? selectedDividendYear : 'all';
      const view = buildDividendFilteredData(latestRawDividendData, year, selectedDividendBroker);
      if (typeof actualDividendData !== 'undefined') actualDividendData = view;
      if (typeof currentDividendMode !== 'undefined' && currentDividendMode === 'actual' && typeof renderActualDividends === 'function') {
        renderActualDividends(view);
      }
      if (typeof updateDividendYearOptions === 'function') updateDividendYearOptions(view?.available_years || []);
      if (typeof selectedDividendMonth !== 'undefined' && selectedDividendMonth === null) syncDividendAnnualLabel();
      ensureDividendBrokerFilter(latestRawDividendData);
    }

    function isActualDividendActive() {
      return (typeof currentDividendMode === 'undefined' || currentDividendMode === 'actual')
        && (globalThis.WealthStartup
          ? globalThis.WealthStartup.visible('dividendPanel')
          : !!document.getElementById('dividendPanel')?.getClientRects().length);
    }

    async function loadActualDividendScope(owner, year, preparedDividend = null) {
      if (!isActualDividendActive()) return;
      const requestSequence = ++dividendRequestSequence;
      const activeOwner = owner ?? (typeof currentOwner !== 'undefined' ? currentOwner : '모두');
      const activeYear = year ?? (typeof selectedDividendYear !== 'undefined' ? selectedDividendYear : 'all');
      restoreSavedDividend();
      try {
        const preparedResponse = typeof preparedActualDividendResponse === 'function'
          ? preparedActualDividendResponse(preparedDividend, activeOwner, activeYear) : null;
        const rawData = preparedResponse
          ?? await api(`/api/actual-dividends?owner=${encodeURIComponent(activeOwner)}&year=all&include_tax_evidence=false`);
        if (requestSequence !== dividendRequestSequence || !isActualDividendActive()
            || (typeof currentOwner !== 'undefined' && activeOwner !== currentOwner)
            || (typeof selectedDividendYear !== 'undefined' && activeYear !== selectedDividendYear)) return;
        latestRawDividendData = rawData;
        window.WealthHomePreview?.write('actual-income-raw', activeOwner, {at:Date.now(), response:rawData});
        ensureDividendBrokerFilter(rawData);
        const view = buildDividendFilteredData(rawData, activeYear, selectedDividendBroker);
        if (typeof actualDividendData !== 'undefined') actualDividendData = view;
        if (typeof currentDividendMode !== 'undefined' && currentDividendMode === 'actual' && typeof renderActualDividends === 'function') {
          renderActualDividends(view);
        }
        if (typeof updateDividendYearOptions === 'function') updateDividendYearOptions(view?.available_years || []);
        if (typeof selectedDividendMonth !== 'undefined' && selectedDividendMonth === null) syncDividendAnnualLabel();
        return view;
      } catch (err) {
        console.error('실제 배당·이자 정보를 불러오지 못했습니다.', err);
        return undefined;
      }
    }

    function replaceLoader() {
      if (typeof loadActualDividends === 'function') window.loadActualDividends = loadActualDividendScope;
      window.WealthSavedViews?.register('dividendPanel', restoreSavedDividend);
    }

    function bindYearSelection() {
      document.addEventListener('pointerdown', (event) => {
        if (event.target?.id === 'dividendYearSelect') clearDividendMonthForYearSelection();
      }, true);

      document.addEventListener('keydown', (event) => {
        if (event.target?.id !== 'dividendYearSelect') return;
        if (event.key === 'Enter' || event.key === ' ') clearDividendMonthForYearSelection();
      }, true);
    }

    function catchUpActiveView() {
      // A late-installed filter catches up only with an already active actual
      // dividend screen. Hidden tabs are loaded by the normal navigation path.
      if (isActualDividendActive() && typeof api === 'function' && typeof loadActualDividends === 'function') {
        const owner = typeof currentOwner !== 'undefined' ? currentOwner : '모두';
        const year = typeof selectedDividendYear !== 'undefined' ? selectedDividendYear : 'all';
        void window.loadActualDividends(owner, year);
      }
    }

    return {
      replaceLoader, bindYearSelection, catchUpActiveView, ensureDividendBrokerFilter,
      buildDividendFilteredData, dividendAvailableYears, dividendBrokerChoices,
      clearDividendMonthForYearSelection, syncDividendAnnualLabel,
    };
  }

  window.WealthDividendPeriodBrokerFilter = Object.freeze({ create });
})();
