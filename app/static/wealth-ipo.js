/* Wealth IPO Subsystem Frontend Module */
(() => {
  'use strict';

  const { currentKstYearMonth, shiftIpoMonth, todayKst } = window.WealthIpoDate;
  const { classifySchedule } = window.WealthIpoDateRules;

  let currentRevision = 0;
  let familyMembers = ['아빠', '엄마', '자녀'];
  let userApplications = {};

  const applicationSource = {
    getIdentity: () => currentUserProfile?.id || currentUserProfile?.username,
    get currentRevision() { return currentRevision; },
    set currentRevision(revision) { currentRevision = revision; },
    setRevision: (revision) => { applicationSource.currentRevision = revision; },
    get userApplications() { return userApplications; },
    set userApplications(applications) { userApplications = applications; },
    get familyMembers() { return familyMembers; },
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

  const renderApplicationControls = (ipoId, app) =>
    window.WealthIpoApplicantView.renderApplicationControls(ipoId, app, applicationSource.familyMembers, escapeHtml);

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
    source: applicationSource,
    escapeHtml,
    requestApi: (url) => api(url),
    refreshApplicantViews,
    openLinkedPnlRecord: (record) => {
      closeDetailDialog();
      return openPnlRecordDialog(record);
    },
  });

  const { attachCheckboxListeners } = window.WealthIpoApplicationController.create({
    source: applicationSource,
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
      get userApplications() { return applicationSource.userApplications; },
      get familyMembers() { return applicationSource.familyMembers; },
      get currentRevision() { return applicationSource.currentRevision; },
    },
    escapeHtml, formatMoney, classifySchedule, todayKst, currentKstYearMonth, shiftIpoMonth,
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
    setUserApplications: (apps) => { applicationSource.userApplications = apps || {}; },
    renderIpoList,
  };

  function shouldLoadIpoOnModuleReady() {
    return document.querySelector('.wealth-workspace')?.dataset.activeView === 'income' &&
      document.querySelector('#incomeTabs [data-income="ipo"]')?.getAttribute('aria-selected') === 'true';
  }

  // A direct IPO route can mount before authentication finishes.
  window.addEventListener('wealth:auth-session', ({detail}) => {
    if (detail?.authenticated && shouldLoadIpoOnModuleReady()) void loadIpoSchedule();
  });
  if (shouldLoadIpoOnModuleReady()) void loadIpoSchedule();
})();
