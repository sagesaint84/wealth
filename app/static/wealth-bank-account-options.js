(() => {
  "use strict";

  function render(select, accounts, { placeholder, separator = " ", preserveMissingLabels = false, emptyMissingId = false }) {
    window.WealthSelectOptionsView.replace(select, entries(accounts, {
      separator,preserveMissingLabels,emptyMissingId
    }), placeholder);
  }

  function entries(accounts, {
    separator = " ", preserveMissingLabels = false, emptyMissingId = false,
    nameFor, ownerFor = account => ` (${account.owner || "모두"})`,
    suffixFor = () => "", dataFor, selectedValue
  } = {}) {
    return accounts.map(account => {
      const bankName = preserveMissingLabels ? account.bank_name : (account.bank_name ?? "");
      const accountName = preserveMissingLabels ? account.account_name : (account.account_name ?? "");
      const name = nameFor ? nameFor(account) : `${bankName}${separator}${accountName}`;
      const option = {
        value: emptyMissingId ? (account.id ?? "") : account.id,
        label: name + ownerFor(account) + suffixFor(account)
      };
      if (selectedValue !== undefined) option.defaultSelected = account.id === selectedValue;
      if (dataFor) option.data = dataFor(account,name);
      return option;
    });
  }

  function selectSavingAutoContributionBanks(rawBankAccounts, active, owner) {
    return rawBankAccounts.filter(b => !active || ((b.currency || "KRW") === "KRW"
      && (owner === "모두" || [owner, "모두"].includes(b.owner || "모두"))));
  }

  function selectLoanOverdraftBanks(rawBankAccounts, rawLoanAccounts, { owner, currentLoanId, previousValue }) {
    const occupiedBankIds = new Set(
      rawLoanAccounts
        .filter(l => l.id !== currentLoanId && l.loan_type === "minus" && l.overdraft_bank_account_id)
        .map(l => l.overdraft_bank_account_id)
    );
    const eligibleBanks = rawBankAccounts.filter(b =>
      String(b.currency || "KRW").toUpperCase() === "KRW" &&
      Number(b.balance || 0) >= 0 &&
      (b.owner || "모두") === owner &&
      !occupiedBankIds.has(b.id)
    );
    const value = eligibleBanks.some(b => b.id === previousValue) ? previousValue : "";
    return { banks: eligibleBanks, value };
  }

  window.WealthBankAccountOptions = { render, entries, selectSavingAutoContributionBanks, selectLoanOverdraftBanks };
})();
