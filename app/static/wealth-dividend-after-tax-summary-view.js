(() => {
  'use strict';
  const { money, percent, chip } = window.WealthDividendViewFormat;
  function summaryHtml({ complete, afterCash, gross, knownTax, marketAfterYield, costAfterYield, coverage, trust }) {
    return `
      <div style="display:flex;gap:10px;align-items:flex-start;justify-content:space-between;flex-wrap:wrap;">
        <div>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;"><strong style="font-size:calc(15px * var(--wealth-font-scale,1));">Dividend Intelligence</strong><span style="color:#64748b;">배당 현금흐름 · 근거 · 공식 자격</span></div>
          <div style="margin-top:3px;font-size:calc(11px * var(--wealth-font-scale,1));color:#94a3b8;">최종 종합소득세가 아니라 기존 검증 엔진의 원천징수·알려진 세금 기준 screening입니다. 세전 예상 ${money(gross)}</div>
        </div>
        ${chip('세후 계산', complete ? '전체 가능' : `부분 ${percent(coverage)}`, complete ? 'confirmed' : 'warning')}
      </div>

      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:8px;margin-top:12px;">
        <div style="padding:11px;border-radius:9px;background:rgba(30,41,59,.56);"><div style="font-size:calc(11px * var(--wealth-font-scale,1));color:#94a3b8;">알려진 세금 후 예상 현금</div><strong style="display:block;margin-top:4px;font-size:calc(18px * var(--wealth-font-scale,1));">${money(afterCash)}</strong></div>
        <div style="padding:11px;border-radius:9px;background:rgba(30,41,59,.56);"><div style="font-size:calc(11px * var(--wealth-font-scale,1));color:#94a3b8;">알려진 세금</div><strong style="display:block;margin-top:4px;font-size:calc(18px * var(--wealth-font-scale,1));">${complete ? money(knownTax) : '계산 가능 부분만'}</strong></div>
        <div style="padding:11px;border-radius:9px;background:rgba(30,41,59,.56);"><div style="font-size:calc(11px * var(--wealth-font-scale,1));color:#94a3b8;">평가금액 기준 세후 배당수익률</div><strong style="display:block;margin-top:4px;font-size:calc(18px * var(--wealth-font-scale,1));">${marketAfterYield == null ? '전체 계산 보류' : percent(marketAfterYield)}</strong><small style="display:block;margin-top:4px;color:#94a3b8;">평균매입가 기준 ${costAfterYield == null ? '-' : percent(costAfterYield)}</small></div>
        <div style="padding:11px;border-radius:9px;background:rgba(30,41,59,.56);"><div style="font-size:calc(11px * var(--wealth-font-scale,1));color:#94a3b8;">세후 계산 커버리지</div><strong style="display:block;margin-top:4px;font-size:calc(18px * var(--wealth-font-scale,1));">${percent(coverage)}</strong></div>
      </div>

      <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-top:9px;padding:8px 0;">
        ${chip('공식 근거', `${Number(trust.official_evidence_count || 0)}종목`, 'official')}
        ${chip('확정금액 반영', `${Number(trust.official_confirmed_applied_count || 0)}종목`, 'confirmed')}
        ${chip('추정', `${Number(trust.estimated_or_heuristic_count || 0)}종목`, 'estimate')}
        ${chip('미귀속 residual', money(trust.unattributed_residual_krw || 0), Number(trust.unattributed_residual_krw || 0) ? 'warning' : 'neutral')}
      </div>

`;
  }
  window.WealthDividendAfterTaxSummaryView = Object.freeze({ summaryHtml });
})();
