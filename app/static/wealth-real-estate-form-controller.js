(() => {
  'use strict';
  function create(app, realEstateView) {
    function calcRealEstatePreview() {
      const pType = app.$("#reTypeSelect")?.value || "own";
      const purch = Number(app.$("#rePurchasePrice")?.value || 0);
      const curr = Number(app.$("#reCurrentPrice")?.value || 0);
      const dep = Number(app.$("#reDepositAmount")?.value || 0);

      const selectedLoanId = app.$("#reLinkedLoansSelect")?.value || "";
      let loanBal = 0;
      if (selectedLoanId) {
        const l = app.rawLoanAccounts.find(x => x.id === selectedLoanId);
        if (l) loanBal = Number(l.current_balance || 0);
      }

      const preview = window.WealthRealEstateCalculation.calculatePreview({ pType, purch, curr, dep, loanBal });
      realEstateView.renderPreview(preview);

    }

    function updateRealEstateTypeFields() {
      realEstateView.updateFormTypeFields();

      calcRealEstatePreview();
    }

    function renderJointOwnershipRows(ownerships = []) {
      const container = app.$("#reJointRows");
      if (!container) return;
      const members = (typeof familyMembers !== 'undefined' && familyMembers && familyMembers.length)
        ? familyMembers
        : ['아빠', '엄마', '자녀'];

      const rows = (ownerships && ownerships.length) ? ownerships : [
        { owner: members[0] || '아빠', ratio: 50 },
        { owner: members[1] || '엄마', ratio: 50 }
      ];

      realEstateView.renderJointOwnershipRows(container, rows, members);

      updateJointTotalRatio();
    }

    function updateJointTotalRatio() {
      const inputs = document.querySelectorAll('.re-joint-ratio-input');
      let sum = 0;
      inputs.forEach(inp => sum += Number(inp.value || 0));
      realEstateView.renderJointTotalRatio(sum);
    }

    function openRealEstateDialog(reItem = null) {
      const dialog = app.$("#realEstateDialog");
      const form = app.$("#realEstateForm");
      if (!window.WealthDialogShell.prepareForm(dialog, form, reItem ? reItem.id : "")) return;

      window.WealthDialogShell.setTitle(app.$("#realEstateDialogTitle"), reItem ? "부동산 자산 수정" : "부동산 자산 추가");

      const loanSelect = app.$("#reLinkedLoansSelect");
      if (loanSelect) {
        let opts = '<option value="">-- 연결 대출 없음 --</option>';
        app.rawLoanAccounts.forEach(l => {
          const typeStr = app.loanTypeLabels[l.loan_type] || "대출";
          opts += `<option value="${l.id}">${l.bank_name} - ${l.product_name} (${typeStr}, 잔액 ₩${app.number(l.current_balance, 0)})</option>`;
        });
        loanSelect.innerHTML = opts;
      }

      const isJoint = Boolean(reItem?.is_joint_ownership);
      const jointCheck = app.$("#reIsJointCheck");
      if (jointCheck) jointCheck.checked = isJoint;

      realEstateView.showJointOwnershipFields(isJoint);

      renderJointOwnershipRows(reItem?.ownerships || []);

      if (reItem) {
        form.querySelector("[name='property_type']").value = reItem.property_type || "own";
        form.querySelector("[name='owner']").value = reItem.ownerships?.[0]?.owner || reItem.owner || "모두";
        form.querySelector("[name='name']").value = reItem.name || "";
        form.querySelector("[name='dong_ho']").value = reItem.dong_ho || "";
        form.querySelector("[name='address']").value = reItem.address || "";
        form.querySelector("[name='purchase_price']").value = reItem.purchase_price || "";
        form.querySelector("[name='current_price']").value = reItem.current_price || "";
        form.querySelector("[name='deposit_amount']").value = reItem.deposit_amount || "";
        form.querySelector("[name='monthly_rent']").value = reItem.monthly_rent || "";
        form.querySelector("[name='contract_date']").value = reItem.contract_date || "";
        form.querySelector("[name='expiry_date']").value = reItem.expiry_date || "";
        form.querySelector("[name='exclusive_area']").value = reItem.exclusive_area || "";
        form.querySelector("[name='memo']").value = reItem.memo || "";
        form.querySelector("[name='kb_complex_no']").value = reItem.kb_complex_no || "";

        const linkedIds = reItem.linked_loan_ids || [];
        if (loanSelect) loanSelect.value = linkedIds[0] || "";
      } else {
        form.querySelector("[name='owner']").value = app.currentOwner !== "모두" ? app.currentOwner : "모두";
        form.querySelector("[name='kb_complex_no']").value = "";
      }

      const kbBox = app.$("#reKbResultBox");
      if (kbBox) kbBox.style.display = "none";

      updateRealEstateTypeFields();
      window.WealthDialogShell.openForm(dialog, element => app.refreshDialogKoreanHints(element));
    }

    return {calcRealEstatePreview, updateRealEstateTypeFields, renderJointOwnershipRows,
      updateJointTotalRatio, openRealEstateDialog};
  }
  window.WealthRealEstateFormController = {create};
})();
