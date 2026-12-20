/* Ledger card management and settlement workflow. */
(() => {
  'use strict';

  function create({
    window, document, html, number, api, getOwner, getData,
    populateLedgerAccountOptions, ledgerScreenController, saveLedgerRecord,
    loadLedger, toast, setupAutoAdvancingDateInput, jsonRequestClient, loadDashboard,
  }) {
    let activePayTargetCard = null;
    let paymentOwner = null;
    let paymentPending = false;
    let cardReadGeneration = 0;

    async function openLedgerCardsModal() {
      const dialog = document.getElementById("ledgerCardsDialog");
      if (!dialog) return;
      resetLedgerCardForm();
      populateLedgerAccountOptions();
      await refreshLedgerCardsList();
      dialog.showModal();
    }

    async function refreshLedgerCardsList() {
      const listContainer = document.getElementById("ledgerCardsList");
      if (!listContainer) return;

      const generation = ++cardReadGeneration;
      const owner = getOwner() || "모두";
      const snapshot = getData();
      try {
        const cards = await globalThis.WealthLedgerData.loadCards(api, owner);
        if (generation !== cardReadGeneration || owner !== (getOwner() || "모두") || snapshot !== getData()) return;
        const data = getData();
        if (data) data.cards = cards;
        renderLedgerCardsList(cards || []);
      } catch (err) {
        console.error("카드 목록 조회 오류:", err);
      }
    }

    const ledgerCardsView = window.WealthLedgerCardsView.create({ document, html, number });
    function renderLedgerCardsList(cards) { return ledgerCardsView.renderLedgerCardsList(cards); }

    function resetLedgerCardForm() {
      ledgerScreenController.resetCardForm();
    }

    function editLedgerCard(cardId) {
      if (!cardId) return;
      const card = (getData()?.cards || []).find(c => c.id === cardId);
      ledgerScreenController.editCardForm(card);
    }

    async function saveLedgerCard() {
      const form = document.getElementById("ledgerCardForm");
      if (!form) return;

      const cardId = form.dataset.cardId;
      const company = form.querySelector("[name='card_company']")?.value;
      const name = (form.querySelector("[name='card_name']")?.value || "").trim();
      const owner = form.querySelector("[name='owner']")?.value || "모두";
      const day = Number(form.querySelector("[name='payment_day']")?.value) || 14;
      const linkedAccSelect = form.querySelector("[name='linked_account_id']");
      const linkedAccId = linkedAccSelect?.value || "";
      const linkedAccOpt = linkedAccSelect?.selectedOptions?.[0];
      const linkedAccName = linkedAccOpt ? (linkedAccOpt.dataset.name || linkedAccOpt.textContent || "") : "";
      const memo = (form.querySelector("[name='memo']")?.value || "").trim();

      if (!name) {
        alert("카드명을 입력해 주세요.");
        return;
      }

      const payload = {
        card_company: company,
        card_name: name,
        owner: owner,
        payment_day: day,
        linked_account_id: linkedAccId,
        linked_account_name: linkedAccName,
        memo: memo
      };

      return saveLedgerRecord({
        endpoint: "/api/ledger/cards",
        id: cardId,
        payload,
        created: "신규 카드가 등록되었습니다.",
        updated: "카드 정보가 수정되었습니다.",
        afterSave: async () => {
          resetLedgerCardForm();
          await refreshLedgerCardsList();
          await loadLedger();
        },
        errorPrefix: "카드 저장 오류",
      });
    }

    async function deleteLedgerCard(cardId) {
      return window.WealthOperationFeedback.confirmAndDelete({ toast }, {
        confirmMessage: "이 카드를 삭제하시겠습니까? (이전 거래 내역은 유지됩니다)",
        request: () => api(`/api/ledger/cards/${cardId}`, { method: "DELETE" }),
        successMessage: "카드가 삭제되었습니다.",
        reloadDashboard: false,
        afterSuccess: async () => {
          await refreshLedgerCardsList();
          await loadLedger();
        },
        onError: error => alert(`카드 삭제 오류: ${error.message}`),
      });
    }

    function openLedgerCardPayModal(cardId) {
      const cards = getData()?.cards || [];
      const card = cards.find(c => c.id === cardId);
      if (!card) return;

      setupAutoAdvancingDateInput("#ledgerPaySplitDateWrap");

      activePayTargetCard = { ...card };
      paymentOwner = getOwner() || "모두";
      ledgerScreenController.showCardPaymentDialog(card);
    }

    async function executeCardPayment() {
      if (!activePayTargetCard || paymentPending) return;
      const target = { ...activePayTargetCard };
      if (paymentOwner !== (getOwner() || "모두") ||
          !(getData()?.cards || []).some(card => card.id === target.id &&
            card.linked_account_id === target.linked_account_id)) {
        alert("조회 범위가 변경되었습니다. 카드를 다시 선택해 주세요.");
        return;
      }
      const dateInput = document.getElementById("ledgerPayDateInput");
      const amountInput = document.getElementById("ledgerPayAmountInput");
      const payDate = dateInput?.value || new Date().toISOString().slice(0, 10);
      const payAmount = Number(amountInput?.value) || 0;

      if (payAmount <= 0) {
        alert("결제 금액은 0원보다 커야 합니다.");
        return;
      }

      const payload = {
        date: payDate,
        amount: payAmount,
        account_id: target.linked_account_id || "",
        account_name: target.linked_account_name || ""
      };

      paymentPending = true;
      try {
        const res = await window.WealthOperationFeedback.requestJson(
          jsonRequestClient, `/api/ledger/cards/${target.id}/pay`, "POST", payload,
        );
        toast(res.message || "카드대금 결제 및 정산이 완료되었습니다.");
        document.getElementById("ledgerCardPayDialog")?.close();
        await refreshLedgerCardsList();
        await loadLedger();
        if (target.linked_account_id) {
          loadDashboard();
        }
      } catch (err) {
        alert(`결제 처리 오류: ${err.message}`);
      } finally {
        paymentPending = false;
      }
    }

    return { openLedgerCardsModal, refreshLedgerCardsList, renderLedgerCardsList, resetLedgerCardForm, editLedgerCard, saveLedgerCard, deleteLedgerCard, openLedgerCardPayModal, executeCardPayment };
  }

  window.WealthLedgerCardController = Object.freeze({ create });
})();
