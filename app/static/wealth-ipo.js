/* Wealth IPO Subsystem Frontend Module */
(() => {
  'use strict';

  const dateParts = (value) => {
    const match = typeof value === 'string' ? value.match(/^(\d{4})-(\d{2})-(\d{2})$/) : null;
    if (!match) return null;
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const candidate = new Date(Date.UTC(year, month - 1, day));
    if (candidate.getUTCFullYear() !== year || candidate.getUTCMonth() !== month - 1 || candidate.getUTCDate() !== day) return null;
    return { year, month, day, value };
  };

  const todayKst = (now = new Date()) => window.WealthDateHelper.getKstIsoDate(now);

  const subscriptionStatus = (ipo, today = todayKst()) => {
    if (['POSTPONED','WITHDRAWN','DATE_UNKNOWN'].includes(ipo?.market_state)
        || ['postponed','withdrawn'].includes(ipo?.sources?.dart_schedule_status?.status)) return null;
    const start = dateParts(ipo?.subscription_start);
    const end = dateParts(ipo?.subscription_end);
    const current = dateParts(today);
    if (!start || !end || !current || start.value > end.value) return null;
    if (current.value < start.value) return '예정';
    if (current.value <= end.value) return '중';
    return '마감';
  };

  const hasConfirmedListing = ipo => {
    const date = ipo?.actual_listing_date;
    const sources = ipo?.sources || {};
    return /^\d{4}-\d{2}-\d{2}$/.test(date || '') &&
      Number.isFinite(Date.parse(date)) &&
      date <= new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10) &&
      Boolean(sources.official_historical_import || sources.official_historical_online ||
        (sources.krx?.listing_confirmation_source === 'finder_stkisu' &&
         sources.naver?.actual_listing_date === date));
  };

  const ipoMonthKey = (ipo) => {
    const raw = typeof ipo?.presentation_sort_date === 'string' ? ipo.presentation_sort_date.trim() : '';
    const parts = dateParts(raw);
    if (!parts) return null;
    const mm = String(parts.month).padStart(2, '0');
    return `${parts.year}-${mm}`;
  };

  const currentKstYearMonth = () => {
    const today = todayKst();
    const parts = dateParts(today);
    if (!parts) return { year: 2026, month: 9, key: '2026-09' };
    const mm = String(parts.month).padStart(2, '0');
    return { year: parts.year, month: parts.month, key: `${parts.year}-${mm}` };
  };

  const shiftIpoMonth = (year, month, delta) => window.WealthDateHelper.shiftYearMonth(year, month, delta);

  const getLatestPastMonth = (ipos) => {
    const pastIpos = (ipos || []).filter(item => item && hasConfirmedListing(item));
    const monthKeys = [];
    pastIpos.forEach(item => {
      const key = item.actual_listing_date.slice(0, 7);
      if (key) monthKeys.push(key);
    });
    if (monthKeys.length === 0) return null;
    monthKeys.sort().reverse();
    const latest = monthKeys[0];
    const [yStr, mStr] = latest.split('-');
    return { year: parseInt(yStr, 10), month: parseInt(mStr, 10), key: latest };
  };

  window.WealthIpoDate = {
    dateParts,
    todayKst,
    subscriptionStatus,
    ipoMonthKey,
    currentKstYearMonth,
    shiftIpoMonth,
    getLatestPastMonth,
  };

  let currentRevision = 0;
  let familyMembers = ['아빠', '엄마', '자녀'];
  let userApplications = {};

  const applicationSource = {
    getIdentity: () => currentUserProfile?.id || currentUserProfile?.username,
    get currentRevision() { return currentRevision; },
    set currentRevision(revision) { currentRevision = revision; },
    get userApplications() { return userApplications; },
    set userApplications(applications) { userApplications = applications; },
    set familyMembers(members) { familyMembers = members; },
  };
  const {
    getMarketIpos, getCanonicalMarketIpos, setMarketIpos,
    loadIpoSchedule, refreshIpoSchedule, setIpoScheduleExcluded, isRefreshInFlight,
  } = window.WealthIpoMarketController.create({
    source: applicationSource,
    // The schedule and import controllers are read when a request runs.
    renderIpoList: () => renderIpoList(),
    isHistoricalImportInFlight: () => historical.isImportInFlight(),
  });
  window.setIpoScheduleExcluded = setIpoScheduleExcluded;

  const formatMoney = window.WealthFormat.formatMoney;

  function escapeHtml(str) {
    return window.WealthFormat.escapeOptionalHtml(str);
  }

  const renderApplicationControls = (ipoId, app) => {
        const appliedSet = new Set(app.applied_owners || []);
        const targetList = app.target_owners?.length ? app.target_owners : familyMembers;
      // Tri-state for '모두'
      const allChecked = targetList.length > 0 && targetList.every(m => appliedSet.has(m));
      const someChecked = !allChecked && targetList.some(m => appliedSet.has(m));

      const memberCheckboxesHtml = window.WealthIpoApplicantView.renderMembers(
        ipoId, targetList.map(member => ({ member, checked: appliedSet.has(member) })), escapeHtml,
      );
      const applicantAccountsHtml = window.WealthIpoApplicantView.renderApplicants(
        ipoId, targetList.filter(member => appliedSet.has(member)), escapeHtml,
      );
      return {allChecked,someChecked,memberCheckboxesHtml,applicantAccountsHtml};
    };

  const { openIpoDetail, refreshApplicantViews, closeDetailDialog, getOpenDetailIpoId } = window.WealthIpoDetailController.create({
    source: applicationSource,
    dependencies: {
      escapeHtml, formatMoney, renderApplicationControls, loadIpoSchedule,
      // Read the shared instances only when rendering an opened detail.
      get attachCheckboxListeners() { return attachCheckboxListeners; },
      get hydrateApplicantAccountControl() { return hydrateApplicantAccountControl; },
      get openPnlRecordDialog() {
        return typeof openPnlRecordDialog === 'function' ? openPnlRecordDialog : undefined;
      },
    },
  });
  window.WealthIpoDetail={open:openIpoDetail};

  const { hydrateApplicantAccountControls, hydrateApplicantAccountControl } = window.WealthIpoApplicantAccountController.create({
    source: {
      getIdentity: () => currentUserProfile?.id || currentUserProfile?.username,
      get currentRevision() { return currentRevision; },
      get userApplications() { return userApplications; },
      setRevision: (revision) => { currentRevision = revision; },
    },
    escapeHtml,
    requestApi: (url) => api(url),
    refreshApplicantViews,
    openLinkedPnlRecord: (record) => {
      closeDetailDialog();
      return openPnlRecordDialog(record);
    },
  });

  const { attachCheckboxListeners } = window.WealthIpoApplicationController.create({
    source: {
      getIdentity: () => currentUserProfile?.id || currentUserProfile?.username,
      get userApplications() { return userApplications; },
      setRevision: (revision) => { currentRevision = revision; },
    },
    loadIpoSchedule,
  });

  // Synchronize when applications are modified in other views (e.g. Calendar)
  window.addEventListener('wealth-ipo-app-updated', async (e) => {
    const detailIpoId = getOpenDetailIpoId();
    if (detailIpoId !== null && e.detail?.applications) await openIpoDetail(detailIpoId);
    const ipoPanel = document.getElementById('ipoPanel');
    if (ipoPanel && !ipoPanel.classList.contains('wealth-income-hidden')) {
      await loadIpoSchedule();
    }
  });

  document.getElementById('ipoRefreshBtn')?.addEventListener('click', refreshIpoSchedule);
  const schedule = window.WealthIpoScheduleController.create({
    source: {
      get canonicalMarketIpos() { return getCanonicalMarketIpos(); },
      get userApplications() { return userApplications; },
      get familyMembers() { return familyMembers; },
      get currentRevision() { return currentRevision; },
    },
    escapeHtml, formatMoney, hasConfirmedListing, currentKstYearMonth, shiftIpoMonth,
    renderApplicationControls, setIpoScheduleExcluded, attachCheckboxListeners, hydrateApplicantAccountControls,
  });
  const { renderIpoList } = schedule;

  const historical = window.WealthIpoHistoricalController.create({ setMarketIpos, isRefreshInFlight, schedule });
  document.getElementById('ipoHistoricalImportBtn')?.addEventListener('click', historical.openHistoricalImportDialog);
  document.getElementById('ipoHistoricalPreviewBtn')?.addEventListener('click', historical.previewHistoricalImport);
  document.getElementById('ipoHistoricalCommitBtn')?.addEventListener('click', historical.commitHistoricalImport);
  window.loadIpoSchedule = loadIpoSchedule;
  window.WealthIpoState = {
    getFilterGroup: schedule.getFilterGroup,
    setFilterGroup: schedule.setFilterGroup,
    getHistoryYear: schedule.getHistoryYear,
    setHistoryYear: schedule.setHistoryYear,
    getHistoryMonth: schedule.getHistoryMonth,
    setHistoryMonth: schedule.setHistoryMonth,
    isHistoryInitialized: schedule.isHistoryInitialized,
    setHistoryInitialized: schedule.setHistoryInitialized,
    isMonthExplicitlySelected: schedule.isMonthExplicitlySelected,
    setMonthExplicitlySelected: schedule.setMonthExplicitlySelected,
    setAllMonthInitialized: schedule.setAllMonthInitialized,
    getMarketIpos,
    getCanonicalMarketIpos: () => getCanonicalMarketIpos().slice(),
    setMarketIpos,
    setUserApplications: (apps) => { userApplications = apps || {}; },
    renderIpoList,
  };

  function shouldLoadIpoOnModuleReady() {
    return document.querySelector('.wealth-workspace')?.dataset.activeView === 'income' &&
      document.querySelector('#incomeTabs [data-income="ipo"]')?.getAttribute('aria-selected') === 'true';
  }

  if (shouldLoadIpoOnModuleReady()) void loadIpoSchedule();
})();
