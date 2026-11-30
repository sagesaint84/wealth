(() => {
  "use strict";

  function prepareGroups(items, { calculateOwnerYearPensionTaxBenefits, isAccountTaxDeductible, readUsdRate }) {
    const accountTaxBenefits = calculateOwnerYearPensionTaxBenefits(items);
    const groups = new Map();
    items.forEach((item) => {
      const current = groups.get(item.broker) || { broker: item.broker, count: 0, items: [] };
      current.count += 1;
      current.items.push(item);
      groups.set(item.broker, current);
    });
    return [...groups.values()].map(group => ({
      broker: group.broker,
      count: group.count,
      items: group.items.map(account => {
        const stockVal = Number(account.stock_value_krw || 0);
        const cashKrw = Number(account.cash_krw || 0);
        const cashUsd = Number(account.cash_usd || 0);
        const usdRate = readUsdRate();
        const cashTotalKrw = account.cash_total_krw !== undefined && account.cash_total_krw !== null
          ? Number(account.cash_total_krw)
          : (cashKrw + cashUsd * usdRate);
        const totalVal = Number(account.market_value_krw !== undefined ? account.market_value_krw : (stockVal + cashTotalKrw));
        const profitVal = Number(account.profit_krw || 0);

        const accountType = String(account.account_type || "").toLowerCase();
        const accountName = String(account.name || account.account_name || "").toLowerCase();
        const aType = accountType.startsWith("irp") || accountName.includes("irp")
          ? "irp"
          : (accountType.startsWith("pension_savings") || accountName.includes("연금")
            ? "pension_savings"
            : (accountType === "isa" || accountName.includes("isa") ? "isa" : "general"));
        const isTaxDeductible = isAccountTaxDeductible(account);

        let pension = null;
        if (aType === "pension_savings" || aType === "irp") {
          const dep = Number(account.annual_deposit) || 0;
          const ownerKey = String(account.owner || "모두");
          const currentSaved = accountTaxBenefits.current.byOwner[ownerKey]?.taxSaved || 0;
          const accountKey = String(account.id || '');
          const cumSaved = accountTaxBenefits.cumulative.byAccount[accountKey]?.taxSaved || 0;
          const rate = isTaxDeductible ? (account.income_level === "high" ? 13.2 : 16.5) : null;
          pension = { dep, currentSaved, cumSaved, rate };
        }
        return { account, stockVal, cashKrw, cashUsd, cashTotalKrw, totalVal, profitVal, aType, isTaxDeductible, pension };
      }),
    }));
  }

  window.WealthSecuritiesAccountListModel = Object.freeze({ prepareGroups });
})();
