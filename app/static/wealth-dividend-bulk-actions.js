(() => {
  'use strict';
  function create({app, clearIncomeRecords, bindIncomeImport}) {
    function openDividendImport() {
      const dlg = document.getElementById("dividendImportDialog");
      if (dlg) dlg.showModal();
    }

    function clearDividends() {
      clearIncomeRecords('dividend', {
        confirmMessage: "정말로 모든 실제 배당금 기록을 일괄 삭제하시겠습니까?\n삭제된 내역은 복구할 수 없습니다.",
        buttonSelector: "#clearAllDividendBtn",
        endpoint: "/api/actual-dividends/clear",
      });
    }

    function bindDividendImport() {
      bindIncomeImport({
        formId: "dividendImportForm",
        inputId: "divImportFileInput",
        endpoint: "/api/import-dividends",
        successMessage: "배당금 내역을 성공적으로 가져왔습니다.",
        errorMessage: "배당 파일 처리 실패",
        reload: () => window.loadActualDividends(app.currentOwner),
      });
    }

    return Object.freeze({openDividendImport, clearDividends, bindDividendImport});
  }
  window.WealthDividendBulkActions = Object.freeze({create});
})();
