(() => {
  "use strict";

  function create(app) {
    // ── 4-1. 예·적금, 일반 은행 계좌 및 대출·마이너스통장 ───────────────────────
    const bankingList = window.WealthBankingListController.create(app);
    const { renderSavings, renderSavingsWithOwner, selectSavingsSubtab } = bankingList;

    const bankingDialogPreview = window.WealthBankingDialogPreviewController.create(app, {
      bankingView: bankingList.bankingView,
      getRawBankAccounts: () => bankingList.rawBankAccounts,
      getRawLoanAccounts: () => bankingList.rawLoanAccounts,
      getCurrentSavingsSubtab: () => bankingList.currentSavingsSubtab,
    });
    const {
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
    } = bankingDialogPreview;

    const { openAccountCashDialog, bindAccountImport, bindAccountCash } =
      window.WealthSecuritiesAuxDialogController.create(app);

    const { saveEditAccount, saveNewAccount } = window.WealthSecuritiesAccountSaveController.create(app, {
      getSecuritiesDialog: () => securitiesDialog,
    });

    const { renderAccountYearlyFormRows, updateAccountTaxBenefitFields } = window.WealthSecuritiesTaxFormController.create(app, {
      getSecuritiesDialog: () => securitiesDialog,
    });

    const securitiesDialog = window.WealthSecuritiesAccountDialogController.create(app, {
      renderAccountYearlyFormRows, updateAccountTaxBenefitFields,
      onSaveEdit: saveEditAccount, onSaveAdd: saveNewAccount,
    });
    const {
      openAccountAddDialog, openAccountEditDialog, bindSaveButtons, bindSecuritiesTaxPreview,
      bindSecuritiesYearlyForm, resetAddAccountYearlyBtn, setEditingAccountYearlyBtn, handleAddAccountYearly,
    } = securitiesDialog;

    const { bindBankForms, bindLoanForm } = window.WealthBankingFormController.create(app, {
      openSavingAccountDialog,
      openBankAccountDialog,
      openLoanAccountDialog,
      updateSavingTypeFields,
      calcSavingInterestPreview,
      calcBankMinusPreview,
      calcLoanPreview,
      refreshLoanOverdraftBankOptions,
    });

    const { toggleSecuritiesAccountTax, deleteSecuritiesAccount } = window.WealthSecuritiesAccountActions.create(app);

    const { renderAccounts, bindAccountList, editAccountFromRow } = window.WealthSecuritiesAccountListController.create(app, {
      onToggleTax: toggleSecuritiesAccountTax,
      onOpenCash: openAccountCashDialog,
      onDeleteAccount: deleteSecuritiesAccount,
      onEditAccount: openAccountEditDialog,
    });

    const {
      editBankAccount, deleteBankAccount,
      editSavingAccount, deleteSavingAccount,
      editLoanAccount, deleteLoanAccount,
    } = window.WealthBankingAccountActions.create(app, {
      getBankAccounts: () => bankingList.rawBankAccounts,
      getSavingsAccounts: () => bankingList.rawSavingsAccounts,
      getLoanAccounts: () => bankingList.rawLoanAccounts,
      openBankAccountDialog,
      openSavingAccountDialog,
      openLoanAccountDialog,
    });

    return {
      publicActions: {
        renderAccounts,
        renderSavings,
        renderSavingsWithOwner,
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
        openAccountCashDialog,
        renderAccountYearlyFormRows,
        updateAccountTaxBenefitFields,
        resetAddAccountYearlyBtn,
        setEditingAccountYearlyBtn,
        handleAddAccountYearly,
        openAccountEditDialog,
        saveEditAccount,
        saveNewAccount,
      },
      actions: {
        bindBankForms,
        bindSecuritiesTaxPreview,
        bindLoanForm,
        bindAccountList,
        bindSaveButtons,
        bindAccountCash,
        bindAccountImport,
        openAccountAddDialog,
        editAccountFromRow,
        editLoanAccount,
        deleteLoanAccount,
        selectSavingsSubtab,
        editSavingAccount,
        deleteSavingAccount,
        editBankAccount,
        deleteBankAccount,
        bindSecuritiesYearlyForm,
      },
      get rawBankAccounts() { return bankingList.rawBankAccounts; },
      replaceBankingData: bankingList.replaceData,
      get rawSavingsAccounts() { return bankingList.rawSavingsAccounts; },
      get rawLoanAccounts() { return bankingList.rawLoanAccounts; },
      loanTypeLabels: bankingList.loanTypeLabels,
    };
  }

  window.WealthAccountFeatureController = { create };
})();
