(() => {
  "use strict";

  function create(app) {
    const securitiesAccountsView = window.WealthSecuritiesAccountsView.create({
      html: app.html, number: app.number, signClass: app.signClass, maskBrokerAccountNo: app.maskBrokerAccountNo, accountReorder: window.WealthAccountReorder,
    });
    function renderAccounts(items) {
      const container = app.$("#accountList");
      if (!container) return;
      if (!items || !items.length) {
        securitiesAccountsView.renderEmpty(container);
        return;
      }
      const displayGroups = window.WealthSecuritiesAccountListModel.prepareGroups(items, {
        calculateOwnerYearPensionTaxBenefits: (accounts) => app.calculateOwnerYearPensionTaxBenefits(accounts),
        isAccountTaxDeductible: (account) => app.isAccountTaxDeductible(account),
        readUsdRate: () => Number(app.dashboard?.fx_rates?.USD || app.dashboard?.summary?.usd_krw_rate || app.rawDashboard?.summary?.usd_krw_rate || 1400),
      });
      securitiesAccountsView.renderAccounts(container, displayGroups);
    }

    // ── 4-1. 예·적금, 일반 은행 계좌 및 대출·마이너스통장 ───────────────────────
    let rawBankAccounts = [];
    let rawSavingsAccounts = [];
    let rawLoanAccounts = [];
    let currentSavingsSubtab = 'all'; // 'all' (전체) | 'banks' (자유) | 'savings' (예·적금) | 'loans' (대출)

    const LOAN_TYPE_LABELS = {
      minus: "마이너스통장",
      credit: "신용대출",
      mortgage: "담보대출",
      etc: "기타 대출",
    };

    const REPAYMENT_TYPE_LABELS = {
      bullet: "만기일시상환",
      amortizing: "원리금균등",
      principal: "원금균등",
    };

    const bankingView = window.WealthBankingView.create({ $: app.$, document, html: app.html, number: app.number, maskBrokerAccountNo: app.maskBrokerAccountNo, getSavingsContributions: () => window.WealthSavingsContributions });

    function renderSavings(savingsList, bankList, loanList, owner = '모두') {
      rawSavingsAccounts = savingsList || [];
      rawBankAccounts = bankList || [];
      if (Array.isArray(loanList)) {
        rawLoanAccounts = loanList;
      } else if (typeof loanList === 'string') {
        owner = loanList;
      }
      renderSavingsWithOwner(owner);
    }

    function renderSavingsWithOwner(owner = '모두') {
      const o = owner || app.currentOwner || '모두';
      const lists = window.WealthBankingListModel.prepareBankingLists({
        rawSavingsAccounts, rawBankAccounts, rawLoanAccounts, owner: o, currentSavingsSubtab,
      });
      bankingView.updateSummary(lists.summary);
      const rows = lists.prepareRows();

      const savingsGrid = app.$("#savingsGrid");
      if (savingsGrid) {
        bankingView.renderSavings(savingsGrid, rows.createSavingsRows());
      }

      const banksWrap = app.$("#banksListWrap");
      if (banksWrap) {
        bankingView.renderBanks(banksWrap, rows.createBankRows());
      }

      const loansGrid = app.$("#loansGrid");
      if (loansGrid) {
        bankingView.renderLoans(loansGrid, rows.createLoanRows(), LOAN_TYPE_LABELS, REPAYMENT_TYPE_LABELS);
      }
      window.WealthAccountReorder?.rendered('banking');
    }

    const bankingDialogPreview = window.WealthBankingDialogPreviewController.create(app, {
      bankingView,
      getRawBankAccounts: () => rawBankAccounts,
      getRawLoanAccounts: () => rawLoanAccounts,
      getCurrentSavingsSubtab: () => currentSavingsSubtab,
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
      window.WealthSecuritiesAuxDialogController.create(app, {
        onImport: importAccounts,
        onSaveCash: saveAccountCash,
      });

    const { saveEditAccount, saveNewAccount } = window.WealthSecuritiesAccountSaveController.create(app, {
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

    function renderAccountYearlyFormRows(form = document.getElementById("accountEditForm")) {
      const container = form?.querySelector("#accountYearlyList");
      if (!container) return;

      const accType = form.querySelector(".account-type-select")?.value || "pension_savings";
      const defaultIncomeLvl = form.querySelector(".pension-income-level")?.value || "low";
      const accountCurrentYearlyList = securitiesDialog.getYearlyEntries();
      const { rows, cumulativeSaved, cumulativeDeposit } = window.WealthSecuritiesTaxDisplayModel.prepareYearlyRows(
        accountCurrentYearlyList, { accType, defaultIncomeLvl },
      );

      app.accountYearlyView.render(form, container, rows, { cumulativeSaved, cumulativeDeposit });
    }

    function updateAccountTaxBenefitFields(form) {
      if (!form) return;
      const accType = form.querySelector(".account-type-select")?.value || "general";
      const isPension = accType === "pension_savings" || accType === "irp";
      app.accountYearlyView.setTaxBenefitVisibility(form, isPension);

      if (isPension) {
        const isDeductible = form.querySelector(".pension-tax-deductible")?.value !== "false";
        const annualDep = Number(form.querySelector(".pension-annual-deposit")?.value) || 0;
        const isaTr = Number(form.querySelector(".pension-isa-transfer")?.value) || 0;
        const incomeLvl = form.querySelector(".pension-income-level")?.value || "low";
        const preview = window.WealthSecuritiesTaxDisplayModel.prepareTaxPreview({
          accType, isDeductible, annualDep, isaTr, incomeLvl,
        });
        app.accountYearlyView.renderTaxBenefit(form, preview);
      }
    }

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

    const { bindAccountList, editAccountFromRow } = window.WealthSecuritiesAccountListController.create(app, {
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
      getBankAccounts: () => rawBankAccounts,
      getSavingsAccounts: () => rawSavingsAccounts,
      getLoanAccounts: () => rawLoanAccounts,
      openBankAccountDialog,
      openSavingAccountDialog,
      openLoanAccountDialog,
    });

    function selectSavingsSubtab(subtabBtn) {
      currentSavingsSubtab = subtabBtn.dataset.subtab;
      renderSavingsWithOwner(app.currentOwner);
    }

    async function importAccounts(runtime, form, file) {
      const formData = new FormData(); formData.append("file", file);
      try {
        const result = await runtime.api("/api/import-accounts", { method: "POST", body: formData });
        form.closest("dialog")?.close(); form.reset();
        runtime.toast(`증권계좌 ${result.created || 0}개를 추가했습니다.${result.duplicates ? ` 중복 ${result.duplicates}건은 건너뛰었습니다.` : ""}`);
        await runtime.loadDashboard();
      } catch (error) { runtime.toast(error.message, true); }
    }

    async function saveAccountCash(runtime, form) {
      const accountId = form.dataset.accountId;
      const cashKrw = Number(form.cash_krw.value || 0);
      const cashUsd = Number(form.cash_usd.value || 0);
      try {
        const res = await runtime.api(`/api/accounts/${accountId}/cash`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ cash_krw: cashKrw, cash_usd: cashUsd })
        });
        form.closest("dialog")?.close();
        runtime.toast(res.message);
        await runtime.loadDashboard();
      } catch (err) {
        runtime.toast(err.message, true);
      }
    }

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
      get rawBankAccounts() { return rawBankAccounts; },
      get rawSavingsAccounts() { return rawSavingsAccounts; },
      get rawLoanAccounts() { return rawLoanAccounts; },
      loanTypeLabels: LOAN_TYPE_LABELS,
    };
  }

  window.WealthAccountFeatureController = { create };
})();
