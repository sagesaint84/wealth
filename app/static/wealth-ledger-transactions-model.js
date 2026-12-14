(() => {
  'use strict';

  function filterTransactions(transactions, typeFilter, searchText) {
    const matches = window.WealthFormat.createTextMatcher(searchText);
    return transactions.filter(t => {
      if (typeFilter !== "all" && t.type !== typeFilter) return false;
      return [t.merchant, t.memo, t.category].some(value => matches(value || ""));
    });
  }

  window.WealthLedgerTransactionsModel = Object.freeze({ filterTransactions });
})();
