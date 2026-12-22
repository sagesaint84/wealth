(() => {
  'use strict';

  function create({ document, window, html, number, getAccounts, ledgerScreenController, toggleRecurringAccountSelect, getData, saveLedgerRecord, cancelRecurringEdit, loadLedger, loadDashboard, api, toast }) {
    // 고정지출 모달 관리
    const ledgerRecurringView = window.WealthLedgerRecurringView.create({ html, number });

    function openLedgerRecurringModal() {
      const dialog = document.getElementById("ledgerRecurringDialog");
      const listContainer = document.getElementById("ledgerRecurringList");
      if (!dialog || !listContainer) return;

      ledgerScreenController.populateRecurringAccounts(getAccounts());
      toggleRecurringAccountSelect();

      const recs = getData()?.recurring || [];
      const now = new Date();
      const curPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

      const items = recs.map(r => {
        const isDeductedThisMonth = (r.last_deducted_date || "").startsWith(curPrefix);
        const status = r.auto_deduct && r.linked_account_id
          ? (isDeductedThisMonth ? "deducted" : "pending")
          : "manual";
        return { r, status };
      });
      ledgerRecurringView.renderList(listContainer, items);

      dialog.showModal();
    }

    async function triggerRecurringProcess() {
      try {
        const res = await api("/api/ledger/recurring/process", { method: "POST" });
        toast(res.message || "자동이체 출금 정산이 완료되었습니다.");
        await loadLedger();
        await loadDashboard();
        openLedgerRecurringModal();
      } catch (err) {
        alert(`자동이체 정산 오류: ${err.message}`);
      }
    }

    async function saveNewRecurringItem() {
      const editId = document.getElementById("recEditId")?.value.trim();
      const name = document.getElementById("recName")?.value.trim();
      const amount = Number(document.getElementById("recAmount")?.value) || 0;
      const day = Number(document.getElementById("recDay")?.value) || 1;
      const category = document.getElementById("recCategory")?.value;
      const owner = document.getElementById("recOwner")?.value || "모두";
      const payMethod = document.getElementById("recPayMethod")?.value || "자동이체";
      const isAutoTransfer = payMethod === "자동이체";

      const acctSel = document.getElementById("recAccountSelect");
      const linked_account_id = isAutoTransfer ? (acctSel?.value || "").trim() : "";
      let linked_account_name = "";
      if (isAutoTransfer && acctSel && acctSel.selectedIndex > 0) {
        const optText = acctSel.options[acctSel.selectedIndex].text;
        linked_account_name = optText.split(" - 잔액")[0].split(" - 예수금")[0].trim();
      }
      const auto_deduct = isAutoTransfer ? (document.getElementById("recAutoDeduct")?.checked ?? true) : false;

      if (!name || amount <= 0) {
        alert("항목 이름과 올바른 금액을 입력해 주세요.");
        return;
      }

      if (isAutoTransfer && auto_deduct && !linked_account_id) {
        alert("자동이체 출금 처리를 위해 연동할 통장(계좌)을 선택해 주세요.");
        return;
      }

      const payload = {
        name,
        amount,
        day_of_month: day,
        category,
        owner,
        pay_method: payMethod,
        linked_account_id,
        linked_account_name,
        auto_deduct,
      };

      return saveLedgerRecord({
        endpoint: "/api/ledger/recurring",
        id: editId,
        payload,
        created: `[${name}] 고정지출 항목이 등록되었습니다.`,
        updated: `[${name}] 고정지출 항목이 수정되었습니다.`,
        afterSave: async () => {
          cancelRecurringEdit();
          await loadLedger();
          await loadDashboard();
          openLedgerRecurringModal();
        },
        errorPrefix: "고정지출 저장 오류",
      });
    }

    async function deleteRecurringItem(recId) {
      return window.WealthOperationFeedback.confirmAndDelete({ toast }, {
        confirmMessage: "이 고정지출 항목을 삭제하시겠습니까?",
        request: () => api(`/api/ledger/recurring/${recId}`, { method: "DELETE" }),
        successMessage: "고정지출 항목이 삭제되었습니다.",
        reloadDashboard: false,
        afterSuccess: async () => {
          await loadLedger();
          await loadDashboard();
          openLedgerRecurringModal();
        },
        onError: error => alert(`삭제 중 오류: ${error.message}`),
      });
    }

    return { openLedgerRecurringModal, triggerRecurringProcess, saveNewRecurringItem, deleteRecurringItem };
  }

  window.WealthLedgerRecurringActions = Object.freeze({ create });
})();
