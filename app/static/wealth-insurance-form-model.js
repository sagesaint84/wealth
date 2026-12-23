(() => {
  'use strict';

  function editValues(item) {
    return {
      fields: {
        insurance_type: item.insurance_type || "protection",
        owner: item.owner || "모두",
        company_name: item.company_name || "",
        product_name: item.product_name || "",
        payment_status: item.payment_status || "paying",
        income_bracket: item.income_bracket || "40m_to_100m",
        ...(item.marginal_tax_rate ? { marginal_tax_rate: String(item.marginal_tax_rate) } : {}),
        monthly_premium: item.monthly_premium || "",
        total_paid_amount: item.total_paid_amount || "",
        expected_amount: item.expected_amount || "",
      },
      monthlyPayout: item.monthly_payout || "",
      payoutDuration: String(item.payout_duration_years || 20),
      datesAndMemo: {
        start_date: item.start_date || "",
        maturity_date: item.maturity_date || "",
        memo: item.memo || "",
      },
    };
  }

  function buildPayload(fd, yu_yearly_contributions) {
          const pType = fd.get("payout_type") || "lump_sum";
          const mPayout = Number(fd.get("monthly_payout")) || 0;
          const pYears = Number(fd.get("payout_duration_years")) || 20;
          const convertedTotal = Math.round(mPayout * 12 * pYears);

          return {
            id: fd.get("id") || undefined,
            insurance_type: fd.get("insurance_type") || "protection",
            owner: fd.get("owner") || "모두",
            company_name: fd.get("company_name") || "",
            product_name: fd.get("product_name") || "",
            payment_status: fd.get("payment_status") || "paying",
            income_bracket: fd.get("income_bracket") || "40m_to_100m",
            marginal_tax_rate: Number(fd.get("marginal_tax_rate")) || 26.4,
            monthly_premium: Number(fd.get("monthly_premium")) || 0,
            total_paid_amount: Number(fd.get("total_paid_amount")) || 0,
            expected_amount: pType === "monthly_pension" ? convertedTotal : (Number(fd.get("expected_amount")) || 0),
            payout_type: pType,
            monthly_payout: mPayout,
            payout_duration_years: pYears,
            converted_total_asset: pType === "monthly_pension" ? convertedTotal : (Number(fd.get("expected_amount")) || 0),
            start_date: fd.get("start_date") || "",
            maturity_date: fd.get("maturity_date") || "",
            memo: fd.get("memo") || "",
            yearly_contributions: yu_yearly_contributions,
          };

  }
  function yellowLimit(bracket) {
    return ({ under_40m: 5000000, "40m_to_100m": 3000000, over_100m: 2000000 })[bracket] || 3000000;
  }
  function nextYellowYear(records, currentYear = new Date().getFullYear()) {
    const years = records.map(row => String(row.year ?? '').trim())
      .filter(year => /^\d{4}$/.test(year) && Number(year) >= 1900)
      .map(Number);
    return years.length ? Math.max(...years) + 1 : currentYear;
  }
  function sortYellowYearsForDisplay(records) {
    return [...records].sort((a, b) => (Number(b.year) || 0) - (Number(a.year) || 0));
  }
  function validateYellowYears(records) {
    const seen = new Set();
    return records.map(row => {
      const year = String(row.year ?? '').trim();
      const amount = Number(row.deposit);
      if (!/^\d{4}$/.test(year) || Number(year) < 1900 || seen.has(year))
        throw new Error('연도는 중복 없이 4자리로 입력해 주세요.');
      if (String(row.deposit ?? '').trim() === '' || !Number.isFinite(amount) || amount < 0)
        throw new Error('납입액을 0원 이상으로 입력해 주세요.');
      seen.add(year);
      return { year, deposit: amount, is_deductible: row.is_deductible !== false };
    });
  }
  function yellowYearRows(records, bracket, rate) {
    const limit = yellowLimit(bracket);
    let cumulativeSaved = 0;
    const rows = records.map((yc, idx) => {
      const yr = yc.year ?? "";
      const dep = Number(yc.deposit || 0);
      const ded = yc.is_deductible !== false && String(yc.is_deductible) !== "false";
      const target = ded ? Math.min(dep, limit) : 0;
      const saved = ded ? Math.floor(target * (rate / 100)) : 0;
      if (ded) cumulativeSaved += saved;
      return { idx, yr, dep, ded, saved };
    });
    return { rows, cumulativeSaved };
  }
  window.WealthInsuranceFormModel = Object.freeze({ editValues, buildPayload, yellowLimit, yellowYearRows, nextYellowYear, validateYellowYears, sortYellowYearsForDisplay });
})();
