(() => {
  'use strict';

  function scopeYear(scope) {
    return scope.from.slice(0, 4) === scope.to.slice(0, 4) ? scope.from.slice(0, 4) : 'all';
  }

  function scopeAction({year, selectedYear, mode, hasActual, hasEstimated}) {
    const changed = selectedYear !== year;
    return {changed, action: mode === 'estimated'
      ? (hasEstimated ? 'renderEstimated' : 'none')
      : (changed || !hasActual ? 'loadActual' : 'renderActual')};
  }

  function estimatedSummary(data, holdings, owner, fxUsd, schedule) {
    const scheduleTotal = schedule.reduce((sum, item) => sum + Number(item.total_krw || 0), 0);
    const totalAnnual = Number(data.total_annual_dividend_krw ?? scheduleTotal ?? 0) || scheduleTotal;
    const totalAnnualUsd = fxUsd > 0 ? totalAnnual / fxUsd : 0;
    const yieldRate = Number(data.portfolio_yield || 0);
    const monthlyAvg = Number(data.monthly_avg_dividend_krw ?? (totalAnnual / 12)) || (totalAnnual / 12);
    const payingCount = Number(data.dividend_paying_count ?? (data.holding_dividends || []).filter(h => Number(h.annual_payout_krw || 0) > 0).length) || 0;
    const totalHoldings = owner === '모두' ? holdings.length : holdings.filter(h => (h.owner || '모두') === owner).length;
    return {totalAnnual, totalAnnualUsd, yieldRate, monthlyAvg, payingCount, totalHoldings};
  }

  function actualSummary({records, filteredRecords, periodLabel, monthLabel, money}) {
    const totalActual = filteredRecords.reduce((sum, r) => sum + Number(r.amount_krw || 0), 0);
    const annualActual = records.reduce((sum, r) => sum + Number(r.amount_krw || 0), 0);
    const grossAvailable = records.every(r => r.tax_estimate?.gross_amount_krw != null);
    const grossAnnual = records.reduce((sum, r) => sum + Number(r.tax_estimate?.gross_amount_krw || 0), 0);
    const hasEstimates = records.some(r => r.tax_estimate?.estimated);
    return {
      divCardLabel1: `${periodLabel} ${monthLabel} 실제 수령 배당금`,
      divCardLabel2: `${periodLabel} 총 세전 배당금`,
      divCardLabel3: `${periodLabel} 누적 실제 수령 배당금`,
      divCardLabel4: `${monthLabel || periodLabel} 수령 종목 / 건수`,
      divTotalAnnual: money(totalActual), divTotalAnnualUsd: '실제 입금액 기준',
      divYield: grossAvailable ? money(grossAnnual) : '확인 불가', divYieldSub: !grossAvailable ? '세금 근거 별도 확인' : hasEstimates ? '일부 예상값 포함' : '저장된 세전 금액 기준',
      divMonthlyAvg: money(annualActual), divMonthlyAvgSub: `${periodLabel} 전체 입금 합계`,
      divPayingCount: `${new Set(filteredRecords.map(r => r.code || r.name).filter(Boolean)).size}종목`,
      divTotalHoldings: `총 ${filteredRecords.length}건 입금`,
    };
  }

  function estimatedDetail(data, schedule, month, money) {
    if (month && month >= 1 && month <= 12) {
      const row = schedule.find(item => item.month === month);
      const items = row?.items || [];
      return {title: `📅 ${month}월 예상 배당 지급 종목 (${items.length}개 종목 · 합계 ${money(row?.total_krw || 0)})`, items};
    }
    const holdings = (data.holding_dividends || []).filter(h => h.annual_payout_krw > 0);
    return {
      title: `📅 전체 배당 지급 종목 (${holdings.length}개 종목 · 연간 합계 ${money(data.total_annual_dividend_krw || 0)})`,
      items: holdings.map(h => ({
        code: h.code, name: h.name, quantity: h.quantity, currency: h.currency,
        payout_krw: h.annual_payout_krw, payout_orig: h.annual_payout_orig,
        div_yield: h.div_yield, months: h.payout_months,
      })),
    };
  }

  window.WealthDividendScreenModel = Object.freeze({scopeYear, scopeAction, estimatedSummary, actualSummary, estimatedDetail});
})();
