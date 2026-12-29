(() => {
  'use strict';

  const SCORE_CORE_LABELS = {
    institutional_competition_ratio: '기관경쟁률',
    lockup_commitment_ratio: '의무보유확약률',
    tradable_share_ratio: '유통가능주식비율',
    pricing_discipline: '공모가 결정정보',
  };
  function scoreDiagnosticText(score) {
    if (!score || typeof score !== 'object') return '점수 데이터가 아직 생성되지 않았습니다.';
    if (score.status === 'NOT_APPLICABLE') return '';
    if (typeof score.score === 'number' && Number.isFinite(score.score)) return '';
    const isCalculating = score.is_calculating === true || score.score === null || score.score === undefined;
    if (!isCalculating) return '';

    const parts = [];
    const coverage = Number(score.coverage);
    if (Number.isFinite(coverage)) parts.push(`데이터 ${coverage}%`);
    const missing = Array.isArray(score.core_missing) ? score.core_missing : [];
    if (missing.length > 0) {
      const labels = missing.map(key => SCORE_CORE_LABELS[key] || String(key));
      parts.push(`부족: ${labels.join(', ')}`);
    } else if (Number.isFinite(coverage) && coverage < 75) {
      parts.push('정식 점수 기준 75% 미만');
    }
    return parts.join(' · ') || '점수 입력 데이터를 확인 중입니다.';
  }

  function trustedMetalogosUrl(value) {
    const raw = String(value || '').trim();
    if (!raw) return '';
    try {
      const url = new URL(raw);
      const host = url.hostname.toLowerCase();
      if (url.protocol !== 'https:') return '';
      if (host !== 'metalogos.ai' && host !== 'www.metalogos.ai') return '';
      if (!url.pathname.startsWith('/160ipo/stock/')) return '';
      return url.href;
    } catch (_err) {
      return '';
    }
  }

  function compactReferenceNumber(value) {
    const number = Number(value);
    if (!Number.isFinite(number)) return '';
    return Number.isInteger(number) ? number.toLocaleString('ko-KR') : String(number);
  }

  function renderMetalogosReference(ipo, escapeHtml) {
    const reference = ipo?.sources?.metalogos160;
    if (!reference || typeof reference !== 'object') return '';
    const sourceUrl = trustedMetalogosUrl(reference.url);
    const value = compactReferenceNumber(reference.attractiveness_score);
    const metric = value ? `매력지수 ${value}` : '';
    if (!sourceUrl && !metric) return '';
    const link = sourceUrl ? `<a href="${escapeHtml(sourceUrl)}" target="_blank" rel="noopener noreferrer">160 원문</a>` : '';
    return `<span class="ipo-metalogos-reference" title="Metalogos 160 공개자료의 참고값입니다. Wealth IPO Score 산정에는 사용하지 않습니다.">${link}${escapeHtml(`${link && metric ? ' · ' : ''}${metric}`)}</span>`;
  }

  function renderCard(ipo, {
    expanded, revision, getApplication, renderApplicationControls, escapeHtml, formatMoney, scheduleStatus,
  }) {
    const ipoId = ipo.ipo_id;
    const detailHidden = expanded ? '' : ' hidden';
    const market = String(ipo.market || '').trim();
    const app = getApplication(ipoId);

    // Price display
    let priceText = '미정';
    if (ipo.final_offer_price) {
      priceText = `${formatMoney(ipo.final_offer_price)} 원 (확정)`;
    } else if (ipo.offer_band_low && ipo.offer_band_high) {
      priceText = `${formatMoney(ipo.offer_band_low)} ~ ${formatMoney(ipo.offer_band_high)} 원`;
    }

    // Schedules
    const historicalOfficial = Boolean(
      ipo.sources?.official_historical_import || ipo.sources?.official_historical_online
    );
    const retainedEnd = ipo.sources?.schedule_reconciliation?.reason === 'end_date_not_confirmed';
    const startEvidence = ipo.sources?.schedule_fields?.subscription_start;
    const startSource = startEvidence?.source === 'npay' && startEvidence.value === ipo.subscription_start
      ? ' (Npay 일정 참고)' : '';
    const subSchedule = (ipo.subscription_start && ipo.subscription_end)
      ? `${ipo.subscription_start}${startSource} ~ ${ipo.subscription_end}${retainedEnd ? ' (기존 기록 · 종료일 재확인 필요)' : ''}`
      : (historicalOfficial ? '청약일 미수집' : `${ipo.subscription_start || '시작일 미정'} ~ ${ipo.subscription_end || '종료일 미정'}`);
    const forecastSchedule = (ipo.demand_forecast_start && ipo.demand_forecast_end)
      ? `${ipo.demand_forecast_start} ~ ${ipo.demand_forecast_end}`
      : `${ipo.demand_forecast_start || '시작일 미정'} ~ ${ipo.demand_forecast_end || '종료일 미정'}`;
    const historicalAmountText = historicalOfficial
      ? (ipo.offering_amount ? `${formatMoney(ipo.offering_amount)} 원` : '미수집')
      : null;
    const listingDate = ipo.actual_listing_date || ipo.expected_listing_date || '미정';
    const marketStateLabels = { POSTPONED: '청약 연기 · 새 일정 확인 필요', WITHDRAWN: '공모 철회', UPCOMING: '청약예정', SUBSCRIPTION_OPEN: '청약중', SUBSCRIPTION_CLOSED: '청약마감', LISTING_UPCOMING: '상장예정', LISTED: '상장완료', LISTING_UNCONFIRMED: '상장 미확인', DATE_UNKNOWN: '일정 확인 필요' };
    const userStateLabels = { NOT_APPLIED: '미신청', APPLIED: '신청완료', ALLOCATED_UNSOLD: '배정 보유', PARTIALLY_SOLD: '일부 매도', FULLY_SOLD: '매도 완료', LINK_DATA_MISSING: '연결 확인 필요' };
    const reasonLabels = {api_key_missing:'DART 인증 미설정',api_key_invalid:'DART 인증 오류',network_error:'공시 통신 오류',network_disabled:'외부 통신 차단',refresh_failed:'공시 갱신 실패',legacy_not_checked:'이전 저장 일정 · 공식 확인 전',cache_not_current:'최근 공식 확인 필요',end_date_not_confirmed:'종료일 확인 필요',schedule_date_conflict:'출처 간 일정 충돌',identity_or_schedule_ambiguous:'기업 동일성 확인 필요',invalid_schedule:'일정 형식 확인 필요',conflicting_official_identifier:'기업 식별자 충돌',duplicate_stock_identifier:'종목 코드 중복 확인 필요',ambiguous_corporate_identifier:'법인 식별자 확인 필요'};
    const missingSchedule = Object.keys(ipo.sources?.npay_schedule_missing || {}).length > 0;
    const reason = ipo.sources?.schedule_reconciliation?.reason || ipo.sources?.dart_schedule_verification?.reason;
    const marketStateLabel = (marketStateLabels[scheduleStatus] || '일정 확인 필요')
      + (missingSchedule ? ' · 최신 Npay 일정에서 미확인'
        : scheduleStatus === 'DATE_UNKNOWN' && reasonLabels[reason] ? ' · ' + reasonLabels[reason] : '')
      + (ipo.identity_review_required ? ' · 기업 동일성 확인 필요' : '');
    const userStateLabel = userStateLabels[ipo.user_state] || '미신청';
    const managers = (ipo.lead_managers && ipo.lead_managers.length > 0)
      ? ipo.lead_managers.join(', ')
      : (historicalOfficial ? '미수집' : '미정');

    // Preserve each original application/account/allocation endpoint after
    // read-only company deduplication; never union or overwrite owner records.

    let { allChecked, memberCheckboxesHtml, applicantAccountsHtml } = renderApplicationControls(ipoId, app);
    for (const aliasId of ipo.identity_alias_ids || []) {
      const related = renderApplicationControls(aliasId, getApplication(aliasId));
      memberCheckboxesHtml += `<fieldset><legend>동일 기업 · 이전 신청 기록</legend>
          <label><input type="checkbox" class="ipo-all-chk" data-ipo="${escapeHtml(aliasId)}" ${related.allChecked ? 'checked' : ''} /> 모두</label>
          ${related.memberCheckboxesHtml}</fieldset>`;
      applicantAccountsHtml += related.applicantAccountsHtml;
    }

    // Score display logic (Section 1D, Section 19)
    const scoreObj = ipo.score;
    const isSpacScore = ipo.listing_track === 'spac' || (!!scoreObj && scoreObj.status === 'NOT_APPLICABLE');
    const isCalculating = !isSpacScore && (!scoreObj || scoreObj.is_calculating || scoreObj.score === null || scoreObj.score === undefined || (scoreObj.core_missing && scoreObj.core_missing.length > 0) || (scoreObj.coverage !== undefined && scoreObj.coverage < 75));

    const diagnostic = scoreDiagnosticText(scoreObj);
    const scoreExtras = `${diagnostic ? `<span class="ipo-score-diagnostic" title="${escapeHtml(diagnostic)}">${escapeHtml(diagnostic)}</span>` : ''}${renderMetalogosReference(ipo, escapeHtml)}`;
    let scoreContentHtml = '';
    if (isSpacScore) {
      scoreContentHtml = `
            <span class="ipo-score-title">Wealth IPO Score · BETA</span>
            <strong class="ipo-score-val beta-score">별도평가</strong>
          `;
    } else if (historicalOfficial) {
      scoreContentHtml = `<span class="ipo-score-title">Wealth IPO Score · BETA</span><strong class="ipo-score-val beta-score">과거자료 · 미산정</strong>`;
    } else if (isCalculating) {
      scoreContentHtml = `
            <span class="ipo-score-title">Wealth IPO Score · BETA</span>
              <strong class="ipo-score-val beta-score">점수 산정중</strong>
          `;
    } else {
      const numScore = Number(scoreObj.score);
      const grade = scoreObj.grade || '—';
      const coverage = (scoreObj.coverage !== undefined && scoreObj.coverage !== null) ? `${scoreObj.coverage}%` : '';
      const statusLabel = scoreObj.status === 'PRODUCTION' ? 'v1.0' : 'v1 · BETA';
      const comps = scoreObj.component_scores || {};

      const instDemand = (comps.institutional_demand !== undefined && comps.institutional_demand !== null) ? Math.round(comps.institutional_demand) : '—';
      const supply = (comps.supply_structure !== undefined && comps.supply_structure !== null) ? Math.round(comps.supply_structure) : '—';
      const val = (comps.valuation !== undefined && comps.valuation !== null) ? Math.round(comps.valuation) : '—';
      const fund = (comps.fundamentals !== undefined && comps.fundamentals !== null) ? Math.round(comps.fundamentals) : '—';
      const marketEnv = (comps.market_environment !== undefined && comps.market_environment !== null) ? Math.round(comps.market_environment) : '—';

      scoreContentHtml = `
            <span class="ipo-score-title">Wealth IPO Score ${escapeHtml(statusLabel)}</span>
            <div class="ipo-score-header-val">
              <strong class="ipo-score-val score-${escapeHtml(grade.toLowerCase())}">${numScore} / 100 · ${escapeHtml(grade)}</strong>
              ${coverage ? `<span class="ipo-score-coverage">신뢰도 ${escapeHtml(coverage)}</span>` : ''}
            </div>
            <div class="ipo-score-components">
              <span class="ipo-comp-pill" title="기관경쟁률/의무보유확약/공모가상단">기관수요 ${instDemand}/35</span>
              <span class="ipo-comp-pill" title="유통물량/유통시총/구주매출/3개월락업">수급구조 ${supply}/30</span>
              <span class="ipo-comp-pill" title="가격결정/상대밸류에이션">가격·가치 ${val}/15</span>
              <span class="ipo-comp-pill" title="매출성장/영업이익/부채">기업기초 ${fund}/10</span>
              <span class="ipo-comp-pill" title="최근IPO수익률/시장20일수익률">시장환경 ${marketEnv}/10</span>
            </div>
          `;
    }

    // One detail wrapper owns both score and supplemental metadata.
    const scoreTitle = !isSpacScore && !historicalOfficial && !isCalculating && scoreObj.score_as_of
      ? `기준시점: ${scoreObj.score_as_of}` : '';
    const scoreBoxHtml = `<div class="ipo-score-box"${detailHidden} title="${escapeHtml(scoreTitle)}">${scoreContentHtml}${scoreExtras}</div>`;
    const scheduleFields = Object.entries(ipo.sources?.schedule_fields || {})
      .filter(([key, evidence]) => ['subscription_start', 'subscription_end', 'expected_listing_date', 'actual_listing_date'].includes(key)
        && evidence && evidence.value === ipo[key]);
    const sourceLabels = {naver: '네이버 증권', npay: 'Npay', kind: 'KIND', dart: 'DART'};
    const fieldLabels = {subscription_start: '청약 시작일', subscription_end: '청약 종료일',
      expected_listing_date: '상장 예정일', actual_listing_date: '실제 상장일'};
    const scheduleSources = scheduleFields.flatMap(([key, evidence]) => {
      const source = sourceLabels[evidence.source];
      if (!source) return [];
      const status = evidence.source === 'kind' || evidence.source === 'dart' ? '공시 확인' : '일정 참고';
      return [`${fieldLabels[key]} ${status} (${source})`];
    });
    const observedDates = scheduleFields.map(([, e]) => e.observed_at).filter(Boolean).sort();
    const scheduleObserved = observedDates.length ? observedDates[observedDates.length - 1].slice(0, 10) : '미확인';
    const refreshAttempts = Object.entries(ipo.sources?.schedule_refresh_attempts || {})
      .filter(([, attempt]) => attempt && attempt.last_attempt_at)
      .sort((a, b) => String(a[1].last_attempt_at).localeCompare(String(b[1].last_attempt_at)));
    const latestRefreshAttempt = refreshAttempts.length ? refreshAttempts[refreshAttempts.length - 1] : null;
    const refreshOutcomeText = refreshAttempts.map(([source, attempt]) => {
      const outcome = String(attempt.outcome || '');
      const label = outcome === 'read_ok' ? '목록 조회 완료'
        : outcome.startsWith('partial') ? '일부 조회 · 기존 일정 유지'
        : outcome.includes('api_key_missing') ? '인증 미설정'
          : outcome.startsWith('source_unavailable') ? '조회 불가' : '조회 실패';
      return `${sourceLabels[source] || escapeHtml(source)} ${label}`;
    }).join(' · ');
    const refreshAttemptText = latestRefreshAttempt
      ? ` · 마지막 새로고침 시도 ${escapeHtml(latestRefreshAttempt[1].last_attempt_at.slice(0, 10))} · 조회 결과 ${refreshOutcomeText}`
      : '';

    return `
        <article class="ipo-card ipo-compact-card${expanded ? ' ipo-card-expanded' : ''}" data-ipo-id="${escapeHtml(ipoId)}" data-application-revision="${revision}">
          <div class="ipo-card-header">
            <div class="ipo-card-title-group">
              <div class="ipo-card-identity"><h3 class="ipo-company-name">${escapeHtml(ipo.company_name)}</h3>

              <span class="ipo-market-badge${market ? '' : ' ipo-market-unknown'}" title="${market ? '공식 시장 구분' : 'canonical IPO record에 시장 구분이 없습니다.'}">${escapeHtml(market || '시장 미확인')}</span>
              ${ipo.stock_code ? `<span class="ipo-code-badge">${escapeHtml(ipo.stock_code)}</span>` : ''}
              </div>
              <small class="ipo-source-meta">일정 출처 · ${escapeHtml(scheduleSources.join(' / ') || '확인 필요')} · 마지막 출처 관측 ${escapeHtml(scheduleObserved)}${refreshAttemptText}</small>
            </div>
            <div class="ipo-status-badges">
              <span class="ipo-subscription-status" data-state="${escapeHtml(scheduleStatus || 'DATE_UNKNOWN')}">${escapeHtml(marketStateLabel)}</span>
              <span class="ipo-user-status" data-state="${escapeHtml(ipo.user_state || 'NOT_APPLIED')}">${escapeHtml(userStateLabel)}</span>
            </div>
            ${scoreBoxHtml}
            <div class="ipo-card-actions">
            <button type="button" class="button secondary compact ipo-schedule-control ipo-visibility-toggle" data-ipo="${escapeHtml(ipoId)}" data-excluded="${Boolean(ipo.user_excluded)}">${ipo.user_excluded ? "다시 표시" : "일정 제외"}</button>
            <button type="button" class="button secondary compact ipo-card-detail-toggle" aria-expanded="${expanded}" aria-label="${escapeHtml(ipo.company_name || '공모주')} ${expanded ? '상세 접기' : '상세 보기'}">${expanded ? '접기' : '자세히'}</button>
            </div>
            ${ipo.excluded_schedule_changed ? '<span class="ipo-schedule-change-note">제외 후 일정 변경 · 확인 후 복원 가능</span>' : ""}
          </div>

          <div class="ipo-card-body"${detailHidden}>
            <div class="ipo-info-grid">
              <div class="ipo-info-item">
                <span class="info-label">청약 일정</span>
                <span class="wealth-design-number info-value highlight-sub">${escapeHtml(subSchedule)}</span>
              </div>
              <div class="ipo-info-item">
                <span class="info-label">공모가</span>
                <span class="wealth-design-number info-value">${escapeHtml(priceText)}</span>
              </div>
              <div class="ipo-info-item">
                <span class="info-label">${historicalOfficial ? '상장일' : '상장(예정)일'}</span>
                <span class="wealth-design-number info-value">${escapeHtml(listingDate)}</span>
              </div>
              <div class="ipo-info-item">
                <span class="info-label">${historicalOfficial ? '공모금액' : '수요예측'}</span>
                <span class="wealth-design-number info-value">${escapeHtml(historicalOfficial ? historicalAmountText : forecastSchedule)}</span>
              </div>
              ${ipo.refund_date ? `<div class="ipo-info-item"><span class="info-label">환불일</span><span class="wealth-design-number info-value">${escapeHtml(ipo.refund_date)}</span></div>` : ''}
              ${ipo.payment_date ? `<div class="ipo-info-item"><span class="info-label">납입일</span><span class="wealth-design-number info-value">${escapeHtml(ipo.payment_date)}</span></div>` : ''}
              <div class="ipo-info-item full-row">
                <span class="info-label">주관사</span>
                <span class="wealth-design-number info-value">${escapeHtml(managers)}</span>
              </div>
            </div>
          </div>

          <div class="ipo-card-footer"${detailHidden}>
            <div class="ipo-family-app-section">
              <div class="ipo-family-app-head">
                <span class="family-app-title">가족 청약 신청 현황</span>
                <label class="ipo-all-checkbox-label">
                  <input type="checkbox" class="ipo-all-chk" data-ipo="${escapeHtml(ipoId)}" ${allChecked ? 'checked' : ''} />
                  <span>모두</span>
                </label>
              </div>
              <div class="ipo-family-members-row">
                ${memberCheckboxesHtml}
              </div>
              <div class="ipo-applicant-accounts">${applicantAccountsHtml}</div>
            </div>
          </div>
        </article>`;
  }

  window.WealthIpoScheduleCardView = Object.freeze({ scoreDiagnosticText, renderMetalogosReference, renderCard });
})();
