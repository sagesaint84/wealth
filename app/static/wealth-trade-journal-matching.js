(() => {
  'use strict';
  function compatible(plan, row) {
    return ['owner','market','currency','code'].every(k => plan[k] === row[k]) &&
      (plan.account_id === null || plan.account_id === row.account_id);
  }

  window.WealthTradeJournalMatching = Object.freeze({compatible});
})();
