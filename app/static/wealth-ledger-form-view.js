(() => {
  'use strict';
  function card({document,number}) {
    function showCardPaymentDialog(card) {
      const dialog = document.getElementById("ledgerCardPayDialog");
      const nameEl = document.getElementById("ledgerPayCardName");
      const unpaidEl = document.getElementById("ledgerPayUnpaidAmount");
      const accEl = document.getElementById("ledgerPayAccountName");
      const dateInput = document.getElementById("ledgerPayDateInput");
      const amountInput = document.getElementById("ledgerPayAmountInput");

      if (nameEl) nameEl.textContent = window.WealthLedgerCardsView.cardName(card);
      if (unpaidEl) unpaidEl.textContent = `₩${number(card.unpaid_amount || 0, 0)}`;
      if (accEl) accEl.textContent = card.linked_account_name || "(연결된 결제계좌 없음)";
      if (dateInput) dateInput.value = new Date().toISOString().slice(0, 10);
      document.getElementById("ledgerPaySplitDateWrap")?._syncFromNative?.();
      if (amountInput) amountInput.value = card.unpaid_amount || 0;

      if (dialog) dialog.showModal();
    }

    function cardFormControls() {
      return {
        form: document.getElementById("ledgerCardForm"),
        title: document.getElementById("ledgerCardFormTitle"),
        cancelButton: document.getElementById("ledgerCardFormCancelBtn"),
      };
    }

    function showCardFormMode({ title, cancelButton }, editing) {
      if (title) title.textContent = editing ? "✎ 카드 정보 수정" : "➕ 신규 카드 등록";
      if (cancelButton) cancelButton.style.display = editing ? "inline-block" : "none";
    }

    function resetCardForm() {
      const controls = cardFormControls();
      const { form } = controls;
      if (!form) return;
      form.reset();
      delete form.dataset.cardId;
      showCardFormMode(controls, false);
    }

    function editCardForm(card) {
      const controls = cardFormControls();
      const { form } = controls;
      if (!form || !card) return;

      form.dataset.cardId = card.id;
      form.querySelector("[name='card_company']").value = card.card_company || "현대카드";
      form.querySelector("[name='card_name']").value = card.card_name || "";
      form.querySelector("[name='owner']").value = card.owner || "모두";
      form.querySelector("[name='payment_day']").value = card.payment_day || "14";
      form.querySelector("[name='linked_account_id']").value = card.linked_account_id || "";
      form.querySelector("[name='memo']").value = card.memo || "";
      showCardFormMode(controls, true);
    }

    return Object.freeze({showCardPaymentDialog,resetCardForm,editCardForm});
  }
  function transaction({document,number}) {
    function updateLedgerCategoryOptions(selectedCat = null, categories) {
      const type = document.getElementById("ledgerTxTypeSelect")?.value || "expense";
      const catSelect = document.getElementById("ledgerTxCategorySelect");
      if (!catSelect) return;

      const defaultCats = {
        expense: ["식비/외식", "주거/통신", "교통/차량", "쇼핑/생활용품", "교육/학습", "의료/건강", "문화/여가", "경조사/선물", "금융/보험/이자", "기타지출"],
        income: ["급여/상여", "사업소득", "배당/금융수익", "용돈/이전소득", "부수입/기타수입"],
        transfer: ["계좌이체/저축", "투자이체", "카드대금결제"]
      };

      const cats = (categories?.[type]) || defaultCats[type] || [];
      const options = cats.map(c => ({ value: c ?? '', label: c ?? '', defaultSelected: c === selectedCat }));
      window.WealthSelectOptionsView.replace(catSelect, options);
    }

    function updateLedgerBalancePreview() {
      const form = document.getElementById("ledgerTxForm");
      const previewBox = document.getElementById("ledgerBalancePreviewBox");
      const prevEl = document.getElementById("ledgerPrevBalanceText");
      const nextEl = document.getElementById("ledgerNextBalanceText");
      if (!form || !previewBox || !prevEl || !nextEl) return;

      const typeVal = form.querySelector("[name='type']")?.value || "expense";
      const payMethodType = form.querySelector("[name='pay_method_type']")?.value || "credit_card";

      // 지출이면서 신용카드인 경우 계좌 잔액 프리뷰 불필요
      if (typeVal === "expense" && payMethodType === "credit_card") {
        previewBox.style.display = "none";
        return;
      }

      const accSelect = form.querySelector("[name='account_id']");
      const selectedOpt = accSelect?.selectedOptions?.[0];
      const accId = accSelect?.value;

      if (!accId || !selectedOpt || selectedOpt.value === "") {
        previewBox.style.display = "none";
        return;
      }

      const prevBal = Number(selectedOpt.dataset.balance) || 0;
      const amtVal = Number(form.querySelector("[name='amount']")?.value) || 0;

      let nextBal = prevBal;
      if (typeVal === "income") {
        nextBal = prevBal + amtVal;
      } else {
        nextBal = Math.max(0, prevBal - amtVal);
      }

      prevEl.textContent = `₩${number(prevBal, 0)}`;
      nextEl.textContent = `₩${number(nextBal, 0)}`;
      if (typeVal === "income") {
        nextEl.style.color = "#4ade80";
      } else {
        nextEl.style.color = "#38bdf8";
      }
      previewBox.style.display = "block";
    }

    function showTransactionAccount(cardBox, accBox, accLabel, nextBalLabel, income) {
      if (cardBox) cardBox.style.display = "none";
      if (accBox) accBox.style.display = "block";
      if (accLabel) accLabel.textContent = income
        ? "🏦 입금 연동 계좌 선택 (선택 시 잔액 즉시 증가)"
        : "🏦 출금 연동 계좌 선택 (선택 시 잔액 즉시 차감)";
      if (nextBalLabel) nextBalLabel.textContent = income
        ? "적용 후 예상 잔액 (+입금):"
        : "적용 후 예상 잔액 (-출금):";
    }

    function applyTransactionType(type) {
      const payMethodTypeLabel = document.getElementById("ledgerTxPayMethodTypeLabel");
      if (payMethodTypeLabel) payMethodTypeLabel.style.display = type === "income" || type === "transfer" ? "none" : "block";
      if (type === "income" || type === "transfer") {
        showTransactionAccount(
          document.getElementById("ledgerTxCardSelectBox"),
          document.getElementById("ledgerTxAccountSelectBox"),
          document.getElementById("ledgerTxAccountSelectLabel"),
          document.getElementById("ledgerNextBalanceLabel"),
          type === "income",
        );
      }
    }

    function applyPaymentMethod(paymentMethod) {
      const cardBox = document.getElementById("ledgerTxCardSelectBox");
      const accBox = document.getElementById("ledgerTxAccountSelectBox");
      if (paymentMethod === "credit_card") {
        if (cardBox) cardBox.style.display = "block";
        if (accBox) accBox.style.display = "none";
        const previewBox = document.getElementById("ledgerBalancePreviewBox");
        if (previewBox) previewBox.style.display = "none";
      } else {
        showTransactionAccount(
          cardBox, accBox,
          document.getElementById("ledgerTxAccountSelectLabel"),
          document.getElementById("ledgerNextBalanceLabel"),
          false,
        );
      }
    }

    return Object.freeze({updateLedgerCategoryOptions,updateLedgerBalancePreview,applyTransactionType,applyPaymentMethod});
  }
  function file({document,number}) {
    function handleLedgerFileSelect(input) {
      const file = input.files?.[0];
      const nameEl = document.getElementById("ledgerSelectedFileName");
      const uploadBtn = document.getElementById("ledgerFileUploadBtn");
      if (file) {
        if (nameEl) {
          nameEl.textContent = `선택된 파일: ${file.name} (${(file.size / 1024).toFixed(1)} KB)`;
          nameEl.style.display = "block";
        }
        if (uploadBtn) uploadBtn.style.display = "inline-block";
      } else {
        if (nameEl) nameEl.style.display = "none";
        if (uploadBtn) uploadBtn.style.display = "none";
      }
    }

    return Object.freeze({handleLedgerFileSelect});
  }
  const previewBindings = new WeakMap();
  function bindBalancePreview(form, update) {
    const input = form?.querySelector("[name='amount']");
    if (!input) return;
    previewBindings.get(input)?.abort();
    const controller = new AbortController();
    previewBindings.set(input,controller);
    input.addEventListener('input',update,{signal:controller.signal});
  }
  window.WealthLedgerFormView = Object.freeze({card,transaction,file,bindBalancePreview});
})();
