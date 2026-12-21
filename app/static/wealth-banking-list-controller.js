(() => {
  "use strict";

  function create(app) {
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

    function replaceData(savingsList, bankList, loanList) {
      rawSavingsAccounts = savingsList || [];
      rawBankAccounts = bankList || [];
      if (Array.isArray(loanList)) {
        rawLoanAccounts = loanList;
      }
    }

    function renderSavings(savingsList, bankList, loanList, owner = '모두', paint = true) {
      replaceData(savingsList, bankList, loanList);
      if (typeof loanList === 'string') owner = loanList;
      if (paint) renderSavingsWithOwner(owner);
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

    function selectSavingsSubtab(subtabBtn) {
      currentSavingsSubtab = subtabBtn.dataset.subtab;
      renderSavingsWithOwner(app.currentOwner);
    }

    return {
      bankingView,
      replaceData,
      renderSavings,
      renderSavingsWithOwner,
      selectSavingsSubtab,
      get rawBankAccounts() { return rawBankAccounts; },
      get rawSavingsAccounts() { return rawSavingsAccounts; },
      get rawLoanAccounts() { return rawLoanAccounts; },
      get currentSavingsSubtab() { return currentSavingsSubtab; },
      loanTypeLabels: LOAN_TYPE_LABELS,
    };
  }

  window.WealthBankingListController = Object.freeze({ create });
})();
