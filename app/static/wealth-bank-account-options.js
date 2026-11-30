(() => {
  "use strict";

  function render(select, accounts, { placeholder, separator = " ", preserveMissingLabels = false, emptyMissingId = false }) {
    const document = select.ownerDocument;
    const placeholderOption = document.createElement("option");
    placeholderOption.value = "";
    placeholderOption.textContent = placeholder;
    const options = document.createDocumentFragment();
    options.append(placeholderOption);
    for (const account of accounts) {
      const option = document.createElement("option");
      const bankName = preserveMissingLabels ? account.bank_name : (account.bank_name ?? "");
      const accountName = preserveMissingLabels ? account.account_name : (account.account_name ?? "");
      option.value = emptyMissingId ? (account.id ?? "") : account.id;
      option.textContent = `${bankName}${separator}${accountName} (${account.owner || "모두"})`;
      options.append(option);
    }
    select.replaceChildren(options);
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

  window.WealthBankAccountOptions = { render, selectSavingAutoContributionBanks, selectLoanOverdraftBanks };
})();
