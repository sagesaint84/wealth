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
        $: app.$, saving, currentOwner: app.currentOwner, rawBankAccounts,
        isHousingSaving: () => saving ? (saving.saving_type === "housing" || !saving.end_date) : false,
        updateSavingTypeFields, calcSavingInterestPreview, refreshDialogKoreanHints: app.refreshDialogKoreanHints,
      });
    }

    function updateSavingAutoContributionFields() {
      const eligible = ["installment", "free", "housing"].includes(app.$("#savingTypeSelect")?.value);
      window.WealthSavingsDialogController.renderSavingAutoContributionFields(app.$, {
        eligible,
        getBanks: (active, owner) =>
          window.WealthBankAccountOptions.selectSavingAutoContributionBanks(rawBankAccounts, active, owner),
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
          rawBankAccounts, rawLoanAccounts, { owner, currentLoanId, previousValue },
        ),
      });
    }

    function openLoanAccountDialog(loan = null) {
      window.WealthSavingsDialogController.openLoan({
        $: app.$, loan, currentOwner: app.currentOwner, rawBankAccounts, refreshLoanOverdraftBankOptions,
        calcLoanPreview, refreshDialogKoreanHints: app.refreshDialogKoreanHints,
      });
    }

    function openIntegratedBankDialog() {
      if (currentSavingsSubtab === 'savings') {
        openSavingAccountDialog();
      } else if (currentSavingsSubtab === 'loans') {
        openLoanAccountDialog();
      } else {
        openBankAccountDialog();
      }
    }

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

          try {
            await app.api("/api/savings-accounts", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(payload),
            });
            await window.WealthOperationFeedback.finishFormSave(app, "savingAccountDialog", "예·적금 상품이 저장되었습니다.");
          } catch (err) {
            window.WealthOperationFeedback.reportFormSaveError(app, err, "예·적금 저장 실패");
          }
        });
      }

      const bankForm = app.$("#bankAccountForm");
      if (bankForm) {
        window.WealthSavingsDialogController.bindFormSubmit(bankForm, async (bankForm) => {
          const payload = window.WealthBankingFormPayloadModel.fromBankForm(bankForm);

          try {
            await app.api("/api/bank-accounts", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(payload),
            });
            await window.WealthOperationFeedback.finishFormSave(app, "bankAccountDialog", "자유입출금 통장(마통) 정보가 저장되었습니다.");
          } catch (err) {
            window.WealthOperationFeedback.reportFormSaveError(app, err, "통장 저장 실패");
          }
        });

        window.WealthSavingsDialogController.bindBankInputs(calcBankMinusPreview);
      }
    }

    function bindLoanForm() {
      const loanForm = app.$("#loanAccountForm");
      if (loanForm) {
        window.WealthSavingsDialogController.bindFormSubmit(loanForm, async (loanForm) => {
          const payload = window.WealthBankingFormPayloadModel.fromLoanForm(loanForm);

          try {
            await app.api("/api/loan-accounts", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(payload),
            });
            await window.WealthOperationFeedback.finishFormSave(app, "loanAccountDialog", "대출·마이너스통장이 저장되었습니다.");
          } catch (err) {
            window.WealthOperationFeedback.reportFormSaveError(app, err, "대출·마이너스통장 저장 실패");
          }
        });

        window.WealthSavingsDialogController.bindLoanInputs(calcLoanPreview, refreshLoanOverdraftBankOptions);
      }
    }

    async function toggleSecuritiesAccountTax(acct, accId) {
      const currentDed = app.isAccountTaxDeductible(acct);
      const newDed = !currentDed;
      const acctName = acct.name || "";
      acct.tax_deductible = newDed;
      if (app.rawDashboard && Array.isArray(app.rawDashboard.accounts)) {
        const rAcct = app.rawDashboard.accounts.find(a => a.id === accId);
        if (rAcct) { rAcct.tax_deductible = newDed; }
      }
      if (app.dashboard && Array.isArray(app.dashboard.accounts)) {
        const dAcct = app.dashboard.accounts.find(a => a.id === accId);
        if (dAcct) { dAcct.tax_deductible = newDed; }
      }
      app.renderWithOwner(app.rawDashboard || app.dashboard, app.currentOwner);
      try {
        await app.api(`/api/accounts/${accId}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            broker: acct.broker,
            name: acctName,
            owner: acct.owner || "모두",
            account_type: acct.account_type || "pension_savings",
            tax_deductible: newDed,
            income_level: acct.income_level || "low",
            annual_deposit: Number(acct.annual_deposit) || 0,
            isa_transfer_amount: Number(acct.isa_transfer_amount) || 0,
            isa_transfer_year: acct.isa_transfer_year || "2026",
            yearly_contributions: acct.yearly_contributions || []
          })
        });
        app.toast(`[${acctName}] ${newDed ? '🎯 세액공제 신청' : '🌿 세액공제 제외(비공제)'}으로 전환되었습니다.`);
        await app.loadDashboard();
      } catch (err) {
        alert(`전환 실패: ${err.message}`);
        await app.loadDashboard();
      }
    }

    async function deleteSecuritiesAccount(delBtn) {
      if (confirm("이 계좌를 삭제할까요? 연결된 보유종목도 함께 삭제됩니다.")) {
        await app.action(delBtn, () => app.api(`/api/accounts/${delBtn.dataset.accountDelId}`, { method: "DELETE" }));
      }
    }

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
