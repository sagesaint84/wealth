(() => {
  'use strict';
  function create(app, renderInsuranceWithOwner) {
    let nationalPensionHistoryItem = null;
    let nationalPensionHistoryOriginal = [];
    let nationalPensionRowCounter = 0;
    let nationalPensionHistorySaving = false;
    const historyView = window.WealthNationalPensionHistoryView.create(app);
    const { nationalPensionHistoryMarkup } = historyView;
    function addNationalPensionHistoryRow(record = {}) {
      historyView.addRow(record, ++nationalPensionRowCounter);
    }
    function readNationalPensionHistoryRows() {
      const rows = [...document.querySelectorAll('#nationalPensionYearlyList .np-history-edit-row')].map(row => ({
        year: row.querySelector('[data-np-year]').value,
        raw: row.querySelector('[data-np-amount]').value,
      }));
      return window.WealthNationalPensionHistoryModel.parseRows(rows);
    }
    function openNationalPensionHistory(ins, { showImport = false } = {}) {
      if (!ins?.id) { app.toast('상품을 먼저 저장해 주세요.'); return; }
      if (nationalPensionHistorySaving) { app.toast('납부 이력 저장이 진행 중입니다. 잠시 후 다시 열어 주세요.'); return; }
      nationalPensionHistoryItem = ins;
      nationalPensionHistoryOriginal = structuredClone(ins.yearly_contributions || []);
      nationalPensionRowCounter = 0;
      document.getElementById('nationalPensionYearlyList').replaceChildren();
      nationalPensionHistoryOriginal.forEach(addNationalPensionHistoryRow);
      document.getElementById('nationalPensionHistoryNotice').textContent = `기존 누적납입액 ₩${app.number(ins.total_paid_amount || 0, 0)}는 이력 저장으로 변경되지 않습니다. 연금 개시일은 납부 종료일로 사용하지 않습니다.`;
      document.getElementById('nationalPensionHistoryDialog').showModal();
      window.WealthNationalPension?.open(ins);
      window.WealthPensionImport?.open(ins, { showPanel: showImport });
    }
    function hasUnsavedNationalPensionHistory() {
      return JSON.stringify(readNationalPensionHistoryRows()) !== JSON.stringify(nationalPensionHistoryOriginal);
    }

    function bindPensionHistory() {
      document.addEventListener('DOMContentLoaded', () => {
        document.getElementById('addNationalPensionYear')?.addEventListener('click', () => addNationalPensionHistoryRow());
        document.getElementById('nationalPensionHistoryForm')?.addEventListener('submit', async event => {
          event.preventDefault();
          if (nationalPensionHistorySaving) return;
          const item = nationalPensionHistoryItem;
          const notice = document.getElementById('nationalPensionHistoryNotice');
          const button = event.target.querySelector('[type=submit]');
          try {
            const records = readNationalPensionHistoryRows();
            window.WealthOperationFeedback.setButtonPending(button, true);
            nationalPensionHistorySaving = true;
            const result = await window.WealthOperationFeedback.requestJson(
              app, `/api/insurance-accounts/${encodeURIComponent(item.id)}/yearly-contributions`, 'PUT',
              { yearly_contributions: records, expected_history: nationalPensionHistoryOriginal },
            );
            // Apply only history; enriched valuation and the owner's original totals stay unchanged.
            item.yearly_contributions = result.insurance.yearly_contributions;
            item.national_pension_analysis = result.insurance.national_pension_analysis;
            renderInsuranceWithOwner(app.currentOwner);
            app.closeDialog('nationalPensionHistoryDialog'); app.toast('국민연금 납부 이력이 저장되었습니다.');
          } catch (error) { notice.textContent = error.message; app.toast(error.message, true); }
          finally {
            window.WealthOperationFeedback.setButtonPending(button, false);
            nationalPensionHistorySaving = false;
          }
        });
      });
    }

    return { nationalPensionHistoryMarkup, addNationalPensionHistoryRow, openNationalPensionHistory, readNationalPensionHistoryRows, hasUnsavedNationalPensionHistory, bindPensionHistory };
  }
  window.WealthNationalPensionHistoryController = Object.freeze({ create });

})();
