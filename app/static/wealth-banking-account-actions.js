(() => {
  "use strict";

  function create(app, {
    getBankAccounts, getSavingsAccounts, getLoanAccounts,
    openBankAccountDialog, openSavingAccountDialog, openLoanAccountDialog,
  }) {
    function editBankAccount(bankEditBtn) {
      const bid = bankEditBtn.dataset.bankEditId;
      const bank = getBankAccounts().find(b => b.id === bid);
      if (bank) openBankAccountDialog(bank);
    }

    async function deleteBankAccount(bankDelBtn) {
      const bid = bankDelBtn.dataset.bankDelId;
      await window.WealthOperationFeedback.confirmAndDelete(app, {
        confirmMessage: '이 은행 계좌를 삭제하시겠습니까?',
        request: () => app.api(`/api/bank-accounts/${bid}`, { method: 'DELETE' }),
        successMessage: '은행 계좌가 삭제되었습니다.',
      });
    }

    function editSavingAccount(savingEditBtn) {
      const sid = savingEditBtn.dataset.savingEditId;
      const saving = getSavingsAccounts().find(s => s.id === sid);
      if (saving) openSavingAccountDialog(saving);
    }

    async function deleteSavingAccount(savingDelBtn) {
      const sid = savingDelBtn.dataset.savingDelId;
      await window.WealthOperationFeedback.confirmAndDelete(app, {
        confirmMessage: '이 예·적금 상품을 삭제하시겠습니까?',
        request: () => app.api(`/api/savings-accounts/${sid}`, { method: 'DELETE' }),
        successMessage: '예·적금 상품이 삭제되었습니다.',
      });
    }

    function editLoanAccount(loanEditBtn) {
      const lid = loanEditBtn.dataset.loanEditId;
      const loan = getLoanAccounts().find(l => l.id === lid);
      if (loan) openLoanAccountDialog(loan);
    }

    async function deleteLoanAccount(loanDelBtn) {
      const lid = loanDelBtn.dataset.loanDelId;
      await window.WealthOperationFeedback.confirmAndDelete(app, {
        confirmMessage: '이 대출·마이너스통장 항목을 삭제하시겠습니까?',
        request: () => app.api(`/api/loan-accounts/${lid}`, { method: 'DELETE' }),
        successMessage: '대출·마이너스통장이 삭제되었습니다.',
      });
    }

    return {
      editBankAccount, deleteBankAccount,
      editSavingAccount, deleteSavingAccount,
      editLoanAccount, deleteLoanAccount,
    };
  }

  window.WealthBankingAccountActions = { create };
})();
