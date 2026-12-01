(() => {
  "use strict";

  function create(app, { bankingView, getRawBankAccounts, getRawLoanAccounts, getCurrentSavingsSubtab }) {
    function calcSavingInterestPreview() {
      const { type, months, rate, taxType, targetAmount, curPaid, monthly } = window.WealthSavingsDialogController.readSavingPreviewInputs(app.$);

      let principal = 0;
      let preTax = 0;

      if (type === "deposit") {
        principal = targetAmount;
        preTax = principal * rate * (months / 12);
      } else if (type === "housing") {
        principal = curPaid > 0 ? curPaid : monthly;
        preTax = principal * rate;
      } else {
        principal = monthly * months;
        preTax = monthly * rate * (months * (months + 1) / 24);
      }

      let taxRate = 0.154;
      if (taxType === "preferential") taxRate = 0.014;
      else if (taxType === "tax_free") taxRate = 0.0;

      const tax = Math.floor(preTax * taxRate);
      const afterTax = preTax - tax;
      const maturity = principal + afterTax;

      bankingView.renderSavingPreview({ principal, preTax, tax, maturity });
    }

    function calcBankMinusPreview() {
      const { balInput, limitInput, rateInput } = window.WealthSavingsDialogController.readBankMinusPreviewInputs(app.$);

      const isMinus = balInput < 0;
      bankingView.updateBankMinusPreview(isMinus || limitInput > 0 || rateInput > 0, () => {
        // 잔고가 음수일 때만 실제 대출 사용액(부채)
        const debt = isMinus ? Math.abs(balInput) : 0;
        const monthlyInt = (debt > 0 && rateInput > 0) ? Math.round(debt * (rateInput / 100) / 12) : 0;
        const utilPercent = (debt > 0 && limitInput > 0) ? Math.min(100, Math.round((debt / limitInput) * 100)) : 0;
        return { debt, monthlyInt, utilPercent, limitInput };
      });
    }

    function openBankAccountDialog(account = null, fromLoan = false) {
      window.WealthSavingsDialogController.openBank({
        $: app.$, account, fromLoan, currentOwner: app.currentOwner,
        isMinusAccount: () => account && (Number(account.balance) < 0 || Number(account.limit_amount) > 0 || fromLoan),
        calcBankMinusPreview, refreshDialogKoreanHints: app.refreshDialogKoreanHints,
      });
    }

    function openSavingAccountDialog(saving = null) {
      window.WealthSavingsDialogController.openSaving({
        $: app.$, saving, currentOwner: app.currentOwner, rawBankAccounts: getRawBankAccounts(),
        isHousingSaving: () => saving ? (saving.saving_type === "housing" || !saving.end_date) : false,
        updateSavingTypeFields, calcSavingInterestPreview, refreshDialogKoreanHints: app.refreshDialogKoreanHints,
      });
    }

    function updateSavingAutoContributionFields() {
      const eligible = ["installment", "free", "housing"].includes(app.$("#savingTypeSelect")?.value);
      window.WealthSavingsDialogController.renderSavingAutoContributionFields(app.$, {
        eligible,
        getBanks: (active, owner) =>
          window.WealthBankAccountOptions.selectSavingAutoContributionBanks(getRawBankAccounts(), active, owner),
      });
    }

    function updateSavingTypeFields() {
      updateSavingAutoContributionFields();
      const type = app.$("#savingTypeSelect")?.value || "deposit";
      window.WealthSavingsDialogController.renderSavingTypeFields(app.$, type);
    }

    function calcLoanPreview() {
      const { curBal, rate, repayType } = window.WealthSavingsDialogController.readLoanPreviewInputs();

      const monthlyRate = (rate / 100) / 12;
      const monthlyInterest = Math.round(curBal * monthlyRate);

      let monthlyPayment = monthlyInterest;
      if (repayType === 'amortizing' && curBal > 0 && monthlyRate > 0) {
        const factor = Math.pow(1 + monthlyRate, 12);
        monthlyPayment = Math.round(curBal * (monthlyRate * factor) / (factor - 1));
      } else if (repayType === 'principal' && curBal > 0) {
        monthlyPayment = Math.round(curBal / 12) + monthlyInterest;
      }

      bankingView.renderLoanPreview({ curBal, rate, monthlyInterest, monthlyPayment });
    }

    function refreshLoanOverdraftBankOptions(selectedValue = null) {
      const form = app.$("#loanAccountForm");
      const label = app.$("#loanOverdraftBankLabel");
      const select = app.$("#loanOverdraftBankSelect");
      if (!form || !label || !select) return;

      const loanType = form.querySelector("[name='loan_type']")?.value || "minus";
      const owner = form.querySelector("[name='owner']")?.value || "모두";
      const currentLoanId = form.querySelector("[name='id']")?.value || "";
      window.WealthSavingsDialogController.renderLoanOverdraftBankOptions(label, select, {
        visible: loanType === "minus",
        selectedValue,
        getOptions: (previousValue) => window.WealthBankAccountOptions.selectLoanOverdraftBanks(
          getRawBankAccounts(), getRawLoanAccounts(), { owner, currentLoanId, previousValue },
        ),
      });
    }

    function openLoanAccountDialog(loan = null) {
      window.WealthSavingsDialogController.openLoan({
        $: app.$, loan, currentOwner: app.currentOwner, rawBankAccounts: getRawBankAccounts(), refreshLoanOverdraftBankOptions,
        calcLoanPreview, refreshDialogKoreanHints: app.refreshDialogKoreanHints,
      });
    }

    function openIntegratedBankDialog() {
      const currentSavingsSubtab = getCurrentSavingsSubtab();
      if (currentSavingsSubtab === 'savings') {
        openSavingAccountDialog();
      } else if (currentSavingsSubtab === 'loans') {
        openLoanAccountDialog();
      } else {
        openBankAccountDialog();
      }
    }

    return {
      calcSavingInterestPreview,
      calcBankMinusPreview,
      openBankAccountDialog,
      openSavingAccountDialog,
      updateSavingAutoContributionFields,
      updateSavingTypeFields,
      calcLoanPreview,
      refreshLoanOverdraftBankOptions,
      openLoanAccountDialog,
      openIntegratedBankDialog,
    };
  }

  window.WealthBankingDialogPreviewController = Object.freeze({ create });
})();
