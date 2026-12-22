(() => {
  'use strict';

  function create({ document, window, api, saveLedgerRecord, loadLedger, loadDashboard, toast }) {
    async function saveLedgerTransaction() {
      const form = document.getElementById("ledgerTxForm");
      if (!form) return;

      const txId = form.dataset.txId;
      const dateVal = form.querySelector("[name='date']")?.value;
      const typeVal = form.querySelector("[name='type']")?.value;
      const amountVal = Number(form.querySelector("[name='amount']")?.value) || 0;
      const categoryVal = form.querySelector("[name='category']")?.value;
      const ownerVal = form.querySelector("[name='owner']")?.value || "모두";
      const merchantVal = (form.querySelector("[name='merchant']")?.value || "").trim();
      const memoVal = (form.querySelector("[name='memo']")?.value || "").trim();

      const validationError = window.WealthLedgerTransactionsModel.validateInput({ amountVal, merchantVal });
      if (validationError) {
        alert(validationError);
        return;
      }

      let payMethodVal = "신용/체크카드";
      let cardIdVal = "";
      let cardNameVal = "";
      let accountIdVal = "";
      let accountNameVal = "";
      let isCard = false;

      if (typeVal === "income") {
        const accSelect = form.querySelector("[name='account_id']");
        const selectedOpt = accSelect?.selectedOptions?.[0];
        accountIdVal = accSelect?.value || "";
        accountNameVal = selectedOpt ? (selectedOpt.dataset.name || selectedOpt.textContent || "") : "";
        payMethodVal = accountNameVal ? `입금 (${accountNameVal})` : "계좌입금";
      } else if (typeVal === "transfer") {
        const accSelect = form.querySelector("[name='account_id']");
        const selectedOpt = accSelect?.selectedOptions?.[0];
        accountIdVal = accSelect?.value || "";
        accountNameVal = selectedOpt ? (selectedOpt.dataset.name || selectedOpt.textContent || "") : "";
        payMethodVal = accountNameVal ? `이체출금 (${accountNameVal})` : "계좌이체";
      } else {
        // expense
        const payMethodType = form.querySelector("[name='pay_method_type']")?.value || "credit_card";
        if (payMethodType === "credit_card") {
          const cardSelect = form.querySelector("[name='card_id']");
          const selectedCardOpt = cardSelect?.selectedOptions?.[0];
          cardIdVal = cardSelect?.value || "";
          if (cardIdVal && selectedCardOpt) {
            cardNameVal = selectedCardOpt.dataset.name ? `[${selectedCardOpt.dataset.company || '신용카드'}] ${selectedCardOpt.dataset.name}` : selectedCardOpt.textContent;
            payMethodVal = cardNameVal;
            isCard = true;
          } else {
            payMethodVal = "신용카드";
          }
        } else if (payMethodType === "cash") {
          payMethodVal = "현금";
        } else {
          // bank_account
          const accSelect = form.querySelector("[name='account_id']");
          const selectedOpt = accSelect?.selectedOptions?.[0];
          accountIdVal = accSelect?.value || "";
          accountNameVal = selectedOpt ? (selectedOpt.dataset.name || selectedOpt.textContent || "") : "";
          payMethodVal = accountNameVal ? `체크/계좌출금 (${accountNameVal})` : "계좌출금";
        }
      }

      const payload = window.WealthLedgerTransactionsModel.buildPayload({
        txId, newTxId: form.dataset.newTxId,
        mirror: Boolean(document.getElementById('ledgerInterestLink')?.checked),
        dateVal, typeVal, amountVal, categoryVal, ownerVal, payMethodVal,
        cardIdVal, cardNameVal, isCard, accountIdVal, accountNameVal, merchantVal, memoVal,
      });

      return saveLedgerRecord({
        endpoint: "/api/ledger/transactions",
        id: txId,
        payload,
        created: "내역이 등록되었습니다.",
        updated: "내역이 수정되었습니다.",
        afterSave: async () => {
          document.getElementById("ledgerTxDialog")?.close();
          await loadLedger();
          // 은행 계좌 연동 변동 시 대시보드 새로고침
          if (accountIdVal && !isCard) {
            loadDashboard();
          }
        },
        errorPrefix: "저장 중 오류",
      });
    }

    async function deleteLedgerTransaction(txId) {
      return window.WealthOperationFeedback.confirmAndDelete({ toast }, {
        confirmMessage: "이 거래 내역을 삭제하시겠습니까?",
        request: () => api(`/api/ledger/transactions/${txId}`, { method: "DELETE" }),
        successMessage: "내역이 삭제되었습니다.",
        reloadDashboard: false,
        afterSuccess: loadLedger,
        onError: error => alert(`삭제 중 오류: ${error.message}`),
      });
    }

    return { saveLedgerTransaction, deleteLedgerTransaction };
  }

  window.WealthLedgerTransactionActions = Object.freeze({ create });
})();
