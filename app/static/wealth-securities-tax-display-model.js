(() => {
  "use strict";

  function prepareYearlyRows(entries, { accType, defaultIncomeLvl }) {
    const baseLimit = accType === "pension_savings" ? 6000000 : 9000000;

    let cumulativeSaved = 0;
    let cumulativeDeposit = 0;

    let rows = [];
    if (entries?.length) {
      // Keep row indices aligned with the editable entries.
      entries.sort((a, b) => Number(b.year || 0) - Number(a.year || 0));

      rows = entries.map((yc, idx) => {
        const yr = String(yc.year || "").trim();
        const dep = Number(yc.deposit || 0);
        const isDed = yc.is_deductible !== false && String(yc.is_deductible) !== "false";
        const incLvl = yc.income_level || defaultIncomeLvl;
        const rate = incLvl === "high" ? 13.2 : 16.5;
        const target = isDed ? Math.min(dep, baseLimit) : 0;
        const saved = isDed ? Math.floor(target * (rate / 100)) : 0;

        cumulativeDeposit += dep;
        if (isDed) cumulativeSaved += saved;

        return { idx, yr, dep, isDed, rate, saved };
      });
    }

    return { rows, cumulativeSaved, cumulativeDeposit };
  }

  function prepareTaxPreview({ accType, isDeductible, annualDep, isaTr, incomeLvl }) {
    const rate = incomeLvl === "low" ? 16.5 : 13.2;

    const baseLimit = isDeductible ? (accType === "pension_savings" ? 6000000 : 9000000) : 0;
    const baseTarget = Math.min(annualDep, baseLimit);
    const isaTarget = Math.min(isaTr * 0.10, 3000000);
    const totalTarget = baseTarget + isaTarget;
    const totalRefund = Math.floor(totalTarget * (rate / 100));

    const refund = isDeductible ? totalRefund : Math.floor(isaTarget * (rate / 100));
    return { isDeductible, isaTarget, annualDep, rate, refund };
  }

  window.WealthSecuritiesTaxDisplayModel = Object.freeze({ prepareYearlyRows, prepareTaxPreview });
})();
