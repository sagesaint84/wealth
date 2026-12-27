(() => {
  'use strict';
  const { money, percent, escapeHtml, chip } = window.WealthDividendViewFormat;
  const { monthlyAttributionReasonLabel, buildMonthlyAfterTaxCashflow } = window.WealthDividendPresentationModel;
  const { readMonthlyGoal } = window.WealthDividendPreferences;
  function cashflowDecisionHtml(data, rows, view, trust) {
    const flow = buildMonthlyAfterTaxCashflow(data, rows, view, trust);
    const goal = readMonthlyGoal(data);
    const annualCash = flow.annualAvailable ? flow.canonicalAfterCash : flow.attributedCash;
    const monthlyAverage = annualCash / 12;
    const ordered = [...flow.months].sort((a, b) => b.after_known_tax_cash_krw - a.after_known_tax_cash_krw);
    const maxMonth = ordered[0] || { month: 1, after_known_tax_cash_krw: 0 };
    const minMonth = ordered[ordered.length - 1] || { month: 1, after_known_tax_cash_krw: 0 };
    const maxShare = annualCash > 0 ? (maxMonth.after_known_tax_cash_krw / annualCash) * 100 : 0;
    const minimumMetMonths = goal > 0 && flow.annualAvailable
      ? flow.months.filter((row) => row.after_known_tax_cash_krw >= goal).length
      : null;
    const pendingMonths = goal > 0 && flow.status === 'partial' ? 12 - minimumMetMonths : 0;
    const annualTarget = goal * 12;
    const annualGap = goal > 0 && flow.annualAvailable ? Math.max(annualTarget - annualCash, 0) : null;
    const annualSurplus = goal > 0 && flow.annualAvailable ? Math.max(annualCash - annualTarget, 0) : null;
    const contributors = (rows || [])
      .filter((row) => row?.calculation_status === 'calculated' && Number(row?.after_known_tax_cash_krw || 0) > 0)
      .sort((a, b) => Number(b.after_known_tax_cash_krw || 0) - Number(a.after_known_tax_cash_krw || 0))
      .slice(0, 5);
    const maxCash = Math.max(...flow.months.map((row) => row.after_known_tax_cash_krw), 1);

    const monthCards = flow.months.map((row) => {
      const ratio = Math.max(Math.min(row.after_known_tax_cash_krw / maxCash, 1), 0);
      const goalMet = goal > 0 && flow.annualAvailable && row.after_known_tax_cash_krw >= goal;
      const pending = goal > 0 && flow.status === 'partial' && !goalMet;
      const incomplete = row.coverage_pct < 99.99;
      const goalBadge = goalMet
        ? `<span title="${flow.complete ? '월 목표 충족' : '안전하게 귀속된 금액만으로 월 목표 최소 충족'}" style="display:inline-flex;align-items:center;padding:2px 5px;border-radius:999px;background:rgba(5,150,105,.12);color:#6ee7b7;font-size:calc(9px * var(--wealth-font-scale,1));font-weight:var(--wealth-body-weight,700);white-space:nowrap;">${flow.complete ? '목표 ✓' : '최소 ✓'}</span>`
        : (pending ? '<span title="월 미정 금액이 있어 최종 판정 대기" style="display:inline-flex;align-items:center;padding:2px 5px;border-radius:999px;background:rgba(180,83,9,.10);color:#fbbf24;font-size:calc(9px * var(--wealth-font-scale,1));font-weight:var(--wealth-body-weight,700);white-space:nowrap;">대기</span>' : '');
      return `
        <div style="padding:8px;border-radius:8px;background:rgba(15,23,42,.42);border:1px solid ${goalMet ? 'rgba(52,211,153,.24)' : (pending ? 'rgba(251,191,36,.20)' : 'rgba(148,163,184,.12)')};min-width:0;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:4px;min-width:0;"><strong style="font-size:calc(11px * var(--wealth-font-scale,1));white-space:nowrap;">${row.month}월</strong>${goalBadge}</div>
          <div style="height:4px;border-radius:999px;background:rgba(51,65,85,.55);margin:6px 0 5px;overflow:hidden;"><div style="height:100%;width:${(ratio * 100).toFixed(1)}%;background:linear-gradient(90deg,#60a5fa,#8b5cf6);"></div></div>
          <strong style="display:block;font-size:calc(11.5px * var(--wealth-font-scale,1));white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${money(row.after_known_tax_cash_krw)}</strong>
          <small style="display:block;margin-top:2px;color:#64748b;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">귀속 하한 · 세전 ${money(row.total_krw)}${incomplete ? ` · ${percent(row.coverage_pct)}` : ''}</small>
        </div>`;
    }).join('');

    const contributorHtml = contributors.length
      ? contributors.map((row, index) => {
          const share = annualCash > 0 ? Number(row.after_known_tax_cash_krw || 0) / annualCash * 100 : 0;
          return `<div style="display:grid;grid-template-columns:22px minmax(100px,1fr) auto;gap:7px;align-items:center;padding:4px 0;border-top:${index ? '1px solid rgba(148,163,184,.10)' : '0'};"><span style="color:#64748b;">${index + 1}</span><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(row.name || row.code)}</span><span style="text-align:right;white-space:nowrap;">${money(row.after_known_tax_cash_krw)} <small style="color:#64748b;">${percent(share)}</small></span></div>`;
        }).join('')
      : '<div style="color:#64748b;">계산 가능한 종목별 예상 수령액이 없습니다.</div>';

    const unresolvedReasonCounts = flow.unassignedInstruments.reduce((counts, row) => {
      const label = monthlyAttributionReasonLabel(row?.reason);
      counts[label] = (counts[label] || 0) + 1;
      return counts;
    }, {});
    const unresolvedReasonSummary = Object.entries(unresolvedReasonCounts)
      .map(([label, count]) => `${label} ${count}종목`)
      .join(' · ');
    const unresolvedHtml = flow.unassignedInstruments.length
      ? flow.unassignedInstruments
        .slice()
        .sort((a, b) => Number(b.unassigned_after_known_tax_cash_krw || 0) - Number(a.unassigned_after_known_tax_cash_krw || 0))
        .slice(0, 5)
        .map((row) => {
          const reasonLabel = monthlyAttributionReasonLabel(row.reason);
          return `
            <div style="display:grid;grid-template-columns:minmax(130px,1fr) minmax(190px,1.25fr) auto;gap:8px;align-items:center;border-top:1px solid rgba(148,163,184,.08);padding:6px 0;">
              <span style="min-width:0;"><strong style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#cbd5e1;">${escapeHtml(row.name || row.code)}</strong><small style="color:#64748b;">${escapeHtml(row.code || '')} · ${escapeHtml(row.currency || '')}</small></span>
              <span style="min-width:0;"><span style="display:inline-flex;padding:2px 6px;border-radius:999px;background:rgba(180,83,9,.10);color:#fde68a;font-size:calc(9.5px * var(--wealth-font-scale,1));white-space:nowrap;">${escapeHtml(reasonLabel)}</span><small style="display:block;margin-top:2px;color:#64748b;">지급월 연결 ${percent(row.schedule_coverage_pct)} · 세전 ${money(row.scheduled_gross_krw)} / ${money(row.annual_gross_krw)}</small></span>
              <strong style="white-space:nowrap;color:#f8fafc;">월 미정 ${money(row.unassigned_after_known_tax_cash_krw)}</strong>
            </div>`;
        })
        .join('')
      : '';

    let goalSummary = '<strong style="font-size:calc(16px * var(--wealth-font-scale,1));">월 목표 미설정</strong><small style="display:block;margin-top:3px;color:#64748b;">알려진 세금 후 월배당 목표를 입력하면 충족 월과 연간 부족액을 계산합니다.</small>';
    if (goal > 0 && !flow.annualAvailable) {
      goalSummary = `<strong style="font-size:calc(16px * var(--wealth-font-scale,1));color:#fbbf24;">목표 비교 보류</strong><small style="display:block;margin-top:3px;color:#94a3b8;">연간 알려진 세금 후 합계 자체가 완전하지 않아 목표 비교를 보류합니다.</small>`;
    } else if (goal > 0) {
      const annualText = annualGap > 0 ? `연간 총액 기준 부족 ${money(annualGap)}` : `연간 총액 기준 초과 ${money(annualSurplus)}`;
      if (flow.complete) {
        goalSummary = `<strong style="font-size:calc(16px * var(--wealth-font-scale,1));">${minimumMetMonths} / 12개월 충족</strong><small style="display:block;margin-top:3px;color:${annualGap > 0 ? '#fbbf24' : '#6ee7b7'};">${annualText}</small>`;
      } else {
        goalSummary = `<strong style="font-size:calc(16px * var(--wealth-font-scale,1));color:#fbbf24;">최소 ${minimumMetMonths}개월 충족 · ${pendingMonths}개월 판정 대기</strong><small style="display:block;margin-top:3px;color:${annualGap > 0 ? '#fbbf24' : '#6ee7b7'};">${annualText} · 월 미정 ${money(flow.unassignedCash)}</small>`;
      }
    }

    const attributionTone = flow.complete ? '#6ee7b7' : (flow.annualAvailable ? '#fbbf24' : '#fb7185');
    const attributionText = flow.complete
      ? '월 귀속 100%'
      : `월 귀속 ${percent(flow.attributionCoveragePct)} · 월 미정 ${money(flow.unassignedCash)}`;
    const rangeText = flow.complete
      ? '월별 알려진 세금 후 귀속 100% · 연간 known-after-tax 합계와 일치'
      : (flow.annualAvailable
        ? `연간 known-after-tax 합계는 완전 · ${attributionText}`
        : '연간 알려진 세금 후 합계가 불완전 · 목표 판단 보류');

    return `
      <div id="dividendCashflowDecision" style="margin-top:3px;padding:12px;border:1px solid rgba(139,92,246,.18);border-radius:10px;background:linear-gradient(135deg,rgba(30,41,59,.30),rgba(76,29,149,.05));">
        <div style="display:flex;gap:12px;align-items:flex-start;justify-content:space-between;flex-wrap:wrap;">
          <div><strong style="font-size:calc(13px * var(--wealth-font-scale,1));">선택 연도 12개월 배당 현금흐름</strong><div style="margin-top:3px;color:#94a3b8;font-size:calc(10.8px * var(--wealth-font-scale,1));">종목별 연간 알려진 세금 후 예상 현금 중 기존 forecast 지급월에 안전하게 연결되는 금액만 월별로 귀속합니다. 월이 없는 금액은 임의 배분하지 않습니다.</div></div>
          <label style="display:flex;gap:7px;align-items:center;flex-wrap:wrap;font-size:calc(10.8px * var(--wealth-font-scale,1));color:#94a3b8;">알려진 세금 후 월 목표 <input id="dividendMonthlyNetGoal" name="dividend_monthly_goal_krw" type="number" min="0" step="10000" data-korean-currency value="${goal || ''}" placeholder="예: 1000000" style="width:132px;padding:6px 8px;border:1px solid rgba(148,163,184,.25);border-radius:7px;background:rgba(15,23,42,.72);color:#f8fafc;"></label>
        </div>
        <div style="margin-top:7px;color:${attributionTone};font-size:calc(10.8px * var(--wealth-font-scale,1));font-weight:var(--wealth-body-weight,700);">${attributionText}</div>

        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:7px;margin-top:10px;">
          <div style="padding:9px;border-radius:8px;background:rgba(30,41,59,.36);"><div style="font-size:calc(10.5px * var(--wealth-font-scale,1));color:#94a3b8;">월평균 예상 수령</div><strong style="display:block;margin-top:2px;font-size:calc(15px * var(--wealth-font-scale,1));">${money(monthlyAverage)}</strong><small style="color:#64748b;">연간 알려진 세금 후 총액 ÷ 12</small></div>
          <div style="padding:9px;border-radius:8px;background:rgba(30,41,59,.36);"><div style="font-size:calc(10.5px * var(--wealth-font-scale,1));color:#94a3b8;">최대 / 최소 월</div><strong style="display:block;margin-top:2px;font-size:calc(13px * var(--wealth-font-scale,1));">${maxMonth.month}월 ${money(maxMonth.after_known_tax_cash_krw)}</strong><small style="color:#64748b;">${minMonth.month}월 ${money(minMonth.after_known_tax_cash_krw)}${flow.complete ? '' : ' · 귀속분 기준'}</small></div>
          <div style="padding:9px;border-radius:8px;background:rgba(30,41,59,.36);"><div style="font-size:calc(10.5px * var(--wealth-font-scale,1));color:#94a3b8;">최대월 편중</div><strong style="display:block;margin-top:2px;font-size:calc(15px * var(--wealth-font-scale,1));">${percent(maxShare)}</strong><small style="color:#64748b;">${flow.complete ? '연간 예상 수령 기준' : '연간 총액 대비 귀속 하한'}</small></div>
          <div style="padding:9px;border-radius:8px;background:rgba(30,41,59,.36);"><div style="font-size:calc(10.5px * var(--wealth-font-scale,1));color:#94a3b8;">월 목표 상태</div>${goalSummary}</div>
        </div>

        <div style="display:grid;grid-template-columns:repeat(12,minmax(76px,1fr));gap:5px;margin-top:9px;overflow-x:auto;padding-bottom:2px;">${monthCards}</div>

        <div style="display:grid;grid-template-columns:minmax(280px,1.2fr) minmax(260px,.8fr);gap:8px;margin-top:9px;">
          <div style="padding:9px;border-radius:8px;background:rgba(30,41,59,.27);"><strong style="font-size:calc(11px * var(--wealth-font-scale,1));">상위 예상 수령 기여 종목</strong><div style="margin-top:5px;font-size:calc(10.8px * var(--wealth-font-scale,1));">${contributorHtml}</div></div>
          <div style="padding:9px;border-radius:8px;background:rgba(30,41,59,.27);font-size:calc(10.8px * var(--wealth-font-scale,1));line-height:var(--wealth-body-leading,1.55);color:#94a3b8;"><strong style="color:#cbd5e1;">계산 범위</strong><br>${rangeText}<br>월별 배분은 지급 권리 확정이 아니며 기존 forecast 지급월과 기존 검증 세금 결과만 재사용합니다. residual과 월 미정 금액은 특정 월·종목에 임의 배분하지 않습니다.${unresolvedHtml ? `<details style="margin-top:5px;"><summary style="cursor:pointer;color:#cbd5e1;">월 미정 원인 · ${flow.unassignedInstruments.length}종목 보기</summary><div style="margin-top:4px;"><div style="margin-bottom:4px;color:#64748b;">${escapeHtml(unresolvedReasonSummary)}</div>${unresolvedHtml}</div></details>` : ''}</div>
        </div>
      </div>`;
  }


  window.WealthDividendCashflowView = Object.freeze({ cashflowDecisionHtml });
})();
