(() => {
  'use strict';
  const { money, percent, escapeHtml, chip } = window.WealthDividendViewFormat;
  const { safeLink, calculationStatusLabel } = window.WealthDividendPresentationModel;
  function evidenceHtml(evidence) {
    const label = escapeHtml(evidence?.label || '근거 확인 불가');
    const url = safeLink(evidence?.evidence_url);
    return `<div style="display:flex;gap:5px;align-items:center;flex-wrap:wrap;"><span>${label}</span>${url ? `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" style="color:#7dd3fc;white-space:nowrap;">원문 ↗</a>` : ''}</div>`;
  }

  function qualificationHtml(qualification) {
    const status = qualification?.status || 'not_confirmed';
    const spec = {
      official_qualified: ['공식 해당', '#a7f3d0', 'rgba(5,150,105,.13)', 'rgba(52,211,153,.34)'],
      official_not_qualified: ['공식 미해당', '#fecaca', 'rgba(185,28,28,.10)', 'rgba(248,113,113,.30)'],
      not_confirmed: ['확인 대기', '#fde68a', 'rgba(180,83,9,.09)', 'rgba(251,191,36,.28)'],
      source_unavailable: ['조회 불가', '#cbd5e1', 'rgba(51,65,85,.30)', 'rgba(148,163,184,.24)'],
      not_applicable: ['대상 아님', '#94a3b8', 'rgba(30,41,59,.25)', 'rgba(100,116,139,.20)'],
    }[status] || ['확인 대기', '#fde68a', 'rgba(180,83,9,.09)', 'rgba(251,191,36,.28)'];
    const url = status === 'not_applicable'
      ? null
      : safeLink(qualification?.source_url || qualification?.kind_reference_url);
    return `<div style="display:flex;gap:5px;align-items:center;flex-wrap:wrap;"><span style="display:inline-flex;padding:3px 7px;border:1px solid ${spec[3]};border-radius:999px;background:${spec[2]};color:${spec[1]};font-size:calc(10.5px * var(--wealth-font-scale,1));font-weight:var(--wealth-body-weight,700);white-space:nowrap;">${spec[0]}</span>${url ? `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" style="color:#7dd3fc;font-size:calc(10.5px * var(--wealth-font-scale,1));white-space:nowrap;">공식 근거 ↗</a>` : ''}</div>`;
  }

  function highDividendSummaryHtml(high) {
    if (!high || !Object.keys(high).length) {
      return `<div style="color:#94a3b8;">고배당기업 공식 자격 데이터를 아직 확인할 수 없습니다.</div>`;
    }
    const status = high.source_status || 'source_unavailable';
    const qualified = Number(high.official_qualified_count || 0);
    const notQualified = Number(high.official_not_qualified_count || 0);
    const pending = Number(high.not_confirmed_count || 0);
    const unavailable = Number(high.source_unavailable_count || 0);
    const ok = (status === 'ok' || status === 'no_applicable_holdings') && unavailable === 0;
    const share = high.qualified_projected_gross_share_pct == null ? '-' : percent(high.qualified_projected_gross_share_pct);
    const sourceUrl = safeLink(high.kind_reference_url);
    return `
      <div style="display:flex;gap:12px;align-items:flex-start;justify-content:space-between;flex-wrap:wrap;">
        <div>
          <div style="display:flex;gap:7px;align-items:center;flex-wrap:wrap;"><strong>고배당기업 공식 자격</strong>${chip(ok ? '공식 조회' : '조회 상태', ok ? '확인' : '제한', ok ? 'official' : 'warning')}</div>
          <span title="공식 공시·지급 건·일반계좌가 확인된 배당에 분리과세 신청을 가정해 자동 계산합니다. 지방소득세 별도.">ⓘ</span>
        </div>
        ${sourceUrl ? `<a href="${escapeHtml(sourceUrl)}" target="_blank" rel="noopener noreferrer" style="color:#7dd3fc;font-size:calc(11px * var(--wealth-font-scale,1));white-space:nowrap;">KIND 고배당기업 현황 ↗</a>` : ''}
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:7px;margin-top:9px;">
        <div style="padding:8px;border-radius:8px;background:rgba(5,150,105,.08);border:1px solid rgba(52,211,153,.16);"><div style="color:#94a3b8;font-size:calc(10.5px * var(--wealth-font-scale,1));">공식 해당</div><strong style="display:block;margin-top:2px;">${qualified}종목</strong></div>
        <div style="padding:8px;border-radius:8px;background:rgba(30,41,59,.34);"><div style="color:#94a3b8;font-size:calc(10.5px * var(--wealth-font-scale,1));">관련 예상 배당</div><strong style="display:block;margin-top:2px;">${money(high.qualified_projected_gross_krw || 0)}</strong><small style="color:#94a3b8;">전체 예상의 ${share}</small></div>
        <div style="padding:8px;border-radius:8px;background:rgba(30,41,59,.34);"><div style="color:#94a3b8;font-size:calc(10.5px * var(--wealth-font-scale,1));">공식 미해당 / 확인 대기</div><strong style="display:block;margin-top:2px;">${notQualified} / ${pending}</strong></div>
        <div style="padding:8px;border-radius:8px;background:rgba(30,41,59,.34);"><div style="color:#94a3b8;font-size:calc(10.5px * var(--wealth-font-scale,1));">공식 조회 불가</div><strong style="display:block;margin-top:2px;">${unavailable}종목</strong></div>
      </div>
    `;
  }

  function accountDetailsHtml(row) {
    const accounts = Array.isArray(row?.accounts) ? row.accounts : [];
    if (!accounts.length) return '<span style="color:#64748b;">계좌 귀속 확인 불가</span>';
    const items = accounts.map((account) => `
      <div style="display:grid;grid-template-columns:minmax(150px,1fr) repeat(3,minmax(95px,auto));gap:8px;padding:5px 0;border-top:1px solid rgba(148,163,184,.12);align-items:center;">
        <span>${escapeHtml(account.account_label || '-')}<br><small style="color:#64748b;">현재 보유수량 ${percent(account.quantity_share_pct)} 비례 추정</small></span>
        <span style="text-align:right;">${money(account.gross_annual_dividend_krw)}</span>
        <span style="text-align:right;">${account.known_tax_krw === null ? '확인 불가' : money(account.known_tax_krw)}</span>
        <span style="text-align:right;">${account.after_known_tax_cash_krw === null ? '확인 불가' : money(account.after_known_tax_cash_krw)}</span>
      </div>
    `).join('');
    return `
      <details style="margin-top:5px;">
        <summary style="cursor:pointer;color:#cbd5e1;">계좌별 추정 보기</summary>
        <div style="margin-top:4px;min-width:490px;">
          <div style="display:grid;grid-template-columns:minmax(150px,1fr) repeat(3,minmax(95px,auto));gap:8px;color:#64748b;font-size:calc(10.5px * var(--wealth-font-scale,1));"><span>계좌</span><span style="text-align:right;">세전</span><span style="text-align:right;">알려진 세금</span><span style="text-align:right;">예상 수령</span></div>
          ${items}
          <div style="margin-top:5px;color:#64748b;font-size:calc(10.5px * var(--wealth-font-scale,1));">계좌별 금액은 현재 보유수량 비례 추정이며 배당 권리(entitlement) 확정이 아닙니다.</div>
        </div>
      </details>
    `;
  }

  function accuracyHtml(accuracy) {
    const scope = escapeHtml(accuracy?.scope_owner || '모두');
    if (!accuracy || accuracy.status === 'unavailable') {
      return `<div><strong>예측 정확도</strong><div style="margin-top:3px;color:#94a3b8;">평가 데이터를 확인할 수 없습니다. · ${scope} 보유 snapshot 기준</div></div>`;
    }
    if (accuracy.status !== 'ready') {
      const count = Number(accuracy.snapshot_count || 0);
      const latest = accuracy.latest_snapshot_as_of_date ? ` · 최근 ${escapeHtml(accuracy.latest_snapshot_as_of_date)}` : '';
      return `<div><strong>예측 정확도 · 데이터 누적 중</strong><div style="margin-top:3px;color:#94a3b8;">snapshot ${count}개${latest} · ${scope} 보유 snapshot 기준</div></div>`;
    }
    const months = Number(accuracy.evaluated_month_count || 0);
    const amount = accuracy.amount_accuracy_complete === true
      ? `MAE ${money(accuracy.mae_krw)} · WAPE ${percent(accuracy.wape_percent)}`
      : '지급월/이벤트 평가는 가능하지만 비교 가능한 gross 금액 또는 forecast attribution이 불완전합니다.';
    return `<div><strong>예측 정확도 · 과거 point-in-time</strong><div style="margin-top:3px;color:#cbd5e1;">${amount}</div><div style="margin-top:3px;color:#64748b;">완료 월 ${months}개 · 현재 월 제외 · 과거 snapshot 재생성 없음</div></div>`;
  }

  function renderInstrumentRows(intelligenceRows) {
    return intelligenceRows
      .filter((row) => Number(row?.gross_annual_dividend_krw || 0) > 0)
      .map((row) => {
        const tax = row.calculation_status === 'calculated' ? money(row.known_tax_krw) : '계산 제외';
        const after = row.calculation_status === 'calculated' ? money(row.after_known_tax_cash_krw) : '확인 불가';
        const grossContribution = row.gross_portfolio_contribution_pct == null ? '-' : percent(row.gross_portfolio_contribution_pct);
        const afterContribution = row.calculable_after_known_tax_contribution_pct == null ? '-' : percent(row.calculable_after_known_tax_contribution_pct);
        return `
          <tr>
            <td style="padding:8px 7px;vertical-align:top;"><strong>${escapeHtml(row.name || row.code)}</strong><br><small style="color:#94a3b8;">${escapeHtml(row.code)} · ${escapeHtml(row.currency)}</small>${accountDetailsHtml(row)}</td>
            <td style="padding:8px 7px;vertical-align:top;">${evidenceHtml(row.forecast_evidence)}</td>
            <td style="padding:8px 7px;vertical-align:top;">${qualificationHtml(row.high_dividend_qualification)}</td>
            <td style="padding:8px 7px;text-align:right;vertical-align:top;">${money(row.gross_annual_dividend_krw)}<br><small style="color:#94a3b8;">기여 ${grossContribution}</small></td>
            <td style="padding:8px 7px;text-align:right;vertical-align:top;">${tax}</td>
            <td style="padding:8px 7px;text-align:right;vertical-align:top;">${after}<br><small style="color:#94a3b8;">기여 ${afterContribution}</small></td>
            <td style="padding:8px 7px;text-align:right;vertical-align:top;">${percent(row.gross_yield_market_pct)}${row.after_known_tax_yield_market_pct === null ? '' : ` → ${percent(row.after_known_tax_yield_market_pct)}`}</td>
            <td style="padding:8px 7px;vertical-align:top;">${escapeHtml(calculationStatusLabel(row.calculation_status))}</td>
          </tr>`;
      }).join('');

  }

  window.WealthDividendEvidenceView = Object.freeze({ highDividendSummaryHtml, accuracyHtml, renderInstrumentRows });
})();
