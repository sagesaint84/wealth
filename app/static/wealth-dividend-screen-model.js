(() => {
  'use strict';

  function disclosureStatus(policy) {
    const labels = { timeout:'응답 시간 초과', network_error:'네트워크 연결 실패',
      response_error:'응답 처리 실패' };
    const describe = reason => labels[reason] || (reason === 'http_403' ? 'HTTP 403 접근 거부' : /^http_\d+$/.test(reason) ? `HTTP ${reason.slice(5)}`
      : /^dart_\d+$/.test(reason) ? `OpenDART 코드 ${reason.slice(5)}` : '조회 실패');
    const issues = [];
    if (policy.status === 'missing_api_key') issues.push('OpenDART API 키 미설정');
    if (policy.status === 'network_disabled') issues.push('외부 조회 비활성화');
    const dart = policy.opendart_failure_reasons || [];
    if (policy.status === 'opendart_unavailable' || policy.opendart_failed_code_count > 0)
      issues.push(`OpenDART ${[...dart, policy.failure_reason].filter(Boolean).map(describe).join(', ') || '조회 실패'}`);
    if (policy.stock_rights_status === 'unavailable' || policy.stock_rights_status === 'partial')
      issues.push('공공데이터 권리일정 조회 실패');
    if (policy.status === 'official_enrichment_failed') issues.push('공시 자료 처리 실패');
    return issues.join(' · ');
  }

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
    const totalAnnual = scheduleTotal;
    const totalAnnualUsd = fxUsd > 0 ? totalAnnual / fxUsd : 0;
    const yieldRate = Number(data.portfolio_yield || 0);
    const monthlyAvg = totalAnnual / 12;
    const payingCount = Number(data.dividend_paying_count ?? (data.holding_dividends || []).filter(h => Number(h.annual_payout_krw || 0) > 0).length) || 0;
    const totalHoldings = owner === '모두' ? holdings.length : holdings.filter(h => (h.owner || '모두') === owner).length;
    return {totalAnnual, totalAnnualUsd, yieldRate, monthlyAvg, payingCount, totalHoldings};
  }

  // Pending disclosures remain visible in detail, and count as general until
  // the existing qualification check confirms eligibility.
  function cardBreakdown(breakdown) {
    return {high: breakdown.high, general: breakdown.general + breakdown.pending};
  }

  function actualSummary({records, filteredRecords, periodLabel, monthLabel, money, yearLabel}) {
    const breakdown = actualBreakdown(filteredRecords);
    const cards = cardBreakdown(breakdown);
    const annualActual = records.reduce((sum, r) => sum + Number(r.amount_krw || 0), 0);
    return {
      divCardLabel1: `${yearLabel || periodLabel} 누적 배당금`,
      divCardLabel2: `${monthLabel || periodLabel} 실제 배당금`,
      divCardLabel3: '분리과세 대상 배당금', divCardLabel4: '일반 배당금',
      divTotalAnnual: money(annualActual), divTotalAnnualUsd: '연도 내 실제 입금 기준',
      divYield: money(breakdown.high + breakdown.general + breakdown.pending), divYieldSub: '선택 기간 입금액',
      divMonthlyAvg: money(breakdown.high), divMonthlyAvgSub: '분리과세 신청 가정',
      divPayingCount: money(cards.general), divTotalHoldings: '선택 기간 입금액',
    };
  }

  function forecastBreakdown(schedule, instruments = []) {
    const qualifications = new Map(instruments.map(row =>
      [String(row.code || '').toUpperCase(), row.high_dividend_qualification || {}]));
    const totals = {high:0, general:0, pending:0};
    for (const bucket of schedule) {
      let allocated = 0;
      for (const item of bucket.items || []) {
        const amount = Math.max(0, Number(item.payout_krw) || 0);
        allocated += amount;
        const q = item.high_dividend_qualification?.status ? item.high_dividend_qualification
          : qualifications.get(String(item.code || '').toUpperCase()) || {};
        const official = ['latest_kind_listing','no_correction_indicated'].includes(q.correction_review);
        const category = q.status === 'official_qualified' && official ? 'high'
          : ['official_not_qualified','not_applicable'].includes(q.status)
            || String(item.currency || 'KRW').toUpperCase() !== 'KRW' ? 'general' : 'pending';
        totals[category] += amount;
      }
      totals.pending += Math.max(0, Number(bucket.total_krw || 0) - allocated);
    }
    return totals;
  }

  function actualBreakdown(records) {
    const totals = {high:0, general:0, pending:0};
    for (const row of records || []) {
      if (row.income_type === 'account_interest' || row.income_kind === 'interest') continue;
      const net = Math.max(0, Number(row.amount_krw) || 0);
      const tax = row.tax_estimate || {};
      const gross = Number(tax.gross_amount_krw) || 0;
      const applied = Number(tax.high_dividend_applied_amount_krw) || 0;
      const auto = row._high_dividend_auto === true || row.high_dividend_status === '분리과세 적용';
      if (auto || (tax.high_dividend_selected && tax.high_dividend_supported)) {
        const high = gross > 0 ? net * Math.min(1, Math.max(0, applied / gross)) : auto ? net : 0;
        totals.high += high;
        totals.general += net - high;
      } else if (row.high_dividend_status === '공시 확인 대기'
          || (!row.high_dividend_status && String(row.currency || 'KRW').toUpperCase() === 'KRW')) {
        totals.pending += net;
      } else {
        totals.general += net;
      }
    }
    return totals;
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

  window.WealthDividendScreenModel = Object.freeze({disclosureStatus, scopeYear, scopeAction, estimatedSummary, actualSummary,
    forecastBreakdown, actualBreakdown, cardBreakdown, estimatedDetail});
})();
