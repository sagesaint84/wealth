(() => {
  'use strict';

  function create({
    source, escapeHtml, formatMoney, classifySchedule, todayKst, currentKstYearMonth, shiftIpoMonth,
    renderApplicationControls, setIpoScheduleExcluded, attachCheckboxListeners, hydrateApplicantAccountControls,
  }) {
    // Expansion is presentation state, independent of the canonical snapshot.
    const expandedIpoIds = new Set();

    const getApplication = ipoId => source.userApplications[ipoId] || {};

    function renderScheduleCard(ipo, scheduleStatus) {
      return window.WealthIpoScheduleCardView.renderCard(ipo, {
        expanded: expandedIpoIds.has(ipo.ipo_id),
        revision: source.currentRevision,
        getApplication, renderApplicationControls, escapeHtml, formatMoney, scheduleStatus,
      });
    }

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
    let needsReviewOpen = false;

    function renderIpoList() {
      const wrapper = document.getElementById('ipoListWrapper');
      if (!wrapper) return;
      const reviewSection = wrapper.querySelector('#ipoNeedsReview');
      if (reviewSection) needsReviewOpen = Boolean(reviewSection.open);

      const hasOfficialCode = ipo => /^[A-Za-z0-9]{6}$/.test(String(ipo.stock_code || '').trim());
      const hasApplication = ipo => [ipo.ipo_id, ...(ipo.identity_alias_ids || [])].some(id => {
        const app = getApplication(id);
        return Boolean(app.applied_owners?.length || Object.keys(app.applicants || {}).length);
      });
      const scheduled = source.canonicalMarketIpos.filter(hasOfficialCode);
      const retainedApplications = source.canonicalMarketIpos.filter(ipo =>
        !hasOfficialCode(ipo) && !ipo.user_excluded && hasApplication(ipo));
      const managers = [...new Map(scheduled.flatMap(brokerFilters)
        .map(item => [item.key, item.display_name])).entries()]
        .sort(([, left], [, right]) => left.localeCompare(right, 'ko'));
      if (ipoBrokerFilter && !managers.some(([key]) => key === ipoBrokerFilter)) ipoBrokerFilter = '';
      const brokerIpos = (showExcludedSchedules ? source.canonicalMarketIpos : scheduled).filter(ipo =>
        (showExcludedSchedules ? ipo.user_excluded : !ipo.user_excluded) &&
        (showExcludedSchedules || !ipoBrokerFilter ||
          brokerFilters(ipo).some(item => item.key === ipoBrokerFilter)));
      const today = todayKst();
      const groups = { ACTIVE: [], LISTED: [], PAST_SCHEDULE: [] };
      const statuses = new Map();
      for (const ipo of brokerIpos) {
        const { group, status } = classifySchedule(ipo, today);
        statuses.set(ipo, status);
        if (group === 'LISTED' && ipoMonthExplicitlySelected &&
            ipo.actual_listing_date.slice(0, 7) !== `${ipoHistoryYear}-${String(ipoHistoryMonth).padStart(2, '0')}`) continue;
        groups[group].push(ipo);
      }
      const labels = { ACTIVE: '진행 중', LISTED: '상장완료' };
      const controls = Object.entries(labels).map(([group, label]) =>
        `<button type="button" ${window.WealthIncomeTabsController.pressedFilterAttributes('button secondary compact ipo-filter', ipoFilterGroup === group)} data-filter-group="${group}">${label} <span>${groups[group].length}</span></button>`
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
      let monthControlHtml = '';

      if (showExcludedSchedules) {
        // The exclusion view is global: do not constrain recovery to the
        // currently selected ACTIVE/LISTED tab, month, or broker filter.
        visibleIpos = brokerIpos.slice().sort(sortAsc);
      } else if (ipoFilterGroup === 'ACTIVE') {
        visibleIpos = groups.ACTIVE.sort(sortAsc);
      } else {
        visibleIpos = groups.LISTED.sort((a, b) => b.actual_listing_date.localeCompare(a.actual_listing_date));
        const current = currentKstYearMonth();
        ipoHistoryYear ??= current.year;
        ipoHistoryMonth ??= current.month;
        const monthCountText = ipoMonthExplicitlySelected ? `${ipoHistoryMonth}월 · ${groups.LISTED.length}건` : `전체 · ${groups.LISTED.length}건`;
        const pickerVal = `${ipoHistoryYear}-${String(ipoHistoryMonth).padStart(2, '0')}`;
        monthControlHtml = `
        <div class="wealth-design-number ipo-month-control money-month-nav" role="group" aria-label="공모주 월 선택">
          <button type="button" class="button secondary compact ipo-month-btn money-month-nav-btn money-month-nav-prev" id="ipoPrevMonthBtn" title="이전 달" aria-label="이전 달">◀</button>
          <button type="button" class="ipo-month-text money-month-text" id="ipoCurrentMonthText" title="클릭하여 원하는 년/월 직접 선택" aria-label="조회 월 선택">${ipoHistoryYear}년 ${ipoHistoryMonth}월</button>
          <input type="month" id="ipoMonthPicker" class="money-month-picker" aria-label="공모주 년/월 선택" value="${pickerVal}" style="position:absolute;opacity:0;pointer-events:none;width:0;height:0;" />
          <span class="ipo-month-count" id="ipoMonthCount">(${monthCountText})</span>
          <button type="button" class="button secondary compact ipo-month-btn money-month-nav-btn money-month-nav-next" id="ipoNextMonthBtn" title="다음 달" aria-label="다음 달">▶</button>
          <button type="button" class="button secondary compact ipo-month-btn money-month-nav-btn money-month-nav-today" id="ipoTodayMonthBtn" title="이번 달로 이동" aria-label="이번 달로 이동">이번달</button>
        </div>`;
      }

      let html = `<div class="ipo-filter-toolbar" role="group" aria-label="공모주 일정 필터">${controls}</div><div class="ipo-list-tools"><label class="ipo-broker-filter" for="ipoBrokerFilter">주관 증권사</label><select id="ipoBrokerFilter" class="wealth-ui-select" data-ui="select" data-select-variant="default" aria-label="공모주 주관 증권사"><option value="">전체 증권사</option>${managers.map(([key, name]) => `<option value="${escapeHtml(key)}"${key === ipoBrokerFilter ? ' selected' : ''}>${escapeHtml(name)}</option>`).join('')}</select></div><p class="ipo-sort-notice">청약 시작일 기준 · 청약일이 없으면 상장 예정일, 실제 상장일 순 · ${!showExcludedSchedules && ipoFilterGroup !== 'ACTIVE' ? '최신순' : '오래된순'} · 날짜 미확인 항목은 마지막에 표시</p>`;
      if (monthControlHtml) {
        html += monthControlHtml;
      }

      html += `<div class="ipo-schedule-toolbar"><p class="ipo-schedule-notice">제공처 일정 참고용 · 실제 청약 가능 여부는 증권사에서 확인하세요. 제외는 원본·신청·배정 기록을 지우지 않습니다.</p><button type="button" class="button secondary compact ipo-schedule-control" id="ipoExcludedToggle">${showExcludedSchedules ? "일정 목록으로" : "제외 목록 / 다시 표시"}</button></div>`;

      if (visibleIpos.length === 0) {
        if (monthControlHtml) {
          const scopeLabel = ipoFilterGroup === 'LISTED' ? '과거 공모주 일정' : '공모주 일정';
          html += `<p class="empty-text" data-ui="empty-state" style="padding:28px;text-align:center;">선택한 월(${ipoHistoryYear}년 ${ipoHistoryMonth}월)에 해당하는 ${scopeLabel}이 없습니다.</p>`;
        } else {
          html += '<p class="empty-text" data-ui="empty-state" style="padding:28px;text-align:center;">해당 조건에 맞는 공모주 일정이 없습니다.</p>';
        }
      } else {
        html += '<div id="ipoScheduleCards" class="ipo-cards-container">';
        visibleIpos.forEach(ipo => { html += renderScheduleCard(ipo, statuses.get(ipo)); });
        html += '</div>';
      }

      if (!showExcludedSchedules) {
        const needsReview = groups.PAST_SCHEDULE.sort((a, b) => compareSchedule(a, b, -1));
        html += `<details id="ipoNeedsReview"${needsReviewOpen ? ' open' : ''}>
          <summary class="button secondary compact ipo-schedule-control">확인 필요&nbsp;<span>${needsReview.length}</span>건</summary>`;
        if (needsReview.length) {
          html += '<div class="ipo-cards-container">' + needsReview.map(ipo => renderScheduleCard(ipo, statuses.get(ipo))).join('') + '</div>';
        } else {
          html += '<p class="empty-text" data-ui="empty-state">확인이 필요한 공모주 일정이 없습니다.</p>';
        }
        html += '</details>';
      }

      if (!showExcludedSchedules && retainedApplications.length) {
        html += '<div class="ipo-fallback-heading">기존 신청 기록 · 공식 종목코드 미확인</div>';
        html += '<div class="ipo-cards-container">' + retainedApplications.map(ipo => renderScheduleCard(ipo, classifySchedule(ipo, today).status)).join('') + '</div>';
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

      window.WealthIncomeTabsController.bindFilterButtons(wrapper, '.ipo-filter', {
        key: 'filterGroup',
        onSelect(value) {
          ipoFilterGroup = value;
          renderIpoList();
        },
        focusTarget: () => wrapper.querySelector('.ipo-filter.active'),
      });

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
        const app = getApplication(allChk.dataset.ipo);
        const { someChecked } = window.WealthIpoApplicantModel.applicationControlState(app, source.familyMembers);
        allChk.indeterminate = someChecked;
      });

      attachCheckboxListeners();
      hydrateApplicantAccountControls();
    }


    return {
      renderIpoList,
      getFilterGroup: () => ipoFilterGroup,
      setFilterGroup: (g) => {
        ipoFilterGroup = ['LISTED', 'PAST'].includes(g) ? 'LISTED' : 'ACTIVE';
      },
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
