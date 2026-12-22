(() => {
  'use strict';

  function filterTransactions(transactions, typeFilter, searchText) {
    const matches = window.WealthFormat.createTextMatcher(searchText);
    return transactions.filter(t => {
      if (typeFilter !== "all" && t.type !== typeFilter) return false;
      return [t.merchant, t.memo, t.category].some(value => matches(value || ""));
    });
  }

  function validateInput({ amountVal, merchantVal }) {
      if (!amountVal || amountVal <= 0) {
        return ("금액을 0원보다 크게 입력해 주세요.");
      }
      if (!merchantVal) {
        return ("내용(가맹점)을 입력해 주세요.");
      }

    return null;
  }

  function buildPayload({ txId, newTxId, mirror, dateVal, typeVal, amountVal, categoryVal, ownerVal,
    payMethodVal, cardIdVal, cardNameVal, isCard, accountIdVal, accountNameVal, merchantVal, memoVal }) {
      return {
        ...(txId ? {} : {id: newTxId}),
        mirror_to_dividend_interest: mirror,
        date: dateVal,
        type: typeVal,
        amount: amountVal,
        category: categoryVal,
        owner: ownerVal,
        pay_method: payMethodVal,
        card_id: cardIdVal,
        card_name: cardNameVal,
        is_card_payment: isCard,
        account_id: accountIdVal,
        account_name: accountNameVal,
        merchant: merchantVal,
        memo: memoVal
      };
  }

  window.WealthLedgerTransactionsModel = Object.freeze({ filterTransactions, buildPayload, validateInput });
})();
