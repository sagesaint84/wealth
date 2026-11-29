(() => {
  'use strict';

  function create({ period, brokerMatches, brokerChoicesFromRecords, ensureBrokerSelect, syncBrokerOptions }) {
    const text = period.text;

    let selectedBroker = 'all';
    let latestRawPnlData = null;
    let applyingBrokerView = false;

    function finitePnlKrw(record) {
      const raw = record?.pnl_krw;
      if (raw === null || raw === undefined || raw === '') return null;
      const value = Number(raw);
      return Number.isFinite(value) ? value : null;
    }

    function summarizeRows(records) {
      if (typeof summarizeRealizedPnlRows === 'function') return summarizeRealizedPnlRows(records);
      let totalPnlKrw = 0;
      let convertedRecordCount = 0;
      let unconvertedRecordCount = 0;
      let winCount = 0;
      let lossCount = 0;
      records.forEach((record) => {
        const value = finitePnlKrw(record);
        if (value === null) {
          unconvertedRecordCount += 1;
          return;
        }
        convertedRecordCount += 1;
        totalPnlKrw += value;
        if (value > 0) winCount += 1;
        else if (value < 0) lossCount += 1;
      });
      const classified = winCount + lossCount;
      return {
        totalPnlKrw,
        convertedRecordCount,
        unconvertedRecordCount,
        recordCount: records.length,
        winCount,
        lossCount,
        winRate: classified ? (winCount / classified) * 100 : 0,
        summaryComplete: unconvertedRecordCount === 0,
      };
    }

    function buildBucket(records, key, value) {
      const scope = key === 'month'
        ? { year: 'all', month: value }
        : { year: String(value), month: null };
      const items = period.filterRecords(records, scope)
        .sort((a, b) => text(b?.date).localeCompare(text(a?.date)));

      let total = 0;
      let wins = 0;
      let losses = 0;
      let converted = 0;
      let unconverted = 0;
      items.forEach((record) => {
        const amount = finitePnlKrw(record);
        if (amount === null) {
          unconverted += 1;
          return;
        }
        converted += 1;
        total += amount;
        if (amount > 0) wins += amount;
        else if (amount < 0) losses += amount;
      });

      return {
        [key]: value,
        total_krw: Math.round(total),
        win_krw: Math.round(wins),
        loss_krw: Math.round(losses),
        converted_record_count: converted,
        unconverted_record_count: unconverted,
        summary_complete: unconverted === 0,
        items,
      };
    }

    function buildBrokerFilteredData(rawData) {
      if (!rawData || selectedBroker === 'all') return rawData;
      const sourceRecords = Array.isArray(rawData.records) ? rawData.records : [];
      const records = sourceRecords.filter((record) => brokerMatches(record, selectedBroker));
      const summary = summarizeRows(records);
      const availableYears = Array.isArray(rawData.available_years) ? rawData.available_years : [];

      let totalWin = 0;
      let totalLoss = 0;
      records.forEach((record) => {
        const value = finitePnlKrw(record);
        if (value === null) return;
        if (value > 0) totalWin += value;
        else if (value < 0) totalLoss += value;
      });

      return {
        ...rawData,
        total_pnl_krw: Math.round(summary.totalPnlKrw || 0),
        total_win_krw: Math.round(totalWin),
        total_loss_krw: Math.round(totalLoss),
        win_count: summary.winCount || 0,
        loss_count: summary.lossCount || 0,
        win_rate: summary.winRate || 0,
        record_count: records.length,
        converted_record_count: summary.convertedRecordCount || 0,
        unconverted_record_count: summary.unconvertedRecordCount || 0,
        win_loss_record_count: (summary.winCount || 0) + (summary.lossCount || 0),
        summary_complete: Boolean(summary.summaryComplete),
        monthly_schedule: Array.from({ length: 12 }, (_, idx) => buildBucket(records, 'month', idx + 1)),
        yearly_schedule: availableYears
          .map(String)
          .sort()
          .map((availableYear) => buildBucket(records, 'year', availableYear)),
        records,
        __broker_filtered_view: true,
      };
    }

    function brokerChoices(rawData) {
      return brokerChoicesFromRecords(rawData?.records || []);
    }

    function ensureBrokerFilter(rawData = latestRawPnlData) {
      const select = ensureBrokerSelect('pnlYearSelect', 'pnlBrokerFilter', '실현손익 증권사 선택', (value) => {
        selectedBroker = value;
        applyBrokerFilter();
      });
      if (!select) return null;

      const choices = brokerChoices(rawData);
      selectedBroker = syncBrokerOptions(select, choices, selectedBroker);
      return select;
    }

    const originalRenderRealizedPnl = typeof renderRealizedPnl === 'function' ? renderRealizedPnl : null;

    function renderBrokerView(rawData) {
      if (!originalRenderRealizedPnl || !rawData) return;
      const view = buildBrokerFilteredData(rawData);
      if (typeof pnlData !== 'undefined') pnlData = view;
      applyingBrokerView = true;
      try {
        originalRenderRealizedPnl(view);
      } finally {
        applyingBrokerView = false;
      }
      ensureBrokerFilter(rawData);
    }

    function applyBrokerFilter() {
      const rawData = latestRawPnlData || (typeof pnlData !== 'undefined' ? pnlData : null);
      if (!rawData) return;
      renderBrokerView(rawData.__broker_filtered_view ? latestRawPnlData : rawData);
    }

    function pnlClearErrorMessage(result) {
      const detail = result?.detail;
      const code = detail && typeof detail === 'object' ? text(detail.code) : '';
      if (code === 'PNL_RECORDS_LINKED_TO_IPO') {
        return '공모주 매도에 연결된 실현손익이 있어 일괄삭제하지 않았습니다. 공모주 매도 연결을 먼저 해제해 주세요.';
      }
      if (typeof detail === 'string' && detail.trim()) return detail.trim();
      if (detail && typeof detail === 'object' && typeof detail.message === 'string' && detail.message.trim()) {
        return detail.message.trim();
      }
      if (typeof result?.message === 'string' && result.message.trim()) return result.message.trim();
      return '실현손익 일괄삭제 요청을 처리하지 못했습니다.';
    }

    function clearPnlRequestUrl() {
      if (selectedBroker === 'all') return '/api/realized-pnl/clear';
      return `/api/realized-pnl/clear?broker=${encodeURIComponent(selectedBroker)}`;
    }

    function clearAllPnlConfirmationMessage() {
      if (selectedBroker === 'all') {
        return '정말로 모든 매도 실현손익 기록을 일괄 삭제하시겠습니까?\n삭제된 내역은 복구할 수 없습니다.';
      }
      const broker = selectedBroker === '__unassigned__' ? '증권사 미지정' : selectedBroker;
      return `${broker} 실현손익만 일괄 삭제하시겠습니까?\n다른 증권사의 실현손익은 유지됩니다. 삭제된 내역은 복구할 수 없습니다.`;
    }

    async function handleClearAllPnl(event) {
      const button = event.target?.closest?.('#clearAllPnlBtn');
      if (!button) return;

      // Intercept before wealth.js's generic handler. FastAPI returns structured
      // detail objects for referential-integrity blocks; passing that object to
      // Error() rendered the unhelpful string "[object Object]".
      event.preventDefault();
      event.stopImmediatePropagation();

      if (!window.confirm(clearAllPnlConfirmationMessage())) return;

      button.disabled = true;
      try {
        const response = await fetch(clearPnlRequestUrl(), {
          method: 'POST',
          credentials: 'include',
        });
        if (response.status === 401) {
          window.location.href = '/login';
          return;
        }
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(pnlClearErrorMessage(result));
        if (typeof toast === 'function') toast(result.message || '실현손익 기록이 삭제되었습니다.');
        invalidateStartupReads();
        await incomeFeature.actions.refreshClearedIncome('pnl');
      } catch (error) {
        if (typeof toast === 'function') {
          toast(error?.message || '실현손익 일괄삭제 중 오류가 발생했습니다.', true);
        }
      } finally {
        button.disabled = false;
      }
    }

    function replaceRenderer() {
      if (originalRenderRealizedPnl) {
        window.renderRealizedPnl = function wealthRenderRealizedPnlWithBroker(data) {
          if (!applyingBrokerView && data && !data.__broker_filtered_view) latestRawPnlData = data;
          const rawData = latestRawPnlData || data;
          renderBrokerView(rawData);
        };
      }
    }

    function bindBulkClear() {
      document.addEventListener('click', handleClearAllPnl, true);
    }

    function restoreBrokerFilter() {
      const data = latestRawPnlData || (typeof pnlData !== 'undefined' ? pnlData : null);
      ensureBrokerFilter(data);
    }

    function installBrokerFilter() {
      const pnl = typeof pnlData !== 'undefined' ? pnlData : null;
      if (pnl && !pnl.__broker_filtered_view) latestRawPnlData = pnl;
      ensureBrokerFilter(latestRawPnlData || pnl);
    }

    return {
      replaceRenderer, bindBulkClear, restoreBrokerFilter, installBrokerFilter,
      buildBrokerFilteredData, brokerChoices, pnlClearErrorMessage,
      clearPnlRequestUrl, clearAllPnlConfirmationMessage,
    };
  }

  window.WealthRealizedPnlBrokerFilter = Object.freeze({ create });
})();
