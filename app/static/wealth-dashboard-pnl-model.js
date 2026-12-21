(() => {
  'use strict';
  function finiteRealizedPnlNumber(value) {
    if (value === null || value === undefined || value === '') return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }

  function summarizeRealizedPnlRows(records) {
    const rows = Array.isArray(records) ? records : [];
    let totalPnlKrw = 0;
    let convertedRecordCount = 0;
    let unconvertedRecordCount = 0;
    let winCount = 0;
    let lossCount = 0;
    let winPnlKrw = 0;
    let lossPnlKrw = 0;
    rows.forEach(record => {
      const pnlKrw = finiteRealizedPnlNumber(record?.pnl_krw);
      if (pnlKrw === null) unconvertedRecordCount += 1;
      else {
        totalPnlKrw += pnlKrw;
        convertedRecordCount += 1;
      }
      const nativePnl = finiteRealizedPnlNumber(record?.pnl);
      const signValue = nativePnl === null ? pnlKrw : nativePnl;
      if (signValue > 0) { winCount += 1; winPnlKrw += pnlKrw ?? 0; }
      else if (signValue < 0) { lossCount += 1; lossPnlKrw += pnlKrw ?? 0; }
    });
    const classifiedCount = winCount + lossCount;
    return {
      totalPnlKrw,
      convertedRecordCount,
      unconvertedRecordCount,
      recordCount: rows.length,
      winCount,
      lossCount,
      winPnlKrw,
      lossPnlKrw,
      winRate: classifiedCount ? (winCount / classifiedCount) * 100 : 0,
      summaryComplete: unconvertedRecordCount === 0,
    };
  }

  function buildRealizedPnlDisplaySummary(summary = {}, records = [], preferCanonical = true) {
    const rowSummary = summarizeRealizedPnlRows(records);
    const canonicalTotal = finiteRealizedPnlNumber(summary?.total_pnl_krw);
    const canonicalUnconverted = finiteRealizedPnlNumber(summary?.unconverted_record_count);
    const canonicalConverted = finiteRealizedPnlNumber(summary?.converted_record_count);
    const canonicalRecordCount = finiteRealizedPnlNumber(summary?.record_count);
    const canonicalWinRate = finiteRealizedPnlNumber(summary?.win_rate);
    const useCanonical = preferCanonical && canonicalTotal !== null;
    const unconvertedRecordCount = useCanonical && canonicalUnconverted !== null
      ? canonicalUnconverted : rowSummary.unconvertedRecordCount;
    const summaryComplete = useCanonical && typeof summary?.summary_complete === 'boolean'
      ? summary.summary_complete : unconvertedRecordCount === 0;
    return {
      totalPnlKrw: useCanonical ? canonicalTotal : rowSummary.totalPnlKrw,
      convertedRecordCount: useCanonical && canonicalConverted !== null ? canonicalConverted : rowSummary.convertedRecordCount,
      unconvertedRecordCount,
      recordCount: useCanonical && canonicalRecordCount !== null ? canonicalRecordCount : rowSummary.recordCount,
      winRate: useCanonical && canonicalWinRate !== null ? canonicalWinRate : rowSummary.winRate,
      summaryComplete,
      canonicalUsed: useCanonical,
      completenessNote: summaryComplete
        ? ''
        : (unconvertedRecordCount > 0 ? `미환산 해외 실현손익 ${unconvertedRecordCount}건 포함` : '원화 실현손익 합계 미완성'),
    };
  }

  window.WealthDashboardPnlModel = Object.freeze({finiteRealizedPnlNumber,summarizeRealizedPnlRows,buildRealizedPnlDisplaySummary});
})();
