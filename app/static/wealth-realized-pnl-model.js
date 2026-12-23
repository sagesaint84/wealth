(() => {
  'use strict';
  function selectRecords(data, selectedPnlYear, selectedPnlMonth, scope) {
      const allRecords = data.records || [];
      const records = allRecords.filter(window.WealthRealizedPnlView.isStockPnlRecord);

      const isAllYears = (selectedPnlYear === "all" || selectedPnlYear === "전체");
      let filteredRecords = scope ? records.filter(r=>window.WealthDateScope.contains(scope,r.date)) : records;
      if (!scope && !isAllYears && selectedPnlMonth && selectedPnlMonth >= 1 && selectedPnlMonth <= 12) {
        const mStr = String(selectedPnlMonth).padStart(2, '0');
        filteredRecords = records.filter(r => {
          const clean = String(r.date || '').replaceAll('-', '');
          const rYear = clean.slice(0, 4);
          const rMonth = clean.slice(4, 6);
          if (selectedPnlYear) return rYear === String(selectedPnlYear) && rMonth === mStr;
          return rMonth === mStr;
        });
      }

      return {filteredRecords, isAllYears};
  }
  function summarize(app, data, filteredRecords, isAllYears, scope) {
      const useFullSummary = isAllYears && !scope;
      const pnlView = app.buildRealizedPnlDisplaySummary(data, filteredRecords, useFullSummary);
      const totalPnl = pnlView.totalPnlKrw;
      const scopedSummary = window.WealthDashboardOwnerModel.summarizeRealizedPnlRows(filteredRecords);
      const totalWin = useFullSummary ? Number(data.total_win_krw || 0) : scopedSummary.winPnlKrw;
      const winCount = useFullSummary ? Number(data.win_count || 0) : scopedSummary.winCount;
      const totalLoss = useFullSummary ? Number(data.total_loss_krw || 0) : scopedSummary.lossPnlKrw;
      const lossCount = useFullSummary ? Number(data.loss_count || 0) : scopedSummary.lossCount;
      const classifiedCount = winCount + lossCount;
      const winRate = useFullSummary ? Number(data.win_rate || 0) : (classifiedCount ? (winCount / classifiedCount * 100) : 0);
      const recordCount = filteredRecords.length;

      return {totalPnl, recordCount, completenessNote: pnlView.completenessNote,
        totalWin, winCount, totalLoss, lossCount, winRate};
  }
  window.WealthRealizedPnlModel = {selectRecords, summarize};
})();
