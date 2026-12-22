(() => {
  'use strict';

  const SOURCE_LABELS = {
    kind_etf_confirmed_overlay: 'KIND ETF 확정 분배금 반영',
    opendart_confirmed_disclosure: 'OpenDART 확정공시',
    opendart_historical_fill: 'OpenDART 공식 이력',
    naver: '네이버 추정',
    yahoo_history: 'Yahoo 최근 이력',
    kind_etf_distribution: 'KIND ETF 분배금',
    legacy_fallback: '기존 추정',
  };
  const DIVIDEND_MONTHLY_GOAL_KEY = 'wealth_dividend_monthly_goal_krw_v1';

  function sourceLabel(value) {
    return SOURCE_LABELS[value] || value || '미확인';
  }

  function safeLink(value) {
    return typeof value === 'string' && value.startsWith('https://') ? value : null;
  }

  function calculationStatusLabel(value) {
    return {
      calculated: '계산 완료',
      unsupported: '계산 제외',
      unavailable: '확인 불가',
      partial: '부분 계산',
    }[value] || value || '-';
  }

  function monthlyAttributionReasonLabel(value) {
    return {
      monthly_schedule_missing: '지급월 없음',
      partial_monthly_schedule: '일부 지급월만 연결',
      monthly_schedule_exceeds_annual: '월별 합계 불일치',
      rounding_remainder: '반올림 잔액',
    }[value] || '월 미정';
  }

  function scheduleMonths(data) {
    const raw = data?.monthly_schedule;
    const source = Array.isArray(raw)
      ? raw
      : Object.entries(raw && typeof raw === 'object' ? raw : {}).map(([key, value]) => {
          const tail = String(key).split('-').pop();
          return { ...(value || {}), month: Number(value?.month || tail) };
        });
    const byMonth = new Map();
    source.forEach((row) => {
      const month = Number(row?.month);
      if (month >= 1 && month <= 12) byMonth.set(month, row || {});
    });
    return Array.from({ length: 12 }, (_, index) => {
      const month = index + 1;
      const row = byMonth.get(month) || {};
      return {
        month,
        total_krw: Number(row.total_krw || 0),
        items: Array.isArray(row.items) ? row.items : [],
      };
    });
  }

  function instrumentKey(code, currency) {
    const codeText = String(code || '').trim().toUpperCase();
    const currencyText = String(currency || 'KRW').trim().toUpperCase();
    return codeText ? `${codeText}|${currencyText}` : null;
  }

  function buildMonthlyAfterTaxCashflow(data, rows, view, trust) {
    const months = scheduleMonths(data).map((row) => ({
      ...row,
      covered_gross_krw: 0,
      attributed_gross_krw: 0,
      after_known_tax_cash_krw: 0,
      coverage_pct: row.total_krw > 0 ? 0 : 100,
    }));
    const instrumentMap = new Map();
    (rows || []).forEach((row) => {
      const key = instrumentKey(row?.code, row?.currency);
      if (key && !instrumentMap.has(key)) instrumentMap.set(key, row);
    });

    const grossByInstrument = new Map();
    months.forEach((monthRow, monthIndex) => {
      monthRow.items.forEach((item) => {
        const gross = Math.max(Number(item?.payout_krw || 0), 0);
        if (!gross) return;
        const key = instrumentKey(item?.code, item?.currency);
        const instrument = key ? instrumentMap.get(key) : null;
        if (!instrument || instrument.calculation_status !== 'calculated') return;
        monthRow.covered_gross_krw += gross;
        if (!grossByInstrument.has(key)) grossByInstrument.set(key, Array(12).fill(0));
        grossByInstrument.get(key)[monthIndex] += gross;
      });
    });

    const unassignedInstruments = [];
    let instrumentAnnualCash = 0;
    instrumentMap.forEach((instrument, key) => {
      if (instrument.calculation_status !== 'calculated') return;
      const annualGross = Math.max(Number(instrument.gross_annual_dividend_krw || 0), 0);
      const annualCash = Math.max(Number(instrument.after_known_tax_cash_krw || 0), 0);
      if (!(annualGross > 0) || !(annualCash >= 0)) return;
      instrumentAnnualCash += annualCash;

      const monthlyGross = grossByInstrument.get(key) || Array(12).fill(0);
      const positiveMonths = monthlyGross
        .map((value, index) => ({ value, index }))
        .filter((item) => item.value > 0);
      const scheduleGross = positiveMonths.reduce((sum, item) => sum + item.value, 0);
      const roundingTolerance = Math.max(1, (positiveMonths.length + 1) * 0.5);
      let allocatableCash = 0;
      let reason = null;

      if (!(scheduleGross > 0)) {
        reason = 'monthly_schedule_missing';
      } else if (scheduleGross > annualGross + roundingTolerance) {
        reason = 'monthly_schedule_exceeds_annual';
      } else {
        const scheduleRatio = Math.min(scheduleGross / annualGross, 1);
        allocatableCash = Math.max(Math.min(Math.round(annualCash * scheduleRatio), Math.round(annualCash)), 0);
        if (scheduleGross < annualGross - roundingTolerance) reason = 'partial_monthly_schedule';
      }

      let assigned = 0;
      if (allocatableCash > 0 && positiveMonths.length) {
        positiveMonths.forEach((item, index) => {
          const isLast = index === positiveMonths.length - 1;
          const allocated = isLast
            ? Math.max(allocatableCash - assigned, 0)
            : Math.max(Math.round(allocatableCash * item.value / scheduleGross), 0);
          months[item.index].after_known_tax_cash_krw += allocated;
          months[item.index].attributed_gross_krw += item.value;
          assigned += allocated;
        });
      }

      const unassignedCash = Math.max(Math.round(annualCash) - assigned, 0);
      if (unassignedCash > 0 || reason) {
        unassignedInstruments.push({
          code: instrument.code,
          name: instrument.name || instrument.code,
          currency: instrument.currency,
          annual_gross_krw: annualGross,
          scheduled_gross_krw: scheduleGross,
          after_known_tax_cash_krw: annualCash,
          attributed_after_known_tax_cash_krw: assigned,
          unassigned_after_known_tax_cash_krw: unassignedCash,
          schedule_coverage_pct: annualGross > 0 ? Math.min(scheduleGross / annualGross * 100, 100) : 0,
          reason: reason || 'rounding_remainder',
        });
      }
    });

    months.forEach((row) => {
      const gross = Math.max(Number(row.total_krw || 0), 0);
      row.coverage_pct = gross > 0
        ? Math.min((row.covered_gross_krw / gross) * 100, 100)
        : 100;
    });

    const attributedCash = months.reduce((sum, row) => sum + row.after_known_tax_cash_krw, 0);
    const canonicalAfterCash = view?.calculation_status === 'complete'
      ? Number(view.after_known_tax_cash_krw || 0)
      : Number(view?.calculable_after_known_tax_cash_krw || 0);
    const canonicalGross = Math.max(Number(view?.gross_annual_dividend_krw || data?.total_annual_dividend_krw || 0), 0);
    const scheduledGross = months.reduce((sum, row) => sum + Math.max(Number(row.total_krw || 0), 0), 0);
    const residual = Number(trust?.unattributed_residual_krw || 0);
    const cashTolerance = Math.max(1, (instrumentMap.size + 1) * 0.5);
    const annualCashReconciled = view?.calculation_status === 'complete'
      && Number.isFinite(canonicalAfterCash)
      && Math.abs(instrumentAnnualCash - canonicalAfterCash) <= cashTolerance;
    const annualAvailable = view?.calculation_status === 'complete'
      && residual === 0
      && annualCashReconciled;
    const unassignedCash = annualAvailable
      ? Math.max(Math.round(canonicalAfterCash) - attributedCash, 0)
      : Math.max(Math.round(instrumentAnnualCash) - attributedCash, 0);
    const attributionCoveragePct = canonicalAfterCash > 0
      ? Math.min(attributedCash / canonicalAfterCash * 100, 100)
      : (annualAvailable ? 100 : 0);
    const grossScheduleCoveragePct = canonicalGross > 0
      ? Math.min(scheduledGross / canonicalGross * 100, 100)
      : 100;
    const complete = annualAvailable
      && unassignedCash <= cashTolerance
      && !unassignedInstruments.some((row) => row.reason === 'monthly_schedule_exceeds_annual');
    const status = complete ? 'complete' : (annualAvailable ? 'partial' : 'unavailable');

    return {
      months,
      status,
      complete,
      annualAvailable,
      canonicalAfterCash,
      attributedCash,
      unassignedCash,
      attributionCoveragePct,
      canonicalGross,
      scheduledGross,
      grossScheduleCoveragePct,
      annualCashReconciled,
      unassignedInstruments,
    };
  }

  window.WealthDividendPresentationModel = Object.freeze({
    sourceLabel, safeLink, calculationStatusLabel, monthlyAttributionReasonLabel,
    scheduleMonths, instrumentKey, buildMonthlyAfterTaxCashflow,
  });
})();
