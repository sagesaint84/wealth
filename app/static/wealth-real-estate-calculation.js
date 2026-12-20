(() => {
  'use strict';

  function calculatePreview({ pType, purch, curr, dep, loanBal }) {
    let netEquity = 0;
    let profit = 0;
    let profitRate = "0.0";

    if (pType === 'own') {
      netEquity = curr - loanBal;
      if (purch > 0) {
        profit = curr - purch;
        profitRate = ((profit / purch) * 100).toFixed(1);
      }
    } else if (pType === 'rental') {
      netEquity = curr - (dep + loanBal);
      if (purch > 0) {
        profit = curr - purch;
        profitRate = ((profit / purch) * 100).toFixed(1);
      }
    } else {
      netEquity = dep - loanBal;
    }
    return { netEquity, profit, profitRate, pType };
  }

  window.WealthRealEstateCalculation = { calculatePreview };
})();
