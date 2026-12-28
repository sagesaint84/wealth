(() => {
  'use strict';
  function create({app, state, loadRealizedPnl, clearIncomeRecords, captureIncomeRecordScroll,
    bindIncomeImport, bindRecordInputs}) {
    function openPnlImport() {
      const dlg = document.getElementById("pnlImportDialog");
      if (dlg) dlg.showModal();
    }

    function clearPnl() {
      clearIncomeRecords('pnl', {
        confirmMessage: "정말로 모든 매도 실현손익 기록을 일괄 삭제하시겠습니까?\n삭제된 내역은 복구할 수 없습니다.",
        buttonSelector: "#clearAllPnlBtn",
        endpoint: "/api/realized-pnl/clear",
      });
    }

    function editPnl(editPnlBtn) {
      const rId = editPnlBtn.dataset.id;
      const rec = (window.WealthUnifiedTimeseries?.getDetail('pnl')?.items || state.data?.records || []).find(r => r.id === rId);
      if (rec) window.openPnlRecordDialog(rec);
    }

    async function deletePnl(delPnlBtn) {
      const rId = delPnlBtn.dataset.id;
      const rec = (window.WealthUnifiedTimeseries?.getDetail('pnl')?.items || state.data?.records || []).find(r => r.id === rId);
      const label = rec ? `${rec.date} ${rec.name} (${app.money(rec.pnl_krw)})` : '손익 기록';
      let restoreScroll;
      await window.WealthOperationFeedback.confirmAndDelete(app, {
        confirmMessage: `'${label}' 매도 실현손익 내역을 삭제할까요?`,
        request: () => {
          restoreScroll = captureIncomeRecordScroll("#pnlMonthlyDetail .detail-table-wrap");
          return app.api(`/api/realized-pnl/${rId}`, { method: 'DELETE' });
        },
        successMessage: res => res.message || '삭제되었습니다.',
        errorFallback: null,
        afterSuccess: async () => {
          await loadRealizedPnl(app.currentOwner, state.year, state.tradeType);
          app.renderRealEstateWithOwner(app.currentOwner);
          await app.updateOverviewCardsAllTime(app.currentOwner);
          restoreScroll();
        },
      });
    }

    function bindPnlRecordForms() {
      bindRecordInputs();
      // 실현손익 파일 가져오기 폼 이벤트
      bindIncomeImport({
        formId: "pnlImportForm",
        inputId: "pnlImportFileInput",
        endpoint: "/api/import-realized-pnl",
        successMessage: "실현손익 내역을 성공적으로 가져왔습니다.",
        errorMessage: "실현손익 파일 처리 실패",
        reload: () => loadRealizedPnl(app.currentOwner, state.year, state.tradeType),
      });
    }

    return Object.freeze({openPnlImport, clearPnl, editPnl, deletePnl, bindPnlRecordForms});
  }
  window.WealthRealizedPnlRecordActions = Object.freeze({create});
})();
