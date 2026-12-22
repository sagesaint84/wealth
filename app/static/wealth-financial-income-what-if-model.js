(() => {
  'use strict';
  const { numberValue, boolValue } = window.WealthFormValues;
  function create({ currentOwnerValue }) {
  function buildHighDividendScenario() {
    if (!boolValue('fiWhatIfHighDividendEnabled')) return null;
    return {
      special_dividend_income_krw: numberValue('fiWhatIfHighDividendAmount'),
      high_dividend_company_confirmed: boolValue('fiWhatIfHighDividendConfirmed'),
      separate_taxation_requested: boolValue('fiWhatIfHighDividendRequested'),
    };
  }

  function buildDashboardCashflowScenario() {
    if (boolValue('fiWhatIfInvestmentEnabled')) return null;
    const assetType = document.getElementById('fiWhatIfAfterTaxAssetType')?.value || '';
    const extraDividend = numberValue('fiWhatIfExtraDividend');
    if (!assetType || !(extraDividend > 0)) return null;
    return {
      asset_type: assetType,
      annual_distribution_krw: extraDividend,
      annual_realized_gain_krw: 0,
      existing_corporate_taxable_income_krw: 0,
      corporate_deductible_expenses_krw: 0,
      corporation_to_owner_distribution_krw: 0,
      domestic_dividend_exclusion_eligible: false,
      domestic_dividend_ownership_pct: 0,
      domestic_dividend_holding_months: 0,
      us_treaty_parent_rate_qualified: false,
      foreign_subsidiary_exclusion_qualified: false,
      foreign_ownership_pct: 0,
    };
  }

  function buildInvestmentScenario() {
    const dashboardScenario = buildDashboardCashflowScenario();
    if (dashboardScenario) return dashboardScenario;
    if (!boolValue('fiWhatIfInvestmentEnabled')) return null;
    const assetType = document.getElementById('fiWhatIfAssetType')?.value || 'domestic_dividend_stock';
    const etfInput = document.getElementById('fiWhatIfEtfTaxGain');
    const useQuickTrading = boolValue('fiWhatIfUseQuickTrading');
    let realizedGain = numberValue('fiWhatIfRealizedGain');
    if (useQuickTrading && assetType === 'us_direct' && realizedGain === 0) {
      realizedGain = numberValue('fiWhatIfForeignShareGain');
    }
    const scenario = {
      asset_type: assetType,
      annual_distribution_krw: numberValue('fiWhatIfDistribution'),
      annual_realized_gain_krw: realizedGain,
      existing_corporate_taxable_income_krw: numberValue('fiWhatIfCorporateBase'),
      corporate_deductible_expenses_krw: numberValue('fiWhatIfCorporateExpense'),
      corporation_to_owner_distribution_krw: numberValue('fiWhatIfOwnerDistribution'),
      domestic_dividend_exclusion_eligible: boolValue('fiWhatIfDomesticExclusionEligible'),
      domestic_dividend_ownership_pct: numberValue('fiWhatIfDomesticOwnership'),
      domestic_dividend_holding_months: numberValue('fiWhatIfDomesticHoldingMonths'),
      us_treaty_parent_rate_qualified: boolValue('fiWhatIfUsTreatyQualified'),
      foreign_subsidiary_exclusion_qualified: boolValue('fiWhatIfForeignSubsidiaryQualified'),
      foreign_ownership_pct: numberValue('fiWhatIfForeignOwnership'),
    };
    if (assetType === 'kr_listed_us_etf' && etfInput) {
      if (etfInput.value !== '') {
        scenario.taxable_etf_gain_krw = numberValue('fiWhatIfEtfTaxGain');
      } else if (useQuickTrading) {
        scenario.taxable_etf_gain_krw = numberValue('fiWhatIfKrOverseasEtfTaxableGain');
      }
    }
    return scenario;
  }

  function buildPayload() {
    const payload = {
      owner: currentOwnerValue(),
      additional_dividend_gross_krw: numberValue('fiWhatIfExtraDividend'),
      additional_interest_gross_krw: numberValue('fiWhatIfExtraInterest'),
      additional_foreign_share_realized_gain_krw: numberValue('fiWhatIfForeignShareGain'),
      additional_kr_listed_overseas_etf_taxable_gain_krw: numberValue('fiWhatIfKrOverseasEtfTaxableGain'),
    };
    const year = Number(document.getElementById('fiBenefitYear')?.value || new Date().getFullYear());
    const today = new Date().toLocaleDateString('en-CA', {timeZone:'Asia/Seoul'});
    if (year !== Number(today.slice(0, 4))) payload.as_of = `${year}-12-31`;
    const highDividendScenario = buildHighDividendScenario();
    if (highDividendScenario) payload.high_dividend_scenario = highDividendScenario;
    const investmentScenario = buildInvestmentScenario();
    if (investmentScenario) payload.investment_scenario = investmentScenario;
    return payload;
  }

  function validatePayload(payload) {
    const values = [
      payload.additional_dividend_gross_krw,
      payload.additional_interest_gross_krw,
      payload.additional_foreign_share_realized_gain_krw,
      payload.additional_kr_listed_overseas_etf_taxable_gain_krw,
      numberValue('fiWhatIfAfterTaxInvestment'),
    ];
    if (payload.high_dividend_scenario) values.push(payload.high_dividend_scenario.special_dividend_income_krw);
    if (payload.investment_scenario) {
      values.push(
        payload.investment_scenario.annual_distribution_krw,
        payload.investment_scenario.annual_realized_gain_krw,
        payload.investment_scenario.existing_corporate_taxable_income_krw,
        payload.investment_scenario.corporate_deductible_expenses_krw,
        payload.investment_scenario.corporation_to_owner_distribution_krw,
        payload.investment_scenario.domestic_dividend_ownership_pct,
        payload.investment_scenario.domestic_dividend_holding_months,
        payload.investment_scenario.foreign_ownership_pct,
      );
      if ('taxable_etf_gain_krw' in payload.investment_scenario) values.push(payload.investment_scenario.taxable_etf_gain_krw);
    }
    return values.every(value => Number.isFinite(Number(value)) && Number(value) >= 0);
  }

    return { buildPayload, validatePayload };
  }
  window.WealthFinancialIncomeWhatIfModel = Object.freeze({ create });
})();
