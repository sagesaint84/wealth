/* General stock records presentation. Original records and cross-screen state stay caller-owned. */
(() => {
  'use strict';
  function create({ $, window, money, number, signClass, html }) {
  const { filterRecordsByPeriod, buildPreviousRecordMap } = window.WealthStockRecordsModel;

function render(records, currentRecordPeriod, currentRecordView) {
  const rawList = [...records].sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
  const previousByRecord = buildPreviousRecordMap(rawList);
  const filtered = filterRecordsByPeriod(rawList, currentRecordPeriod);
  const unifiedStock = window.WealthUnifiedTimeseries?.renderStock;
  const useUnifiedStock = typeof unifiedStock === 'function' && $("#assetChart") && $("#recordPeriodTabs");
  const wrap = useUnifiedStock ? null : $("#assetChart");

  if (!filtered.length) {
    if (wrap) window.WealthOperationFeedback.renderEmpty(wrap, '선택한 기간의 주식기록이 없습니다.', { markState: false });
    $("#assetRecordList") && ($("#assetRecordList").innerHTML = "");
    $("#recordCount") && ($("#recordCount").textContent = "0개 기록");
    if (useUnifiedStock) unifiedStock();
    const chart = $("#assetChart");
    if (chart && !chart.querySelector('.wealth-record-empty-action')) {
      const action = document.createElement('button');
      action.type = 'button';
      action.className = 'button secondary compact wealth-record-empty-action';
      action.textContent = '주식기록 추가';
      action.addEventListener('click', () => $("#addRecordButton")?.click());
      chart.append(action);
    }
    return;
  }

  // The chart follows the selected period; the detail list keeps all saved
  // records for the selected owner available for review and editing.
  $("#recordCount") && ($("#recordCount").textContent = `${number(rawList.length, 0)}개 기록`);

  const descRecords = [...rawList].reverse();
  const listEl = $("#assetRecordList");
  if (listEl) {
    listEl.innerHTML = descRecords.map((item) => {
      const previous = previousByRecord.get(item);
      const recordChange = previous ? Number(item.total_value_krw || 0) - Number(previous.total_value_krw || 0) : null;
      const recordChangeClass = recordChange == null || recordChange === 0 ? 'record-change-neutral' : signClass(recordChange);
      const recordChangeText = recordChange == null ? '이전 기록 없음' : `${recordChange > 0 ? '+' : ''}${money(recordChange)}`;
      return `
      <div class="record-row wealth-compact-record" title="${html(item.memo || '')}">
        <div class="record-row-head">
          <time datetime="${html(item.date)}">${html(item.date)}</time>
          <strong>${money(item.total_value_krw)}</strong>
        </div>
        <div class="wealth-compact-record-footer">
          <b class="${recordChangeClass}" title="직전 기록 대비">${recordChangeText}</b>
          <div class="record-row-actions">
            <button class="button secondary tiny" data-record-edit="${item.id}" type="button">수정</button>
            <button class="button text danger tiny" data-record-delete="${item.id}" type="button">삭제</button>
          </div>
        </div>
      </div>
    `;
    }).join("");
  }
  if (useUnifiedStock) unifiedStock();
}

    return Object.freeze({ render });
  }
  window.WealthStockRecordsView = Object.freeze({ create });
})();
