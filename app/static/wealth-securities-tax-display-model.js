(() => {
  "use strict";

  function sortYearlyEntries(entries) {
    entries.sort((a, b) => Number(b.year || 0) - Number(a.year || 0));
  }

  function normalizeYearlyEntryValues(entry, defaultIncomeLvl) {
    return {
      deposit: Number(entry.deposit || 0),
      is_deductible: entry.is_deductible !== false && String(entry.is_deductible) !== "false",
      income_level: entry.income_level || defaultIncomeLvl,
    };
  }

  function findYearlyEntry(entries, year, normalizeYear) {
    return entries.find(entry => normalizeYear(entry.year) === year);
  }

  function upsertYearlyEntry(entries, year, values, { normalizeYear, allowInsert = true }) {
    const existing = findYearlyEntry(entries, year, normalizeYear);
    if (existing) {
      Object.assign(existing, values);
    } else if (allowInsert) {
      entries.push({ year, ...values });
      return true;
    }
    return false;
  }

  function prepareYearlyRows(entries, { accType, defaultIncomeLvl }) {
    const baseLimit = accType === "pension_savings" ? 6000000 : 9000000;

    let cumulativeSaved = 0;
    let cumulativeDeposit = 0;

    let rows = [];
    if (entries?.length) {
      // Keep row indices aligned with the editable entries.
      sortYearlyEntries(entries);

      rows = entries.map((yc, idx) => {
        const yr = String(yc.year || "").trim();
        const { deposit: dep, is_deductible: isDed, income_level: incLvl } =
          normalizeYearlyEntryValues(yc, defaultIncomeLvl);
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

  window.WealthSecuritiesTaxDisplayModel = Object.freeze({
    prepareYearlyRows, prepareTaxPreview, sortYearlyEntries, normalizeYearlyEntryValues, findYearlyEntry, upsertYearlyEntry,
  });
})();
