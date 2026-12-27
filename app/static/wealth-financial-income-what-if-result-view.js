(() => {
  'use strict';
  function create({ money, percent, escapeHtml }) {
    const { boolValue, numberValue } = window.WealthFormValues;
  function statusForScenario(scenarioState, watchState) {
    if (scenarioState.exceeded === true) return { className: 'danger', text: '2천만원 초과' };
    if (scenarioState.at_or_above === true) return { className: 'reached', text: '2천만원 도달 · 초과 아님' };
    if (watchState.at_or_above === true) return { className: 'approach', text: '2천만원 접근 구간' };
    if (scenarioState.exceeded === null) return { className: 'unknown', text: '예상치 확인 불가' };
    return { className: 'safe', text: '2천만원 기준 미만' };
  }

  function afterTaxAssetLabel(assetType) {
    if (assetType === 'domestic_dividend_stock') return '일반 국내 배당주';
    if (assetType === 'kr_listed_us_etf') return '국내상장 해외 ETF 분배금';
    if (assetType === 'us_direct') return '미국주식 · 미국 ETF 직투 배당';
    return '선택 안 함';
  }

  function afterTaxBasisNote(assetType) {
    if (assetType === 'domestic_dividend_stock') {
      return '일반 국내 배당 원천징수(국세 14% + 개인지방소득세 1.4%) 기준입니다.';
    }
    if (assetType === 'kr_listed_us_etf') {
      return '국내상장 해외 ETF의 알려진 원천징수 세금만 반영한 screening입니다.';
    }
    if (assetType === 'us_direct') {
      return '미국 일반 조약 원천징수 15%만 반영하며 한국 최종세액·외국납부세액공제는 계산하지 않습니다.';
    }
    return '';
  }

  function registeredThresholdHtml(summary, owner, year) {
    if (!summary) return '';
    const personal = summary.personal_threshold_applied === true;
    const status = personal ? summary.status : '가족 참고 합계 · 개인별 기준은 구성원별 확인';
    const metrics = [['전체 세전 금융소득', summary.total_gross_krw],
      ['감액배당 비과세 제외금액', summary.capital_excluded_krw],
      ['고배당 분리과세 제외금액', summary.high_dividend_excluded_krw],
      ['종합과세 기준 포함액', summary.included_krw],
      ...(personal ? [['2천만원 기준까지 남은 금액', summary.remaining_krw]] : [])];
    return `<section aria-label="등록된 실제 금융소득 기준 집계"><strong>${escapeHtml(owner)} · ${escapeHtml(year)}년 실제 등록 기록</strong>
      <div class="fi-result-grid dashboard">${metrics.map(([label, amount]) => `<div class="fi-result-card"><span>${escapeHtml(label)}</span><strong>${money(amount)}</strong></div>`).join('')}
      <div class="fi-result-card ${personal ? (summary.exceeded ? 'warn' : 'safe') : ''}"><strong>${escapeHtml(status)}</strong></div></div>
      <small>등록된 자료 기준 예상 · 실제 입금·원천징수 기록은 변경하지 않습니다.${summary.high_dividend_special_tax?.special_rule_applied ? ` 고배당 신고 가정 국세 ${money(summary.high_dividend_special_tax.national_income_tax_krw)} (지방세 별도)` : ''}</small></section>`;
  }

  function renderResult(data) {
    const root = document.getElementById('financialIncomeWhatIfResult');
    if (!root) return;

    const actualHtml = registeredThresholdHtml(data?.baseline_projection?.actual_financial_income, data?.owner, data?.baseline_projection?.year);
    const high = data?.baseline_projection?.projected_high_dividend;
    const taxRecords = data?.baseline_projection?.high_dividend_records || [];
    const statusHtml = taxRecords.length ? `<details><summary>고배당 실제 배당 적용 내역 ${taxRecords.length}건</summary>${taxRecords.map(row => `<div title="${escapeHtml(row.high_dividend_reason || '')}">${escapeHtml(row.date)} · ${escapeHtml(row.name || row.code)} · ${escapeHtml(row.high_dividend_status)} ⓘ</div>`).join('')}</details>` : '';
    const highHtml = high?.special_tax?.special_rule_applied
      ? `<section><strong>고배당 분리과세 예상</strong><div class="fi-result-grid dashboard">
        <div class="fi-result-card"><span>실제 적용액</span><strong>${money(high.actual_excluded_krw)}</strong></div>
        <div class="fi-result-card"><span>향후 예상 적용액</span><strong>${money(high.future_excluded_krw)}</strong></div>
        <div class="fi-result-card"><span>분리과세 예상 국세</span><strong>${money(high.special_tax.national_income_tax_krw)}</strong></div>
        </div><small title="공시와 일반계좌가 확인된 배당에 신고 신청을 가정합니다. 지방소득세 별도.">공시 기준 · 지방소득세 별도</small></section>` : '';

    if (data?.baseline_projection?.owner === '모두') {
      root.innerHTML = actualHtml + '<p>가족 합계에는 개인별 2천만원 기준을 적용하지 않습니다. 소유자를 선택해 확인하세요.</p>';
      return;
    }
    const whatIf = data?.what_if || {};
    const threshold = whatIf?.thresholds?.comprehensive_tax || {};
    const baselineState = threshold?.baseline || {};
    const scenarioState = threshold?.scenario || {};
    const watchState = whatIf?.thresholds?.watch?.scenario || {};
    const status = statusForScenario(scenarioState, watchState);
    const baseline = whatIf.baseline_projected_gross_screening_income_krw;
    const projected = whatIf.scenario_projected_gross_screening_income_krw;
    const comprehensiveProjected = whatIf.scenario_comprehensive_tax_screening_income_krw;
    const additionalDividend = Number(whatIf.additional_dividend_gross_krw || 0);
    const totalAddition = Number(whatIf.scenario_addition_gross_krw || 0);
    const otherAddition = Math.max(totalAddition - additionalDividend, 0);
    const baselineRemaining = baselineState.remaining_krw;
    const scenarioRemaining = scenarioState.remaining_krw;

    const baselineRemainingText = baselineRemaining === null || baselineRemaining === undefined
      ? '예상치 확인 불가'
      : (baselineState.at_or_above ? '기준 도달' : money(baselineRemaining));
    const scenarioRemainingText = scenarioRemaining === null || scenarioRemaining === undefined
      ? '미래 배당 예측 데이터가 필요합니다.'
      : (scenarioState.exceeded === true
        ? '2천만원 기준을 초과했습니다.'
        : (scenarioState.at_or_above === true
          ? '2천만원 기준에 정확히 도달했습니다.'
          : `2천만원까지 ${money(scenarioRemaining)} 남음`));

    let html = actualHtml + highHtml + statusHtml + `
      <div class="fi-result-grid dashboard">
        <div class="fi-result-card">
          <span>연말 예상 기준 포함액</span>
          <strong>${money(baseline)}</strong>
          <small>현재 실제 + 향후 예상</small>
        </div>
        <div class="fi-result-card ${baselineState.exceeded ? 'warn' : 'safe'}">
          <span>2천만원까지 여유</span>
          <strong>${baselineRemainingText}</strong>
          <small>현재 예상 기준</small>
        </div>
        <div class="fi-result-card emphasized">
          <span>추가 배당 가정</span>
          <strong>${money(additionalDividend)}</strong>
          <small>${otherAddition > 0 ? `기타 금융소득 가정 ${money(otherAddition)} 별도` : '배당만 빠르게 비교'}</small>
        </div>
        <div class="fi-result-card ${status.className}">
          <span>추가 가정 후 기준 포함액</span>
          <strong>${money(comprehensiveProjected)}</strong>
          <small>${status.text} · ${scenarioRemainingText}</small>
        </div>
      </div>
    `;

    const crossed = threshold?.crossed_by_scenario === true;
    if (scenarioState.exceeded === true) {
      html += `
        <div class="fi-decision-note danger">
          <strong>${crossed ? '추가 배당으로 2천만원 기준을 넘습니다.' : '적용 후 예상 금융소득이 2천만원 기준을 초과합니다.'}</strong>
          <span>이 화면은 자산배분 판단용 screening입니다. 종합소득 최종 신고세액을 확정하는 계산서는 아닙니다.</span>
        </div>
      `;
    } else if (additionalDividend > 0 && scenarioState.at_or_above === true) {
      html += `
        <div class="fi-decision-note reached">
          <strong>추가 배당 후 2천만원 기준에 도달합니다.</strong>
          <span>초과는 아니지만 추가 금융소득이 생기면 기준을 넘을 수 있습니다.</span>
        </div>
      `;
    } else if (additionalDividend > 0 && watchState.at_or_above === true) {
      html += `
        <div class="fi-decision-note approach">
          <strong>2천만원 기준에 가까워지고 있습니다.</strong>
          <span>${scenarioRemainingText}</span>
        </div>
      `;
    } else if (additionalDividend > 0 && scenarioState.exceeded === false) {
      html += `
        <div class="fi-decision-note safe">
          <strong>현재 가정에서는 2천만원 기준 미만입니다.</strong>
          <span>${scenarioRemainingText}</span>
        </div>
      `;
    }

    const comparison = data?.investment_comparison;
    const afterTaxAssetType = document.getElementById('fiWhatIfAfterTaxAssetType')?.value || '';
    const advancedInvestmentEnabled = boolValue('fiWhatIfInvestmentEnabled');
    if (comparison && afterTaxAssetType && !advancedInvestmentEnabled) {
      const individual = comparison.individual || {};
      const taxes = individual.taxes || {};
      const knownTax = Number(taxes.known_tax_total_krw || 0);
      const afterKnownTaxCash = Number(individual.after_known_tax_cash_krw || 0);
      const investmentAmount = numberValue('fiWhatIfAfterTaxInvestment');
      const afterTaxYield = investmentAmount > 0 ? (afterKnownTaxCash / investmentAmount) * 100 : null;
      const comprehensiveWarning = individual.comprehensive_tax_screening === true
        ? ' 금융소득 2천만원 초과 screening 상태이므로 최종 종합소득세는 별도입니다.'
        : '';
      html += `
        <div class="fi-compare-block">
          <div class="fi-compare-title"><strong>추가 배당 세후 현금흐름</strong><span>${afterTaxAssetLabel(afterTaxAssetType)} · screening-only</span></div>
          <div class="fi-result-grid dashboard">
            <div class="fi-result-card"><span>세전 추가 배당</span><strong>${money(additionalDividend)}</strong><small>사용자 가정</small></div>
            <div class="fi-result-card"><span>알려진 원천징수·세금</span><strong>${money(knownTax)}</strong><small>최종 신고세액 아님</small></div>
            <div class="fi-result-card emphasized"><span>원천징수 후 예상 수령액</span><strong>${money(afterKnownTaxCash)}</strong><small>현재 알려진 세금만 차감</small></div>
            <div class="fi-result-card"><span>원천징수 후 배당수익률</span><strong>${afterTaxYield === null ? '투자금액 입력 필요' : percent(afterTaxYield)}</strong><small>원천징수 후 현금 ÷ 투자금액</small></div>
          </div>
          <div class="fi-compare-meta">${afterTaxBasisNote(afterTaxAssetType)}${comprehensiveWarning}</div>
        </div>
      `;
    }

    const tradingImpact = whatIf?.trading_impact;
    if (tradingImpact && (Number(tradingImpact?.foreign_shares?.realized_gain_krw || 0) > 0 || Number(tradingImpact?.kr_listed_overseas_etf?.taxable_gain_krw || 0) > 0)) {
      const foreign = tradingImpact.foreign_shares || {};
      const etf = tradingImpact.kr_listed_overseas_etf || {};
      const foreignTaxText = foreign.capital_gain_tax_calculated === false
        ? '금융소득 판정 미포함 · 양도세 미계산'
        : '금융소득 판정 미포함';
      html += `
        <div class="fi-compare-block">
          <div class="fi-compare-title"><strong>다른 가정의 영향</strong><span>배당 판단과 분리해서 봅니다.</span></div>
          <div class="fi-result-grid comparison">
            <div class="fi-result-card"><span>해외주식 실현차익</span><strong>${money(foreign.realized_gain_krw || 0)}</strong><small>${foreignTaxText}</small></div>
            <div class="fi-result-card"><span>해외 ETF 과세기준금액</span><strong>${money(etf.taxable_gain_krw || 0)}</strong><small>금융소득에 포함</small></div>
            <div class="fi-result-card"><span>ETF 예상 원천징수</span><strong>${money(etf.estimated_withholding_krw || 0)}</strong><small>screening · 최종세액 아님</small></div>
          </div>
        </div>
      `;
    }

    const highDividend = whatIf?.high_dividend_special_tax;
    if (highDividend) {
      const applied = highDividend.special_rule_applied === true;
      html += `
        <div class="fi-compare-block">
          <div class="fi-compare-title"><strong>2026 고배당기업 분리과세 특례</strong><span>${applied ? '특례 적용 가정' : '특례 미적용'} · screening-only</span></div>
          <div class="fi-result-grid comparison">
            <div class="fi-result-card"><span>공식 공시 확인</span><strong>${highDividend.high_dividend_company_confirmed_by_user === true ? '확인함' : '미확인'}</strong><small>앱 자동 적격판정 아님</small></div>
            <div class="fi-result-card"><span>2천만원 판정 제외액</span><strong>${money(highDividend.excluded_from_comprehensive_tax_threshold_krw || 0)}</strong><small>종합과세 판정대상 ${money(comprehensiveProjected)}</small></div>
            <div class="fi-result-card"><span>특례 국세 예상액</span><strong>${money(highDividend.national_income_tax_krw)}</strong><small>지방소득세·최종 신고세액 미포함</small></div>
          </div>
        </div>
      `;
    }

    if (comparison && advancedInvestmentEnabled) {
      const compare = comparison.comparison || {};
      const individual = Number(compare.individual_known_after_tax_value_krw || 0);
      const corporation = Number(compare.family_corporation_known_after_tax_value_krw || 0);
      const difference = Number(compare.family_corporation_minus_individual_krw || 0);
      const winner = difference > 0 ? '가족법인' : (difference < 0 ? '개인' : '동일');
      const diffClass = difference > 0 ? 'gain' : (difference < 0 ? 'loss' : '');
      const ownerLayer = comparison.corporation_to_owner || {};
      html += `
        <div class="fi-compare-block">
          <div class="fi-compare-title"><strong>투자방법 고급 비교</strong><span>필요할 때만 참고 · screening-only</span></div>
          <div class="fi-result-grid comparison">
            <div class="fi-result-card"><span>개인 투자 세후 알려진 금액</span><strong>${money(individual)}</strong></div>
            <div class="fi-result-card"><span>가족법인 세후 알려진 금액</span><strong>${money(corporation)}</strong><small>법인 유보 + 개인 배당 실수령</small></div>
            <div class="fi-result-card ${diffClass}"><span>현재 가정 우세</span><strong>${winner}</strong><small>가족법인 - 개인 ${difference >= 0 ? '+' : ''}${money(difference)}</small></div>
          </div>
          <div class="fi-compare-meta">법인 내부 유보 ${money(ownerLayer.retained_in_corporation_krw || 0)} · 개인 배당 실수령 ${money(ownerLayer.owner_cash_after_withholding_krw || 0)}</div>
        </div>
      `;
    }

    html += `
      <div class="fi-what-if-disclaimer">
        이 화면은 배당·금융소득 자산관리 의사결정용입니다. 세후 표시는 현재 확인 가능한 원천징수·알려진 세금만 반영한 현금흐름 screening이며, 종합소득세 신고서의 모든 공제·기납부세액·가산세 또는 최종 납부·환급세액을 확정하지 않습니다.
      </div>
    `;
    root.innerHTML = html;
  }

  function benefitLink(value) {
    try {
      const url = new URL(value);
      return url.protocol === 'https:' && ['dart.fss.or.kr', 'opendart.fss.or.kr', 'kind.krx.co.kr'].includes(url.hostname)
        && !url.username ? url.href : null;
    } catch (_) { return null; }
  }

  function renderBenefits(model) {
    const root = document.getElementById('dividendBenefitPreview');
    if (!root || !model) { if (root) root.replaceChildren(); return; }
    root.removeAttribute('aria-busy');
    const cards = (model.events || []).map((event, index) => {
      const controls = ['capital', 'high_dividend'].map(kind => {
        const view = event[kind];
        const id = `fiBenefit-${index}-${kind}`;
        const link = benefitLink(view.source_url);
        const officialStatus = { official_qualified: '공식 고배당기업 해당', official_not_qualified: '공식 고배당기업 미해당',
          not_assessed: '세금 적용 요건 미확인', not_confirmed: '공식 근거 미확인',
          source_unavailable: '공식 근거 조회 불가', eligibility_confirmed: '적용 근거 확인' }[view.official_status] || '공식 근거 미확인';
        return `<fieldset class="fi-benefit-choice"><legend>${kind === 'capital' ? '감액배당 예상 효과' : '고배당기업 분리과세'}</legend>
          <span>${escapeHtml(view.official_eligible ? '공식 근거·적용 범위 확인' : '적용 요건 미확인')} · ${escapeHtml(officialStatus)}</span>
          <div><label for="${id}"><input id="${id}" type="checkbox" data-benefit-index="${index}" data-benefit-kind="${kind}" ${view.applied || view.needs_amount ? 'checked' : ''} ${model.supported_year ? '' : 'disabled'}> 예상 혜택 적용</label>
          <button type="button" data-benefit-auto="${index}" data-benefit-kind="${kind}" ${model.supported_year ? '' : 'disabled'}>자동</button></div>
          <small>${view.mode === 'AUTO' ? 'AUTO' : view.mode === 'MANUAL_OFF' ? '사용자 제외' : view.assumed ? '사용자 가정 적용' : '사용자 적용'} · 대상 ${money(view.applied_amount_krw)}${view.overlap_removed ? ' · 감액배당 중복분 제외' : ''}</small>
          ${view.mode === 'MANUAL_ON' ? `<label for="${id}-amount">혜택 대상 금액(원)<input id="${id}-amount" data-benefit-amount="${index}" data-benefit-kind="${kind}" type="number" min="0" max="${escapeHtml(event.gross_amount_krw)}" step="1" inputmode="numeric" value="${view.selected_amount_krw === null ? '' : escapeHtml(view.selected_amount_krw)}" placeholder="대상 금액 직접 입력" required></label>` : ''}
          ${view.needs_amount ? '<strong role="status">대상 금액을 입력해야 계산할 수 있습니다.</strong>' : ''}
          ${link ? `<a href="${escapeHtml(link)}" target="_blank" rel="noopener noreferrer">공식 공시 원문 ↗</a>` : ''}
        </fieldset>`;
      }).join('');
      return `<article class="fi-benefit-card"><strong>${escapeHtml(event.name)} (${escapeHtml(event.code)})</strong>
        <div>${escapeHtml(event.payment_date || '지급일 미확인')} · 세전 예상 ${money(event.gross_amount_krw)}</div>${controls}
        <div>감액배당 예상 원천징수 부담 차이 ${money(event.estimated_capital_withholding_difference_krw)}</div></article>`;
    }).join('');
    root.innerHTML = `<div class="fi-benefit-head"><strong>이벤트별 예상 세금 혜택</strong><span>기본 세후 카드와 별도 계산 · 자동 합산 없음 · 화면 세션 내 선택 · 실제 기록 변경 없음</span></div>
      <div class="fi-benefit-scope"><label>소유자 <select id="fiBenefitOwner"><option value="모두">소유자 선택</option>${(model.owners || []).map(owner => `<option value="${escapeHtml(owner)}" ${owner === model.owner ? 'selected' : ''}>${escapeHtml(owner)}</option>`).join('')}</select></label>
      <label>과세연도 <select id="fiBenefitYear">${[2025, 2026, 2027].map(year => `<option ${year === model.tax_year ? 'selected' : ''}>${year}</option>`).join('')}</select></label></div>
      <p>${model.requires_owner ? '소유자를 선택하면 해당 소유자의 배당 이벤트를 확인합니다.' : !model.supported_year ? '현재 계산기는 2026년만 지원합니다. 다른 연도에 혜택을 자동 적용하지 않습니다.' : '근거 부족 시 일반 배당으로 계산합니다. 직접 적용하면 사용자 가정으로 구분합니다.'}</p>
      <div class="fi-benefit-grid">${cards || (model.requires_owner ? '' : '<p>해당 연도의 계산 가능한 배당 이벤트가 없습니다.</p>')}</div>
      ${model.events?.length ? `<p>선택 이벤트 일반배당 과세 검토액 ${money(model.general_taxable_dividend_krw)} · 감액배당 예상 부담 차이 ${money(model.estimated_capital_withholding_difference_krw)} · 고배당기업 국세 ${money(model.high_dividend_national_tax_krw)} · 일반 원천징수 국세 대비 차이 ${money(model.high_dividend_national_difference_vs_withholding_krw)}${model.needs_amount ? ' (입력 전 부분 계산)' : ''}</p>
      <small>고배당기업은 신고 시 분리과세 신청이 필요합니다. 국세만 단순 비교하며 지방세·종합과세와의 유불리를 확정하지 않습니다. 실제 원천징수·입금 기록은 바꾸지 않습니다.</small>` : ''}
      <div id="fiBenefitStatus" role="status" aria-live="polite"></div>`;
  }

    return { renderResult, registeredThresholdHtml, renderBenefits };
  }
  window.WealthFinancialIncomeWhatIfResultView = Object.freeze({ create });
})();
