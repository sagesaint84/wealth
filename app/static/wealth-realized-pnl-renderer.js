(() => {
  'use strict';
  function create({app, state, syncPnlMonthNavUI, syncPnlYearSelect, sortIncomeDetailRows,
    formatOptionalRealizedPnlValue, formatOptionalTossWtsFxDisplay}) {
    function renderRealizedPnl(data) {
      globalThis.WealthStartup?.count('render');
      if (!data) return;
      syncPnlMonthNavUI();

      const scope = window.WealthDateScope?.get('pnl');
      const {filteredRecords, isAllYears} = window.WealthRealizedPnlModel.selectRecords(
        data, state.year, state.month, scope
      );
      state.scoped = filteredRecords;
      const summary = window.WealthRealizedPnlModel.summarize(app, data, filteredRecords, isAllYears, scope);

      // 1. 4대 요약 카드
      window.WealthRealizedPnlView.renderSummary({ $: app.$, money: app.money, number: app.number, ...summary });

      const chart = window.WealthRealizedPnlView.buildLegacyChart(data, isAllYears, state.month, app.money);
      const {w,h,pad,zeroY,bars} = chart;

      const chartWrap = app.$("#pnlBarChartWrap");
      if (chartWrap && !window.WealthUnifiedTimeseries?.renderPnl) {
        window.WealthRealizedPnlView.renderLegacyChart(chartWrap, { w, h, pad, zeroY, bars });
      }

      renderPnlMonthlyDetail(state.month, window.WealthUnifiedTimeseries?.getDetail('pnl') || null);
    }

    function renderPnlMonthlyDetail(month = null, bucketDetail = null) {
      const scope = window.WealthDateScope?.get('pnl');
      if (scope) bucketDetail = {items:[...state.scoped], key:scope.from, mode:'1D', scopeLabel:window.WealthDateScope.label(scope)};
      if (bucketDetail) month = bucketDetail.key;
      const container = app.$("#pnlMonthlyDetail");
      if (!container || (!state.data && !bucketDetail)) return;
      syncPnlYearSelect(bucketDetail);

      const allRecords = bucketDetail?.items || state.data.records || [];
      const records = allRecords.filter(window.WealthRealizedPnlView.isStockPnlRecord);
      let title = "전체 매도 실현손익 내역";
      let items = [];

      if (bucketDetail) {
        items = [...records];
        const itemSummary = app.buildRealizedPnlDisplaySummary({}, items, false);
        const period = bucketDetail.scopeLabel || (bucketDetail.key ? window.WealthUnifiedTimeseries.bucketHeading(bucketDetail.key, bucketDetail.mode) : '전체');
        title = `📅 ${period} 매도 실현손익 내역 (${window.WealthFormat.formatRecordCount(items.length)} · 합계 ${itemSummary.totalPnlKrw > 0 ? '+' : ''}${app.money(itemSummary.totalPnlKrw)}${itemSummary.completenessNote ? ` · ${itemSummary.completenessNote}` : ''})`;
      } else if (month && month >= 1 && month <= 12) {
        const monthStr = String(month).padStart(2, '0');
        items = records.filter(r => {
          const clean = String(r.date || '').replaceAll('-', '');
          const rYear = clean.slice(0, 4);
          const rMonth = clean.slice(4, 6);
          if (state.year && state.year !== 'all') {
            return rYear === String(state.year) && rMonth === monthStr;
          }
          return rMonth === monthStr;
        });
        const itemSummary = app.buildRealizedPnlDisplaySummary({}, items, false);
        const yrPrefix = (state.year && state.year !== 'all') ? `${state.year}년 ` : '';
        title = `📅 ${yrPrefix}${month}월 매도 실현손익 내역 (${window.WealthFormat.formatRecordCount(items.length)} · 합계 ${itemSummary.totalPnlKrw > 0 ? '+' : ''}${app.money(itemSummary.totalPnlKrw)}${itemSummary.completenessNote ? ` · ${itemSummary.completenessNote}` : ''})`;
      } else {
        items = [...records];
        const itemSummary = app.buildRealizedPnlDisplaySummary({}, items, false);
        title = `📅 전체 매도 실현손익 내역 (${window.WealthFormat.formatRecordCount(items.length)} · 총합 ${itemSummary.totalPnlKrw > 0 ? '+' : ''}${app.money(itemSummary.totalPnlKrw)}${itemSummary.completenessNote ? ` · ${itemSummary.completenessNote}` : ''})`;
      }



      sortIncomeDetailRows(items, state.sortField, state.sortOrder, (a, b, ascending) => {
        if (state.sortField === 'is_ipo') {
          const valA = a.is_ipo ? '1' : (a.asset_type === 'real_estate' ? '2' : '0');
          const valB = b.is_ipo ? '1' : (b.asset_type === 'real_estate' ? '2' : '0');
          return ascending ? valA.localeCompare(valB) : valB.localeCompare(valA);
        }
        if (state.sortField === 'pnl') {
          const valA = Number(a.pnl || 0);
          const valB = Number(b.pnl || 0);
          return ascending ? valA - valB : valB - valA;
        }
        if (state.sortField === 'pnl_krw') {
          const valA = app.finiteRealizedPnlNumber(a.pnl_krw);
          const valB = app.finiteRealizedPnlNumber(b.pnl_krw);
          if (valA === null || valB === null) {
            if (valA === valB) return 0;
            return valA === null ? 1 : -1;
          }
          return ascending ? valA - valB : valB - valA;
        }
        return 0;
      });

      window.WealthRealizedPnlView.renderMonthlyDetail({
        container, title, items, month, hasBucketDetail: Boolean(bucketDetail),
        currentPnlSortField: state.sortField, currentPnlSortOrder: state.sortOrder, html: app.html, money: app.money, number: app.number,
        finiteRealizedPnlNumber: app.finiteRealizedPnlNumber, formatOptionalRealizedPnlValue, formatOptionalTossWtsFxDisplay,
      });
    }




    return Object.freeze({renderRealizedPnl, renderPnlMonthlyDetail});
  }
  window.WealthRealizedPnlRenderer = Object.freeze({create});
})();
