(() => {
  'use strict';

  function openBank({
    $, account, fromLoan, currentOwner, isMinusAccount,
    calcBankMinusPreview, refreshDialogKoreanHints,
  }) {
    const dialog = $("#bankAccountDialog");
    const form = $("#bankAccountForm");
    if (!window.WealthDialogShell.prepareForm(dialog, form, account ? account.id : "")) return;

    const typeRow = form.querySelector(".bank-type-select-row");
    const switcher = form.querySelector(".bank-category-switcher");
    if (typeRow) typeRow.style.display = account ? "none" : "block";
    if (switcher) switcher.value = "free";

    const isMinus = isMinusAccount();
    const title = account
      ? (isMinus ? "자유연동 마이너스통장 수정" : "자유입출금 통장 수정")
      : (fromLoan ? "마이너스통장 (자유연동) 추가" : "자유입출금 통장 추가");
    window.WealthDialogShell.setTitle($("#bankAccountDialogTitle"), title);

    if (account) {
      form.querySelector("[name='bank_name']").value = account.bank_name || "";
      form.querySelector("[name='account_name']").value = account.account_name || "";
      form.querySelector("[name='account_number']").value = account.account_number || "";
      form.querySelector("[name='owner']").value = account.owner || "모두";
      form.querySelector("[name='balance']").value = account.balance ?? 0;
      form.querySelector("[name='limit_amount']").value = account.limit_amount || "";
      form.querySelector("[name='interest_rate']").value = account.interest_rate || "";
      form.querySelector("[name='maturity_date']").value = account.maturity_date || "";
      form.querySelector("[name='memo']").value = account.memo || "";
    } else {
      form.querySelector("[name='owner']").value = currentOwner !== "모두" ? currentOwner : "모두";
    }

    calcBankMinusPreview();
    window.WealthDialogShell.openForm(dialog, refreshDialogKoreanHints);
  }

  function openSaving({
    $, saving, currentOwner, rawBankAccounts, isHousingSaving,
    updateSavingTypeFields, calcSavingInterestPreview, refreshDialogKoreanHints,
  }) {
    const dialog = $("#savingAccountDialog");
    const form = $("#savingAccountForm");
    if (!window.WealthDialogShell.prepareForm(dialog, form, saving ? saving.id : "")) return;

    const typeRow = form.querySelector(".bank-type-select-row");
    const switcher = form.querySelector(".bank-category-switcher");
    if (typeRow) typeRow.style.display = saving ? "none" : "block";
    if (switcher) switcher.value = "savings";

    window.WealthDialogShell.setTitle($("#savingAccountDialogTitle"), saving ? "예·적금 상품 수정" : "예·적금 상품 추가");

    const withdrawSel = $("#savingWithdrawAccountSelect");
    const depositSel = $("#savingDepositAccountSelect");
    for (const select of [withdrawSel, depositSel]) {
      if (select) window.WealthBankAccountOptions.render(select, rawBankAccounts, {
        placeholder: "-- 은행 계좌 선택 --",
        separator: " - ",
        preserveMissingLabels: true,
      });
    }

    const isHousing = isHousingSaving();
    const noMaturityCheck = $("#savingNoMaturityCheck");
    if (noMaturityCheck) noMaturityCheck.checked = isHousing;

    if (saving) {
      const { fields, withdrawAccountId, depositAccountId, memo } =
        window.WealthSavingsFormModel.editValues(saving, isHousing);
      for (const [name, value] of Object.entries(fields)) {
        form.querySelector(`[name='${name}']`).value = value;
      }
      if (withdrawSel) withdrawSel.value = withdrawAccountId;
      if (depositSel) depositSel.value = depositAccountId;
      form.querySelector("[name='memo']").value = memo;
    } else {
      form.querySelector("[name='owner']").value = currentOwner !== "모두" ? currentOwner : "모두";
      const todayStr = new Date().toISOString().slice(0, 10);
      form.querySelector("[name='start_date']").value = todayStr;
      const nextYear = new Date();
      nextYear.setFullYear(nextYear.getFullYear() + 1);
      form.querySelector("[name='end_date']").value = nextYear.toISOString().slice(0, 10);
    }

    window.WealthSavingsContributions?.protectTotal(saving);
    $("#savingAutoContributionEnabled").checked = saving?.auto_contribution_enabled === true;
    $("#savingAutoDebitBalance").checked = typeof saving?.auto_contribution_debit_balance === "boolean"
      ? saving.auto_contribution_debit_balance : true;
    updateSavingTypeFields();
    calcSavingInterestPreview();
    window.WealthDialogShell.openForm(dialog, refreshDialogKoreanHints);
  }

  function openLoan({
    $, loan, currentOwner, rawBankAccounts, refreshLoanOverdraftBankOptions,
    calcLoanPreview, refreshDialogKoreanHints,
  }) {
    const dialog = $("#loanAccountDialog");
    const form = $("#loanAccountForm");
    if (!window.WealthDialogShell.prepareForm(dialog, form, loan ? loan.id : "")) return;

    const typeRow = form.querySelector(".bank-type-select-row");
    const switcher = form.querySelector(".bank-category-switcher");
    if (typeRow) typeRow.style.display = loan ? "none" : "block";
    if (switcher) switcher.value = "loans";

    window.WealthDialogShell.setTitle($("#loanAccountDialogTitle"), loan ? "대출 · 마이너스통장 수정" : "대출 · 마이너스통장 추가");

    const select = $("#loanLinkedAccountSelect");
    if (select) {
      window.WealthBankAccountOptions.render(select, rawBankAccounts, {
        placeholder: "-- 출금 은행 계좌 선택 (선택사항) --",
      });
    }

    if (loan) {
      const initial = window.WealthLoanFormModel.editValues(loan);
      for (const [name, value] of Object.entries(initial.fields)) {
        form.querySelector(`[name='${name}']`).value = value;
      }
      if (select) select.value = initial.linkedAccountId;
      refreshLoanOverdraftBankOptions(initial.overdraftBankAccountId);
      form.querySelector("[name='maturity_date']").value = initial.maturityDate;
      form.querySelector("[name='memo']").value = initial.memo;
    } else {
      form.querySelector("[name='owner']").value = currentOwner !== "모두" ? currentOwner : "모두";
      form.querySelector("[name='loan_type']").value = "minus";
      form.querySelector("[name='repayment_type']").value = "bullet";
      refreshLoanOverdraftBankOptions("");
    }

    calcLoanPreview();
    window.WealthDialogShell.openForm(dialog, refreshDialogKoreanHints);
  }

  function openCategory(type, { openBankAccountDialog, openSavingAccountDialog, openLoanAccountDialog }) {
    if (type === 'savings') {
      openSavingAccountDialog();
    } else if (type === 'loans') {
      openLoanAccountDialog();
    } else {
      openBankAccountDialog();
    }
  }

  function bindCategorySwitchers({ closeDialog, ...openers }) {
    document.querySelectorAll('.bank-category-switcher').forEach(sel => {
      sel.addEventListener('change', (e) => {
        const nextType = e.target.value;
        closeDialog('bankAccountDialog');
        closeDialog('savingAccountDialog');
        closeDialog('loanAccountDialog');
        openCategory(nextType, openers);
      });
    });
  }

  function bindSavingInputs({ savingForm, updateSavingTypeFields, calcSavingInterestPreview }) {
    const refresh = () => {
      updateSavingTypeFields();
      calcSavingInterestPreview();
    };
    window.WealthDialogShell.bindInputChanges(savingForm, event => {
      // The maturity checkbox also emits change for the same toggle.
      if (event.target.id !== "savingNoMaturityCheck") refresh();
    }, refresh);
  }

  function bindBankInputs(calcBankMinusPreview) {
    const inputs = ["bankBalanceInput", "bankLimitAmount", "bankInterestRate"].map(id => document.getElementById(id));
    window.WealthDialogShell.bindInputChanges(inputs, calcBankMinusPreview);
  }

  function bindLoanInputs(calcLoanPreview, refreshLoanOverdraftBankOptions) {
    const inputs = ["loanCurrentBalance", "loanInterestRate", "loanRepaymentType"].map(id => document.getElementById(id));
    window.WealthDialogShell.bindInputChanges(inputs, calcLoanPreview);
    document.getElementById("loanTypeSelect")?.addEventListener("change", (e) => {
      const isMinus = e.target.value === "minus";
      const limitLabel = document.getElementById("loanLimitLabel");
      if (limitLabel) limitLabel.style.display = isMinus ? "" : "none";
      refreshLoanOverdraftBankOptions();
    });
    document.getElementById("loanOwnerSelect")?.addEventListener("change", () => {
      refreshLoanOverdraftBankOptions();
    });
  }

  function renderSavingAutoContributionFields($, { eligible, getBanks }) {
    const form = $("#savingAccountForm");
    const enabled = $("#savingAutoContributionEnabled");
    const debit = $("#savingAutoDebitBalance");
    if (!form || !enabled || !debit) return;
    $("#savingAutoContributionSettings").hidden = !eligible;
    enabled.disabled = !eligible;
    if (!eligible) enabled.checked = false;
    const active = eligible && enabled.checked;
    $("#savingAutoDebitSettings").hidden = !active;
    debit.disabled = !active;
    $("#savingAutoDebitWarning").hidden = !active || debit.checked;
    const day = form.elements.auto_transfer_day;
    day.required = active;
    day.min = active ? "1" : "0";
    const monthly = $("#savingMonthlyAmount");
    monthly.required = active;
    monthly.min = active ? "0.01" : "0";
    const withdraw = $("#savingWithdrawAccountSelect");
    withdraw.required = active;
    const owner = form.elements.owner.value || "모두";
    const selected = withdraw.value;
    const banks = getBanks(active, owner);
    window.WealthBankAccountOptions.render(withdraw, banks, {
      placeholder: "-- 은행 계좌 선택 --", separator: " - ", emptyMissingId: true,
    });
    withdraw.value = selected;
  }

  function renderSavingTypeFields($, type) {
    const monthlyLabel = $("#monthlyAmountLabel");
    const targetLabel = $("#targetAmountLabel");
    const noMaturityCheck = $("#savingNoMaturityCheck");
    const endDateInput = $("#savingEndDate");
    const durationInput = $("#savingDurationMonths");
    const durationLabel = $("#savingDurationLabel");

    const isHousing = type === "housing";
    if (isHousing && noMaturityCheck) {
      noMaturityCheck.checked = true;
    }
    const isNoMaturity = isHousing || Boolean(noMaturityCheck?.checked);

    if (endDateInput) {
      if (isNoMaturity) {
        endDateInput.value = "";
        endDateInput.removeAttribute("required");
        endDateInput.disabled = true;
        endDateInput.style.opacity = "0.4";
      } else {
        endDateInput.disabled = false;
        endDateInput.style.opacity = "1";
        endDateInput.setAttribute("required", "");
        if (!endDateInput.value) {
          const nextYear = new Date();
          nextYear.setFullYear(nextYear.getFullYear() + 1);
          endDateInput.value = nextYear.toISOString().slice(0, 10);
        }
      }
    }

    if (durationLabel && durationInput) {
      if (isNoMaturity) {
        durationLabel.style.display = "none";
        durationInput.removeAttribute("required");
        durationInput.value = "0";
      } else {
        durationLabel.style.display = "";
        durationInput.setAttribute("required", "");
        if (Number(durationInput.value) <= 0) durationInput.value = "12";
      }
    }

    if (type === "deposit") {
      if (monthlyLabel) monthlyLabel.style.display = "none";
      if (targetLabel) {
        targetLabel.style.display = "";
        targetLabel.childNodes[0].nodeValue = "총 예치 원금 (KRW)\n";
      }
    } else if (type === "housing") {
      if (monthlyLabel) {
        monthlyLabel.style.display = "";
        monthlyLabel.childNodes[0].nodeValue = "월 납입 금액 (선택)\n";
      }
      if (targetLabel) targetLabel.style.display = "none";
    } else {
      if (monthlyLabel) {
        monthlyLabel.style.display = "";
        monthlyLabel.childNodes[0].nodeValue = "월 납입 금액 (KRW)\n";
      }
      if (targetLabel) {
        targetLabel.style.display = "";
        targetLabel.childNodes[0].nodeValue = "만기 목표 원금 (KRW)\n";
      }
    }
  }

  function renderLoanOverdraftBankOptions(label, select, { visible, selectedValue, getOptions }) {
    label.style.display = visible ? "" : "none";
    if (!visible) {
      select.value = "";
      return;
    }

    const previousValue = selectedValue !== null ? selectedValue : select.value;
    const { banks, value } = getOptions(previousValue);
    window.WealthBankAccountOptions.render(select, banks, {
      placeholder: "-- 자동 상계 사용 안 함 --",
    });
    select.value = value;
  }

  function readSavingPreviewInputs($) {
    const type = $("#savingTypeSelect")?.value || "deposit";
    const months = Number($("#savingDurationMonths")?.value) || 12;
    const rate = (Number($("#savingInterestRate")?.value) || 0) / 100;
    const taxType = $("#savingTaxType")?.value || "normal";

    if (type === "deposit") {
      const targetAmount = Number($("#savingTargetAmount")?.value) || 0;
      return { type, months, rate, taxType, targetAmount };
    }
    if (type === "housing") {
      const curPaid = Number($("#savingCurrentPaid")?.value) || 0;
      const monthly = Number($("#savingMonthlyAmount")?.value) || 0;
      return { type, months, rate, taxType, curPaid, monthly };
    }
    const monthly = Number($("#savingMonthlyAmount")?.value) || 0;
    return { type, months, rate, taxType, monthly };
  }

  function readBankMinusPreviewInputs($) {
    const balInput = Number($("#bankBalanceInput")?.value || 0);
    const limitInput = Number($("#bankLimitAmount")?.value || 0);
    const rateInput = Number($("#bankInterestRate")?.value || 0);
    return { balInput, limitInput, rateInput };
  }

  function readLoanPreviewInputs() {
    const curBal = Number(document.getElementById('loanCurrentBalance')?.value) || 0;
    const rate = Number(document.getElementById('loanInterestRate')?.value) || 0;
    const repayType = document.getElementById('loanRepaymentType')?.value || 'bullet';
    return { curBal, rate, repayType };
  }

  function bindFormSubmit(form, onSubmit) {
    form?.addEventListener("submit", async (event) => {
      event.preventDefault();
      await onSubmit(event.currentTarget);
    });
  }

  window.WealthSavingsDialogController = {
    openBank, openSaving, openLoan, openCategory, bindCategorySwitchers,
    bindFormSubmit, bindSavingInputs, bindBankInputs, bindLoanInputs,
    readSavingPreviewInputs, readBankMinusPreviewInputs, readLoanPreviewInputs,
    renderSavingAutoContributionFields, renderSavingTypeFields, renderLoanOverdraftBankOptions,
  };
})();
