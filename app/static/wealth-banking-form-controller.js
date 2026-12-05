(() => {
  "use strict";

  function create(app, {
    openSavingAccountDialog,
    openBankAccountDialog,
    openLoanAccountDialog,
    updateSavingTypeFields,
    calcSavingInterestPreview,
    calcBankMinusPreview,
    calcLoanPreview,
    refreshLoanOverdraftBankOptions,
  }) {
    function bindBankForms() {
      window.WealthSavingsDialogController.bindCategorySwitchers({
        closeDialog: id => app.closeDialog(id),
        openSavingAccountDialog,
        openLoanAccountDialog,
        openBankAccountDialog,
      });

      const savingForm = app.$("#savingAccountForm");
      if (savingForm) {
        window.WealthSavingsDialogController.bindSavingInputs({
          savingForm, updateSavingTypeFields, calcSavingInterestPreview,
        });

        window.WealthSavingsDialogController.bindFormSubmit(savingForm, async (savingForm) => {
          const payload = window.WealthBankingFormPayloadModel.fromSavingForm(savingForm, { $: app.$ });
          await window.WealthOperationFeedback.saveJsonForm(app, payload, {
            endpoint: "/api/savings-accounts",
            dialogId: "savingAccountDialog",
            successMessage: "예·적금 상품이 저장되었습니다.",
            errorFallback: "예·적금 저장 실패",
          });
        });
      }

      const bankForm = app.$("#bankAccountForm");
      if (bankForm) {
        window.WealthSavingsDialogController.bindFormSubmit(bankForm, async (bankForm) => {
          const payload = window.WealthBankingFormPayloadModel.fromBankForm(bankForm);
          await window.WealthOperationFeedback.saveJsonForm(app, payload, {
            endpoint: "/api/bank-accounts",
            dialogId: "bankAccountDialog",
            successMessage: "자유입출금 통장(마통) 정보가 저장되었습니다.",
            errorFallback: "통장 저장 실패",
          });
        });

        window.WealthSavingsDialogController.bindBankInputs(calcBankMinusPreview);
      }
    }

    function bindLoanForm() {
      const loanForm = app.$("#loanAccountForm");
      if (loanForm) {
        window.WealthSavingsDialogController.bindFormSubmit(loanForm, async (loanForm) => {
          const payload = window.WealthBankingFormPayloadModel.fromLoanForm(loanForm);
          await window.WealthOperationFeedback.saveJsonForm(app, payload, {
            endpoint: "/api/loan-accounts",
            dialogId: "loanAccountDialog",
            successMessage: "대출·마이너스통장이 저장되었습니다.",
            errorFallback: "대출·마이너스통장 저장 실패",
          });
        });

        window.WealthSavingsDialogController.bindLoanInputs(calcLoanPreview, refreshLoanOverdraftBankOptions);
      }
    }

    return { bindBankForms, bindLoanForm };
  }

  window.WealthBankingFormController = Object.freeze({ create });
})();
