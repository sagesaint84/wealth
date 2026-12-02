(() => {
  'use strict';

  function create({
    source, escapeHtml, formatMoney, hasConfirmedListing, currentKstYearMonth, shiftIpoMonth,
    renderApplicationControls, setIpoScheduleExcluded, attachCheckboxListeners, hydrateApplicantAccountControls,
  }) {
    // Expansion is presentation state, independent of the canonical snapshot.
    const expandedIpoIds = new Set();

    function scoreDiagnosticText(score) { return window.WealthIpoScheduleCardView.scoreDiagnosticText(score); }


    function renderMetalogosReference(ipo) { return window.WealthIpoScheduleCardView.renderMetalogosReference(ipo, escapeHtml); }
    // Presentation metadata owns identity; raw lead_managers remain display data.
    const brokerFilters = ipo => Array.isArray(ipo?.lead_manager_filters)
      ? ipo.lead_manager_filters.filter(item => item && typeof item.key === 'string' && item.key &&
        typeof item.display_name === 'string' && item.display_name)
      : [];


    let ipoFilterGroup = 'ACTIVE';
    let ipoBrokerFilter = '';
    let ipoHistoryYear = null;
    let ipoHistoryMonth = null;
    let ipoHistoryInitialized = false;
    let ipoAllMonthInitialized = false;
    let ipoMonthExplicitlySelected = false;
    let showExcludedSchedules = false;

    function renderIpoList() {
      const wrapper = document.getElementById('ipoListWrapper');
      if (!wrapper) return;

      const managers = [...new Map(source.canonicalMarketIpos.flatMap(brokerFilters)
        .map(item => [item.key, item.display_name])).entries()]
        .sort(([, left], [, right]) => left.localeCompare(right, 'ko'));
      if (ipoBrokerFilter && !managers.some(([key]) => key === ipoBrokerFilter)) ipoBrokerFilter = '';
      const brokerIpos = source.canonicalMarketIpos.filter(ipo =>
        (showExcludedSchedules ? ipo.user_excluded : !ipo.user_excluded) &&
        (showExcludedSchedules || !ipoBrokerFilter ||
          brokerFilters(ipo).some(item => item.key === ipoBrokerFilter)));
      const listed = brokerIpos.filter(hasConfirmedListing).filter(ipo =>
        !ipoMonthExplicitlySelected || ipo.actual_listing_date.slice(0, 7) ===
          `${ipoHistoryYear}-${String(ipoHistoryMonth).padStart(2, '0')}`);
      const active = brokerIpos.filter(ipo => !hasConfirmedListing(ipo));
      const counts = { ACTIVE: active.length, LISTED: listed.length };
      const labels = { ACTIVE: '진행중', LISTED: '상장완료' };
      const controls = Object.entries(labels).map(([group, label]) =>
        `<button type="button" class="button secondary compact ipo-filter${ipoFilterGroup === group ? ' active' : ''}" aria-pressed="${ipoFilterGroup === group}" data-filter-group="${group}">${label} <span>${counts[group]}</span></button>`
      ).join('');
      const sortDate = ipo => {
        const value = String(ipo.presentation_sort_date || '');
        return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) ? value : '';
      };
      const compareSchedule = (left, right, direction) => {
        const a = sortDate(left), b = sortDate(right);
        // Unknown dates follow known dates in both directions; IDs break ties.
        if (!a || !b) return a ? -1 : b ? 1 : String(left.ipo_id || '').localeCompare(String(right.ipo_id || ''));
        return direction * (a.localeCompare(b) || String(left.ipo_id || '').localeCompare(String(right.ipo_id || '')));
      };
      const sortAsc = (left, right) => compareSchedule(left, right, 1);

      let visibleIpos = [];
      let fallbackIpos = [];
      let monthControlHtml = '';

      if (showExcludedSchedules) {
        // The exclusion view is global: do not constrain recovery to the
        // currently selected ACTIVE/LISTED tab, month, or broker filter.
        visibleIpos = brokerIpos.slice().sort(sortAsc);
      } else if (ipoFilterGroup === 'ACTIVE') {
        visibleIpos = active.filter(ipo => !['POSTPONED', 'WITHDRAWN', 'DATE_UNKNOWN', 'LISTED'].includes(ipo.market_state)).sort(sortAsc);
        fallbackIpos = active.filter(ipo => !visibleIpos.includes(ipo)).sort(sortAsc);
      } else {
        visibleIpos = listed.slice().sort((a, b) => b.actual_listing_date.localeCompare(a.actual_listing_date));
        const current = currentKstYearMonth();
        ipoHistoryYear ??= current.year;
        ipoHistoryMonth ??= current.month;
        const monthCountText = ipoMonthExplicitlySelected ? `${ipoHistoryMonth}월 · ${listed.length}건` : `전체 · ${listed.length}건`;
        const pickerVal = `${ipoHistoryYear}-${String(ipoHistoryMonth).padStart(2, '0')}`;
        monthControlHtml = `
        <div class="ipo-month-control money-month-nav" role="group" aria-label="공모주 월 선택">
          <button type="button" class="button secondary compact ipo-month-btn money-month-nav-btn money-month-nav-prev" id="ipoPrevMonthBtn" title="이전 달" aria-label="이전 달">◀</button>
          <button type="button" class="ipo-month-text money-month-text" id="ipoCurrentMonthText" title="클릭하여 원하는 년/월 직접 선택" aria-label="조회 월 선택">${ipoHistoryYear}년 ${ipoHistoryMonth}월</button>
          <input type="month" id="ipoMonthPicker" class="money-month-picker" aria-label="공모주 년/월 선택" value="${pickerVal}" style="position:absolute;opacity:0;pointer-events:none;width:0;height:0;" />
          <span class="ipo-month-count" id="ipoMonthCount">(${monthCountText})</span>
          <button type="button" class="button secondary compact ipo-month-btn money-month-nav-btn money-month-nav-next" id="ipoNextMonthBtn" title="다음 달" aria-label="다음 달">▶</button>
          <button type="button" class="button secondary compact ipo-month-btn money-month-nav-btn money-month-nav-today" id="ipoTodayMonthBtn" title="이번 달로 이동" aria-label="이번 달로 이동">이번달</button>
        </div>`;
      }

      let html = `<div class="ipo-filter-toolbar" role="group" aria-label="공모주 일정 필터">${controls}</div><div class="ipo-list-tools"><label class="ipo-broker-filter" for="ipoBrokerFilter">주관 증권사</label><select id="ipoBrokerFilter" class="wealth-ui-select" data-ui="select" data-select-variant="default" aria-label="공모주 주관 증권사"><option value="">전체 증권사</option>${managers.map(([key, name]) => `<option value="${escapeHtml(key)}"${key === ipoBrokerFilter ? ' selected' : ''}>${escapeHtml(name)}</option>`).join('')}</select></div><p class="ipo-sort-notice">청약 시작일 기준 · 청약일이 없으면 상장 예정일, 실제 상장일 순 · ${!showExcludedSchedules && ipoFilterGroup === 'LISTED' ? '최신순' : '오래된순'} · 날짜 미확인 항목은 마지막에 표시</p>`;
      if (monthControlHtml) {
        html += monthControlHtml;
      }

      html += `<div class="ipo-schedule-toolbar"><p class="ipo-schedule-notice">제공처 일정 참고용 · 실제 청약 가능 여부는 증권사에서 확인하세요. 제외는 원본·신청·배정 기록을 지우지 않습니다.</p><button type="button" class="button secondary compact ipo-schedule-control" id="ipoExcludedToggle">${showExcludedSchedules ? "일정 목록으로" : "제외 목록 / 다시 표시"}</button></div>`;

      const renderCard = (ipo) => {
        let cardHtml = '';
        const ipoId = ipo.ipo_id;
        const expanded = expandedIpoIds.has(ipoId);
        const detailHidden = expanded ? '' : ' hidden';
        const market = String(ipo.market || '').trim();
        const app = source.userApplications[ipoId] || {};
        const appliedSet = new Set(app.applied_owners || []);
        const targetList = (app.target_owners && app.target_owners.length > 0) ? app.target_owners : source.familyMembers;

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
        const marketStateLabels = { POSTPONED: '청약 연기 · 새 일정 확인 필요', WITHDRAWN: '공모 철회', UPCOMING: '청약예정', SUBSCRIPTION_OPEN: '청약중', SUBSCRIPTION_CLOSED: '청약마감', LISTING_UPCOMING: '상장예정', LISTED: '상장완료', DATE_UNKNOWN: '일정 확인 필요' };
        const userStateLabels = { NOT_APPLIED: '미신청', APPLIED: '신청완료', ALLOCATED_UNSOLD: '배정 보유', PARTIALLY_SOLD: '일부 매도', FULLY_SOLD: '매도 완료', LINK_DATA_MISSING: '연결 확인 필요' };
        const reasonLabels = {api_key_missing:'DART 인증 미설정',api_key_invalid:'DART 인증 오류',network_error:'공시 통신 오류',network_disabled:'외부 통신 차단',refresh_failed:'공시 갱신 실패',legacy_not_checked:'이전 저장 일정 · 공식 확인 전',cache_not_current:'최근 공식 확인 필요',end_date_not_confirmed:'종료일 확인 필요',schedule_date_conflict:'출처 간 일정 충돌',identity_or_schedule_ambiguous:'기업 동일성 확인 필요',invalid_schedule:'일정 형식 확인 필요',conflicting_official_identifier:'기업 식별자 충돌',duplicate_stock_identifier:'종목 코드 중복 확인 필요',ambiguous_corporate_identifier:'법인 식별자 확인 필요'};
        const missingSchedule = Object.keys(ipo.sources?.npay_schedule_missing || {}).length > 0;
        const reason = ipo.sources?.schedule_reconciliation?.reason || ipo.sources?.dart_schedule_verification?.reason;
        const marketStateLabel = (hasConfirmedListing(ipo) ? '상장완료' : ipo.market_state === 'LISTED' ? '상장 상태 미확인' : (marketStateLabels[ipo.market_state] || '일정 확인 필요'))
          + (missingSchedule ? ' · 최신 Npay 일정에서 미확인'
            : ipo.market_state === 'DATE_UNKNOWN' && reasonLabels[reason] ? ' · ' + reasonLabels[reason] : '')
          + (ipo.identity_review_required ? ' · 기업 동일성 확인 필요' : '');
        const userStateLabel = userStateLabels[ipo.user_state] || '미신청';
        const managers = (ipo.lead_managers && ipo.lead_managers.length > 0)
          ? ipo.lead_managers.join(', ')
          : (historicalOfficial ? '미수집' : '미정');

        // Preserve each original application/account/allocation endpoint after
        // read-only company deduplication; never union or overwrite owner records.

        let {allChecked,someChecked,memberCheckboxesHtml,applicantAccountsHtml} = renderApplicationControls(ipoId, app);
        for (const aliasId of ipo.identity_alias_ids || []) {
          const related = renderApplicationControls(aliasId, source.userApplications[aliasId] || {});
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
        const scoreExtras = `${diagnostic ? `<span class="ipo-score-diagnostic" title="${escapeHtml(diagnostic)}">${escapeHtml(diagnostic)}</span>` : ''}${renderMetalogosReference(ipo)}`;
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
            : outcome.includes('api_key_missing') ? '인증 미설정'
              : outcome.startsWith('source_unavailable') ? '조회 불가' : '조회 실패';
          return `${sourceLabels[source] || escapeHtml(source)} ${label}`;
        }).join(' · ');
        const refreshAttemptText = latestRefreshAttempt
          ? ` · 마지막 새로고침 시도 ${escapeHtml(latestRefreshAttempt[1].last_attempt_at.slice(0, 10))} · 조회 결과 ${refreshOutcomeText}`
          : '';

        cardHtml += `
        <article class="ipo-card ipo-compact-card${expanded ? ' ipo-card-expanded' : ''}" data-ipo-id="${escapeHtml(ipoId)}" data-application-revision="${source.currentRevision}">
          <div class="ipo-card-header">
            <div class="ipo-card-title-group">
              <div class="ipo-card-identity"><h3 class="ipo-company-name">${escapeHtml(ipo.company_name)}</h3>

              <span class="ipo-market-badge${market ? '' : ' ipo-market-unknown'}" title="${market ? '공식 시장 구분' : 'canonical IPO record에 시장 구분이 없습니다.'}">${escapeHtml(market || '시장 미확인')}</span>
              ${ipo.stock_code ? `<span class="ipo-code-badge">${escapeHtml(ipo.stock_code)}</span>` : ''}
              </div>
              <small class="ipo-source-meta">일정 출처 · ${escapeHtml(scheduleSources.join(' / ') || '확인 필요')} · 마지막 출처 관측 ${escapeHtml(scheduleObserved)}${refreshAttemptText}</small>
            </div>
            <div class="ipo-status-badges">
              <span class="ipo-subscription-status" data-state="${escapeHtml(ipo.market_state || 'DATE_UNKNOWN')}">${escapeHtml(marketStateLabel)}</span>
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
                <span class="info-value highlight-sub">${escapeHtml(subSchedule)}</span>
              </div>
              <div class="ipo-info-item">
                <span class="info-label">공모가</span>
                <span class="info-value">${escapeHtml(priceText)}</span>
              </div>
              <div class="ipo-info-item">
                <span class="info-label">${historicalOfficial ? '상장일' : '상장(예정)일'}</span>
                <span class="info-value">${escapeHtml(listingDate)}</span>
              </div>
              <div class="ipo-info-item">
                <span class="info-label">${historicalOfficial ? '공모금액' : '수요예측'}</span>
                <span class="info-value">${escapeHtml(historicalOfficial ? historicalAmountText : forecastSchedule)}</span>
              </div>
              ${ipo.refund_date ? `<div class="ipo-info-item"><span class="info-label">환불일</span><span class="info-value">${escapeHtml(ipo.refund_date)}</span></div>` : ''}
              ${ipo.payment_date ? `<div class="ipo-info-item"><span class="info-label">납입일</span><span class="info-value">${escapeHtml(ipo.payment_date)}</span></div>` : ''}
              <div class="ipo-info-item full-row">
                <span class="info-label">주관사</span>
                <span class="info-value">${escapeHtml(managers)}</span>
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
        return cardHtml;
      };

      if (visibleIpos.length === 0 && fallbackIpos.length === 0) {
        if (monthControlHtml) {
          const scopeLabel = ipoFilterGroup === 'LISTED' ? '과거 공모주 일정' : '공모주 일정';
          html += `<p class="empty-text" data-ui="empty-state" style="padding:28px;text-align:center;">선택한 월(${ipoHistoryYear}년 ${ipoHistoryMonth}월)에 해당하는 ${scopeLabel}이 없습니다.</p>`;
        } else {
          html += '<p class="empty-text" data-ui="empty-state" style="padding:28px;text-align:center;">해당 조건에 맞는 공모주 일정이 없습니다.</p>';
        }
      } else {
        if (visibleIpos.length > 0) {
          html += '<div class="ipo-cards-container">';
          visibleIpos.forEach(ipo => { html += renderCard(ipo); });
          html += '</div>';
        } else if (monthControlHtml) {
          const scopeLabel = ipoFilterGroup === 'LISTED' ? '과거 공모주 일정' : '공모주 일정';
          html += `<p class="empty-text" data-ui="empty-state" style="padding:28px;text-align:center;">선택한 월(${ipoHistoryYear}년 ${ipoHistoryMonth}월)에 해당하는 ${scopeLabel}이 없습니다.</p>`;
        }

        if (fallbackIpos.length > 0) {
          html += '<div class="ipo-fallback-heading">별도 확인 · 연기·철회·일정 또는 상장 상태 미확인</div>';
          html += '<div class="ipo-cards-container">';
          fallbackIpos.forEach(ipo => { html += renderCard(ipo); });
          html += '</div>';
        }
      }

      wrapper.innerHTML = html;
      wrapper.querySelectorAll('.ipo-card-detail-toggle').forEach(button => {
        button.addEventListener('click', () => {
          const card = button.closest('.ipo-card');
          const ipoId = card.dataset.ipoId;
          const expanded = !expandedIpoIds.has(ipoId);
          if (expanded) expandedIpoIds.add(ipoId);
          else expandedIpoIds.delete(ipoId);
          card.classList.toggle('ipo-card-expanded', expanded);
          card.querySelectorAll('.ipo-card-body, .ipo-card-footer, .ipo-score-box').forEach(detail => {
            detail.hidden = !expanded;
          });
          button.textContent = expanded ? '접기' : '자세히';
          button.setAttribute('aria-expanded', String(expanded));
          const name = card.querySelector('.ipo-company-name').textContent;
          button.setAttribute('aria-label', `${name} ${expanded ? '상세 접기' : '상세 보기'}`);
        });
      });
      wrapper.querySelector('#ipoExcludedToggle')?.addEventListener('click', () => { showExcludedSchedules = !showExcludedSchedules; renderIpoList(); });
      wrapper.querySelectorAll('.ipo-visibility-toggle').forEach(button => button.addEventListener('click', async () => {
        button.disabled = true;
        try { await setIpoScheduleExcluded(button.dataset.ipo, button.dataset.excluded !== 'true'); }
        catch (error) { alert(error.message); button.disabled = false; }
      }));
      window.dispatchEvent(new CustomEvent('wealth:ipo-market-rendered'));
      wrapper.querySelector('#ipoBrokerFilter')?.addEventListener('change', event => {
        ipoBrokerFilter = event.target.value;
        renderIpoList();
        wrapper.querySelector('#ipoBrokerFilter')?.focus();
      });

      wrapper.querySelectorAll('.ipo-filter').forEach(button => button.addEventListener('click', () => {
        ipoFilterGroup = button.dataset.filterGroup === 'LISTED' ? 'LISTED' : 'ACTIVE';
        renderIpoList();
        wrapper.querySelector('.ipo-filter.active')?.focus();
      }));

      if (ipoFilterGroup === 'LISTED') {
        const prevBtn = wrapper.querySelector('#ipoPrevMonthBtn');
        const nextBtn = wrapper.querySelector('#ipoNextMonthBtn');
        const todayBtn = wrapper.querySelector('#ipoTodayMonthBtn');
        const monthText = wrapper.querySelector('#ipoCurrentMonthText');
        const monthPicker = wrapper.querySelector('#ipoMonthPicker');

        if (monthText && monthPicker) {
          monthText.addEventListener('click', () => {
            if (typeof monthPicker.showPicker === 'function') {
              try {
                monthPicker.showPicker();
              } catch (err) {
                monthPicker.focus();
                monthPicker.click();
              }
            } else {
              monthPicker.focus();
              monthPicker.click();
            }
          });
          monthPicker.addEventListener('change', (e) => {
            const val = e.target.value;
            if (val && /^\d{4}-\d{2}$/.test(val)) {
              const [yStr, mStr] = val.split('-');
              const y = parseInt(yStr, 10);
              const m = parseInt(mStr, 10);
              if (y >= 2000 && y <= 2100 && m >= 1 && m <= 12) {
                ipoHistoryYear = y;
                ipoHistoryMonth = m;
                ipoMonthExplicitlySelected = true;
                renderIpoList();
              }
            }
          });
        }

        if (prevBtn) {
          prevBtn.addEventListener('click', () => {
            const shifted = shiftIpoMonth(ipoHistoryYear, ipoHistoryMonth, -1);
            ipoHistoryYear = shifted.year;
            ipoHistoryMonth = shifted.month;
            ipoMonthExplicitlySelected = true;
            renderIpoList();
          });
        }

        if (nextBtn) {
          nextBtn.addEventListener('click', () => {
            const shifted = shiftIpoMonth(ipoHistoryYear, ipoHistoryMonth, 1);
            ipoHistoryYear = shifted.year;
            ipoHistoryMonth = shifted.month;
            ipoMonthExplicitlySelected = true;
            renderIpoList();
          });
        }

        if (todayBtn) {
          todayBtn.addEventListener('click', () => {
            const curKst = currentKstYearMonth();
            ipoHistoryYear = curKst.year;
            ipoHistoryMonth = curKst.month;
            ipoMonthExplicitlySelected = true;
            renderIpoList();
          });
        }
      }

      // Set indeterminate state on '모두' checkboxes
      wrapper.querySelectorAll('.ipo-all-chk').forEach(allChk => {
        const ipoId = allChk.dataset.ipo;
        const app = source.userApplications[ipoId] || {};
        const appliedSet = new Set(app.applied_owners || []);
        const targetList = (app.target_owners && app.target_owners.length > 0) ? app.target_owners : source.familyMembers;
        const allChecked = targetList.length > 0 && targetList.every(m => appliedSet.has(m));
        const someChecked = !allChecked && targetList.some(m => appliedSet.has(m));

        if (allChk) {
          allChk.indeterminate = someChecked;
        }
      });

      attachCheckboxListeners();
      hydrateApplicantAccountControls();
    }


    return {
      renderIpoList,
      getFilterGroup: () => ipoFilterGroup,
      setFilterGroup: (g) => { ipoFilterGroup = ['LISTED', 'PAST'].includes(g) ? 'LISTED' : 'ACTIVE'; },
      getHistoryYear: () => ipoHistoryYear,
      setHistoryYear: (y) => { ipoHistoryYear = y; },
      getHistoryMonth: () => ipoHistoryMonth,
      setHistoryMonth: (m) => { ipoHistoryMonth = m; },
      isHistoryInitialized: () => ipoHistoryInitialized,
      setHistoryInitialized: (v) => { ipoHistoryInitialized = v; },
      isMonthExplicitlySelected: () => ipoMonthExplicitlySelected,
      setMonthExplicitlySelected: (v) => { ipoMonthExplicitlySelected = v === true; },
      setAllMonthInitialized: (v) => { ipoAllMonthInitialized = v === true; },
    };
  }

  window.WealthIpoScheduleController = Object.freeze({ create });
})();
