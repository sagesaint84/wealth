// Dates are current before any API request; initial HTML contains neutral labels.
function initializeSummaryPeriodLabels() {
  return window.WealthAppShellController.initializeSummaryPeriodLabels(getKstYearMonth);
}

initializeSummaryPeriodLabels();

const $ = (selector) => document.querySelector(selector);
let dashboard = null;
let rawDashboard = null; // 필터링 전 원본 서버 데이터
let currentOwner = '모두'; // 선택된 가족 구성원

const dashboardOwnerModel = window.WealthDashboardOwnerModel;
const dashboardInputs = {
  get rawDashboard() { return rawDashboard; },
  get allAssetRecords() { return allAssetRecords; },
  get pnlData() { return pnlData; },
  get actualDividendData() { return actualDividendData; },
  get rawLoanAccounts() { return accountFeature.rawLoanAccounts; },
  get rawBankAccounts() { return accountFeature.rawBankAccounts; },
  get rawSavingsAccounts() { return accountFeature.rawSavingsAccounts; },
  get rawInsuranceAccounts() { return insuranceFeature.rawInsuranceAccounts; },
  get rawRealEstates() { return realEstateFeature.rawRealEstates; },
};

Object.assign(window, {
  computeFilteredSummary: dashboardOwnerModel.computeFilteredSummary,
  classifyHolding: dashboardOwnerModel.classifyHolding,
  computeFilteredSectors: dashboardOwnerModel.computeFilteredSectors,
  computeFilteredCurrencySummary: dashboardOwnerModel.computeFilteredCurrencySummary,
  calculateDashboardDebt: dashboardOwnerModel.calculateDashboardDebt,
  finiteRealizedPnlNumber: dashboardOwnerModel.finiteRealizedPnlNumber,
  summarizeRealizedPnlRows: dashboardOwnerModel.summarizeRealizedPnlRows,
  buildRealizedPnlDisplaySummary: dashboardOwnerModel.buildRealizedPnlDisplaySummary,
});

function computeFilteredClassifications(holdings, accounts, fxRates, owner = '모두', rawData = null) {
  return dashboardOwnerModel.computeFilteredClassifications(holdings, accounts, fxRates, owner, rawData, dashboardInputs);
}

function computeFilteredDayChange(holdings, rawDayChange, owner = '모두', currentTotalValue = 0) {
  return dashboardOwnerModel.computeFilteredDayChange(holdings, rawDayChange, owner, currentTotalValue, dashboardInputs);
}

const dashboardController = window.WealthDashboardController.create({
  $, dashboardOwnerModel, dashboardInputs,
  get currentOwner() { return currentOwner; },
  get rawDashboard() { return rawDashboard; },
  get dashboard() { return dashboard; },
  get invalidateStartupReads() { return typeof invalidateStartupReads === "function" ? invalidateStartupReads : undefined; },
  get syncHoldingSignalsContext() { return syncHoldingSignalsContext; },
  get renderWithOwner() { return renderWithOwner; },
  get loadAssetRecords() { return loadAssetRecords; },
  get isLedgerViewActive() { return isLedgerViewActive; },
  get loadLedger() { return loadLedger; },
  get currentDividendMode() { return currentDividendMode; },
  get loadDividends() { return loadDividends; },
  get loadActualDividends() { return loadActualDividends; },
  get selectedDividendYear() { return selectedDividendYear; },
  get loadRealizedPnl() { return loadRealizedPnl; },
  get selectedPnlYear() { return selectedPnlYear; },
  get currentPnlTradeType() { return currentPnlTradeType; },
  get updateOverviewCardsAllTime() { return updateOverviewCardsAllTime; },
  get api() { return api; },
  get investmentSummaryView() { return investmentSummaryView; },
  get money() { return money; },
  get getKstYearMonth() { return getKstYearMonth; },
  get render() { return render; },
  get renderSummary() { return renderSummary; },
  get renderAccounts() { return renderAccounts; },
  get renderSavings() { return renderSavings; },
  get renderInsurance() { return renderInsurance; },
  get renderRealEstate() { return renderRealEstate; },
  get renderAssetTaxInformation() { return renderAssetTaxInformation; },
  retainDashboardData(data) {
    accountFeature.replaceBankingData(data.savings_accounts || [], data.bank_accounts || [], data.loan_accounts || []);
    insuranceFeature.replaceData(data.insurance_accounts || []);
    realEstateFeature.replaceData(data.real_estates || [], data.sold_real_estates);
  },
  paintBanking: owner => accountFeature.publicActions.renderSavingsWithOwner(owner),
  paintInsurance: owner => insuranceFeature.publicActions.renderInsuranceWithOwner(owner),
  paintRealEstate: owner => realEstateFeature.publicActions.renderRealEstateWithOwner(owner),
  get renderInvestmentView() { return renderInvestmentView; },
  get isTaxAdvantagedAccount() { return pensionTaxModel.isTaxAdvantagedAccount; },
  get renderHoldingsPreview() { return investmentFeature.publicActions.renderHoldingsPreview; },
  get loadDashboard() { return loadDashboard; },
  set currentOwner(value) {
    const changed = currentOwner !== value;
    currentOwner = value;
    if (changed) window.dispatchEvent(new Event('wealth:journal-owner-change'));
  },
  set rawDashboard(value) { rawDashboard = value; },
  set dashboard(value) { dashboard = value; },
  set dividendData(value) { dividendData = value; },
});
// Preserve writable classic-script globals for later extensions and legacy callers.
var { selectOwner, updateOverviewCardsAllTime, renderWithOwner, renderSummary, render, loadDashboard } = dashboardController;

const appShell = window.WealthAppShellController.create({
  window, document, loadLedger: () => loadLedger(),
});
Object.assign(window, {
  closeDialog: appShell.closeDialog,
  initAppTheme: appShell.initAppTheme,
  initAppVersion: appShell.initAppVersion,
  setAppTheme: appShell.setAppTheme,
  switchMainModule: appShell.switchMainModule,
  triggerPwaInstall: appShell.triggerPwaInstall,
});
appShell.bindDialogCancel();

const splitDateInput = window.WealthSplitDateInputController.create({
  window, document, getDaysInMonth: window.WealthDateHelper.getDaysInMonth,
});
window.setupAutoAdvancingDateInput = splitDateInput.setupAutoAdvancingDateInput;

const number = (value, digits = 2) => Number(value || 0).toLocaleString("ko-KR", { maximumFractionDigits: digits });
const money = (value, currency = "KRW") =>
  window.WealthFormat.createCurrencyFormatter(currency, number)(value);

function formatKoreanMoneyFriendly(val) {
  return window.WealthAppShellController.formatKoreanMoneyFriendly(val);
}

function updateKoreanCurrencyHint(input) {
  return window.WealthAppShellController.updateKoreanCurrencyHint(input, formatKoreanMoneyFriendly);
}

function refreshDialogKoreanHints(dialogEl) {
  return window.WealthAppShellController.refreshDialogKoreanHints(dialogEl, updateKoreanCurrencyHint);
}

const html = window.WealthFormat.escapeHtml;
const escapeHtml = html;
const brokerUI = window.WealthBrokerUI.create({ document, html });
window.escapeHtml = html;
const signClass = (value) => Number(value) < 0 ? "down" : "up";

appShell.bindDialogControls();

const apiClient = globalThis.WealthApiClient.create({
  getStartup: () => globalThis.WealthStartup,
  invalidateLedgerRead: () => ledgerFeature.invalidateRead(),
});
Object.assign(globalThis, {
  api: apiClient.api,
  apiRequest: apiClient.apiRequest,
  invalidateStartupReads: apiClient.invalidateStartupReads,
  finishStartupIncomeReads: apiClient.finishStartupIncomeReads,
});

// Classic-script consumers read the current epoch and inspect pending reads.
Object.defineProperties(globalThis, {
  startupReadEpoch: { configurable: true, get: apiClient.getReadEpoch },
  startupIncomeReuse: { configurable: true, get: apiClient.isStartupIncomeReuseEnabled },
  startupReadPending: { configurable: true, value: apiClient.pendingReads },
});

globalThis.WealthStartup = globalThis.WealthStartupReadController.create({
  getUserProfile: () => typeof currentUserProfile === 'undefined' ? null : currentUserProfile,
  get startupReadEpoch() { return apiClient.getReadEpoch(); },
  get currentOwner() { return currentOwner; },
  get selectedDividendYear() { return selectedDividendYear; },
  get selectedPnlYear() { return selectedPnlYear; },
  get currentPnlTradeType() { return currentPnlTradeType; },
  get currentDividendMode() { return currentDividendMode; },
  get ledgerFeature() { return ledgerFeature; },
  isDividendEntryPending: () => typeof setIncomeTab === 'function' && setIncomeTab.pendingTarget === 'dividend',
  loadMarkets: () => loadMarkets(),
  loadAssetRecords: owner => loadAssetRecords(owner),
  loadLedger: () => loadLedger(),
  loadDividends: (owner, options) => loadDividends(owner, options),
  loadActualDividends: (owner, year, prepared) => loadActualDividends(owner, year, prepared),
  loadRealizedPnl: (owner, year, tradeType) => loadRealizedPnl(owner, year, tradeType),
  updateOverviewCardsAllTime: owner => updateOverviewCardsAllTime(owner),
});

const fetchJson = api;
window.fetchJson = api;

const operationFeedback = window.WealthOperationFeedback.create({ $ });
function toast(message, isError = false) { return operationFeedback.toast(message, isError); }
function busy(button, enabled) { return operationFeedback.busy(button, enabled); }
async function action(button, request, after = loadDashboard, owner, options) {
  return operationFeedback.action(button, request, after, owner, options);
}

// ── 기간별 자산기록 필터링 ──────────────────────────────────────────────────
function filterRecordsByPeriod(records, period) { return window.WealthStockRecordsModel.filterRecordsByPeriod(records, period); }

function buildPreviousRecordMap(records) { return window.WealthStockRecordsModel.buildPreviousRecordMap(records); }

const pensionTaxModel = window.WealthPensionTaxModel;
Object.assign(window, pensionTaxModel);

const investmentFeature = window.WealthInvestmentFeatureController.create({
  get $() { return $; },
  get action() { return action; },
  get api() { return api; },
  get attachStockAutoFill() { return attachStockAutoFill; },
  calcAccountCumulativeTaxSaved: pensionTaxModel.calcAccountCumulativeTaxSaved,
  calculateOwnerYearPensionTaxBenefits: pensionTaxModel.calculateOwnerYearPensionTaxBenefits,
  prepareHoldingRows: dashboardOwnerModel.prepareHoldingRows,
  get currentOwner() { return currentOwner; },
  get currentUserProfile() { return currentUserProfile; },
  get currentWealthView() { return currentWealthView; },
  get dashboard() { return dashboard; },
  getTaxCategory: pensionTaxModel.getTaxCategory,
  get html() { return html; },
  isAccountTaxDeductible: pensionTaxModel.isAccountTaxDeductible,
  isTaxAdvantagedAccount: pensionTaxModel.isTaxAdvantagedAccount,
  get loadDashboard() { return loadDashboard; },
  get marketView() { return marketView; },
  get loadMarketRange() { return loadMarketRange; },
  get money() { return money; },
  get number() { return number; },
  get populateStockDatalists() { return populateStockDatalists; },
  get rawDashboard() { return rawDashboard; },
  get renderMarkets() { return renderMarkets; },
  get signClass() { return signClass; },
  get toast() { return toast; },
});
Object.assign(window, investmentFeature.publicActions);
// Older planning and chart scripts use these live values from the feature owner.
Object.defineProperties(window, Object.getOwnPropertyDescriptors(investmentFeature.legacyState)); // '3Y' | '5Y' | '10Y' | 'MAX'

const marketController = window.WealthMarketController.create({
  $, html, number,
  get currentUserProfile() { return currentUserProfile; },
  get currentMarketPeriod() { return currentMarketPeriod; },
  get currentMarketAllSub() { return currentMarketAllSub; },
  get renderMarkets() { return renderMarkets; },
  get loadMarkets() { return loadMarkets; },
  get api() { return api; },
});
const { marketPreferences, marketCardKey, marketView } = marketController;
var { marketPreferenceKey, hiddenMarketCards, marketCardSettings, sparkline, renderMarketFearGreed, renderMarkets, loadMarkets, loadMarketRange } = marketController;


// 주요지수 기간 선택 탭 이벤트 등록
investmentFeature.actions.bindMarketPeriod();

// ── 2. 핵심 요약 렌더링 ──────────────────────────────────────────────────────
const investmentSummaryView = window.WealthInvestmentSummaryView.create({ $, money, number });

function maskBrokerAccountNo(value) {
  const normalized = String(value || "").replace(/[\s-]+/g, "");
  return normalized ? `계좌 ****${normalized.slice(-4)}` : "";
}

investmentFeature.actions.bindSectorColors();

// ── 4. 계좌 목록 렌더링 ──────────────────────────────────────────────────────
const accountYearlyView = window.WealthAccountYearlyView.create({ html, number });

const accountFeature = window.WealthAccountFeatureController.create({
  $,
  accountYearlyView,
  action,
  get api() { return api; },
  busy,
  calculateOwnerYearPensionTaxBenefits: pensionTaxModel.calculateOwnerYearPensionTaxBenefits,
  closeDialog,
  get currentOwner() { return currentOwner; },
  get dashboard() { return dashboard; },
  html,
  isAccountTaxDeductible: pensionTaxModel.isAccountTaxDeductible,
  get loadDashboard() { return loadDashboard; },
  maskBrokerAccountNo,
  normalizeYear,
  number,
  get rawDashboard() { return rawDashboard; },
  refreshDialogKoreanHints,
  renderWithOwner,
  signClass,
  get toast() { return toast; },
});
const {
  renderAccounts,
  renderSavings,
  openBankAccountDialog,
  openSavingAccountDialog,
  openLoanAccountDialog,
  openIntegratedBankDialog,
} = accountFeature.publicActions;
Object.assign(window, accountFeature.publicActions);

// ── 4-2. 통합 계좌 카테고리 탭 (증권 / 은행 / 보험) ─────────────────────────
const insuranceFeature = window.WealthInsurancePensionFeatureController.create({
  $,
  accountYearlyView,
  api,
  calculateOwnerYearPensionTaxBenefits: pensionTaxModel.calculateOwnerYearPensionTaxBenefits,
  closeDialog,
  get currentAccountCategory() { return currentAccountCategory; },
  get currentOwner() { return currentOwner; },
  get dashboard() { return dashboard; },
  getTaxCategory: pensionTaxModel.getTaxCategory,
  html,
  isAccountTaxDeductible: pensionTaxModel.isAccountTaxDeductible,
  isContributionTaxDeductible: pensionTaxModel.isContributionTaxDeductible,
  isTaxAdvantagedAccount: pensionTaxModel.isTaxAdvantagedAccount,
  loadDashboard,
  number,
  get rawDashboard() { return rawDashboard; },
  refreshDialogKoreanHints,
  toast,
});
const {
  renderAssetTaxInformation,
  renderInsurance,
  openInsuranceAccountDialog,
} = insuranceFeature.publicActions;
Object.assign(window, insuranceFeature.publicActions);
let currentAccountCategory = window.WealthAssetCategoryState?.current() || 'securities';

// 머니 로그는 캘린더, 실현손익, 배당·이자, 가계부, 공모주 패널을 공유하며 화면만 전환합니다.
let currentIncomeTab = 'calendar';
function setIncomeTab(tab, { updateHash = true, loadContent = true } = {}) {
  const preparedDividend = arguments[1]?.preparedDividend || null;
  const selection = setIncomeTab.pendingIncomeTabSelection = (setIncomeTab.pendingIncomeTabSelection || 0) + 1;
  setIncomeTab.cancelPending?.();
  setIncomeTab.cancelPending = null;
  const tabs = document.getElementById('incomeTabs');
  const ui = window.WealthIncomeTabsController;
  const clearPending = () => ui.clearPending(document, tabs);
  clearPending();
  setIncomeTab.pendingTarget = null;
  // Hash restoration runs before the later currentDividendMode declaration.
  if (tab === 'dividend' && (document.querySelector?.('#dividendModeTabs .heatmap-tab.active')?.dataset?.divMode || 'actual') === 'actual' && !preparedDividend) {
    // Route selection is synchronous; only the first chart frame is deferred.
    // layout.navigate() may have run before this function was registered.
    currentIncomeTab = 'dividend';
    ui.applySelection(document, currentIncomeTab, false);
    if (updateHash) history.replaceState(null, '', '#dividend');
    setIncomeTab.pendingTarget = 'dividend';
    let cancelled = false, releaseWait = null;
    setIncomeTab.cancelPending = () => { cancelled = true; releaseWait?.(); clearPending(); };
    const authSession = window.WealthAuthSession;
    const navigationOwner = authSession?.capture();
    const current = () => !cancelled && selection === setIncomeTab.pendingIncomeTabSelection
      && (!navigationOwner || authSession.isCurrent(navigationOwner))
      && (!document.querySelector('.wealth-workspace') || document.querySelector('.wealth-workspace').dataset.activeView === 'income');
    const waitReady = (event, ready) => ready() ? Promise.resolve() : new Promise(resolve => {
      const finish = () => { window.removeEventListener(event, finish); releaseWait = null; resolve(); };
      releaseWait = finish;
      window.addEventListener(event, finish, {once:true});
    });
    ui.showPendingStatus(document, tabs);
    // Keep the existing controls usable while the first chart frame is prepared.
    if (currentIncomeTab !== 'dividend' || !document.querySelector('#dividendBarChartWrap .wealth-unified-chart-shell')) {
      ui.showPendingControls(document);
    }
    return (async () => {
      try {
        await waitReady('wealth:assets-ready', () => !globalThis.WealthStartup || globalThis.WealthStartup.canRead());
        if (!current()) return false;
        await waitReady('wealth:unified-ready', () => !!window.WealthUnifiedTimeseries?.prepareDividend);
        if (!current()) return false;
        const scope = window.WealthUnifiedTimeseries.dividendScopeKey();
        const prepared = await window.WealthUnifiedTimeseries.prepareDividend({refresh:true});
        if (!current() || !prepared) return false;
        if (scope !== window.WealthUnifiedTimeseries.dividendScopeKey()) return setIncomeTab(tab, {updateHash, loadContent});
        if (prepared.readEpoch !== apiClient.getReadEpoch())
          return setIncomeTab(tab, {updateHash, loadContent});
        setIncomeTab.cancelPending = null;
        return setIncomeTab(tab, {updateHash, loadContent, preparedDividend:prepared});
      } finally {
        if (selection === setIncomeTab.pendingIncomeTabSelection) {
          clearPending(); setIncomeTab.pendingTarget = null; setIncomeTab.cancelPending = null;
        }
      }
    })();
  }

  const isKnownTab = ['calendar', 'pnl', 'dividend', 'ledger', 'ipo', 'trades'].includes(tab);
  currentIncomeTab = isKnownTab ? tab : 'calendar';
  ui.applySelection(document, currentIncomeTab, true);
  if (preparedDividend && !window.WealthUnifiedTimeseries.commitDividend(preparedDividend)) {
    document.getElementById('dividendPanel')?.classList.add('wealth-income-hidden');
    return false;
  }
  if (currentIncomeTab === 'pnl' || currentIncomeTab === 'dividend') {
    window.WealthUnifiedTimeseries?.refreshVisiblePanZoom?.(
      currentIncomeTab === 'pnl' ? 'pnlBarChartWrap' : 'dividendBarChartWrap'
    );
  }
  if (updateHash) {
    const hash = currentIncomeTab === 'calendar' ? '#income' : `#${currentIncomeTab}`;
    history.replaceState(null, '', hash);
  }
  if ((loadContent || preparedDividend) && !currentUserProfile?.must_change_password) {
    globalThis.dispatchEvent?.(new CustomEvent('wealth:income-view'));
    void globalThis.WealthStartup?.loadVisible(preparedDividend);
    if (currentIncomeTab === 'calendar') window.loadCalendar?.();
    if (currentIncomeTab === 'ledger' && currentUserProfile && currentUserProfile.username !== 'admin') loadLedger();
    if (currentIncomeTab === 'ipo') window.loadIpoSchedule?.();
  }
}
window.setIncomeTab = setIncomeTab;

document.getElementById('incomeTabs')?.addEventListener('click', event => {
  const tab = event.target.closest('.income-tab');
  if (tab) void setIncomeTab(tab.dataset.income);
});
setIncomeTab(document.querySelector('.wealth-workspace')?.dataset.incomeTab || ({ pnl: 'pnl', dividend: 'dividend', ledger: 'ledger', ipo: 'ipo' }[location.hash.slice(1)] || 'calendar'), { updateHash: false, loadContent: false });

function switchAccountCategory(category) {
  category = window.WealthAssetCategoryState?.select(category) || category;
  currentAccountCategory = category;
  window.WealthAccountReorder?.setCategory(category);
  window.WealthIncomeTabsController.applyTabSelection(document.querySelectorAll('.account-cat-tab'), 'cat', category);

  const secPanel = document.getElementById('catPanelSecurities');
  const bnkPanel = document.getElementById('catPanelBanking');
  const insPanel = document.getElementById('catPanelInsurance');
  const rePanel = document.getElementById('catPanelRealEstate');
  const taxPanel = document.getElementById('catPanelTax');

  if (secPanel) secPanel.style.display = category === 'securities' ? 'block' : 'none';
  if (bnkPanel) bnkPanel.style.display = category === 'banking' ? 'block' : 'none';
  if (insPanel) insPanel.style.display = category === 'insurance' ? 'block' : 'none';
  if (rePanel) rePanel.style.display = category === 'real_estate' ? 'block' : 'none';
  if (taxPanel) taxPanel.style.display = category === 'tax' ? 'block' : 'none';
  if (category === 'tax') renderAssetTaxInformation();

  const secActs = document.getElementById('securitiesActions');
  const bnkActs = document.getElementById('bankingActions');
  const insActs = document.getElementById('insuranceActions');
  const reActs = document.getElementById('realEstateActions');

  if (secActs) secActs.style.display = category === 'securities' ? 'flex' : 'none';
  if (bnkActs) bnkActs.style.display = category === 'banking' ? 'flex' : 'none';
  if (insActs) insActs.style.display = category === 'insurance' ? 'flex' : 'none';
  if (reActs) reActs.style.display = category === 'real_estate' ? 'flex' : 'none';
  window.dispatchEvent(new CustomEvent('wealth:asset-category', { detail: category }));
}

switchAccountCategory(currentAccountCategory);

window.WealthAppShellController.bindOpenBankingResult(() => toast);

insuranceFeature.actions.bindPensionHistory();

// ── 4-3. 부동산 (자가 / 임대 / 임차 / 매도) 자산 관리 ──────────────────────────────
const incomeFeature = window.WealthIncomeFeatureController.create({
  get $() { return $; },
  get action() { return action; },
  get api() { return api; },
  get attachStockAutoFill() { return attachStockAutoFill; },
  buildRealizedPnlDisplaySummary: dashboardOwnerModel.buildRealizedPnlDisplaySummary,
  get currentOwner() { return currentOwner; },
  get dashboard() { return dashboard; },
  finiteRealizedPnlNumber: dashboardOwnerModel.finiteRealizedPnlNumber,
  get html() { return html; },
  get loadDashboard() { return loadDashboard; },
  get loadMarkets() { return loadMarkets; },
  get money() { return money; },
  get number() { return number; },
  get populateStockDatalists() { return populateStockDatalists; },
  get rawDashboard() { return rawDashboard; },
  get realEstateFeature() { return realEstateFeature; },
  get renderRealEstate() { return renderRealEstate; },
  get renderRealEstateWithOwner() { return renderRealEstateWithOwner; },
  get setIncomeTab() { return setIncomeTab; },
  get setupAutoAdvancingDateInput() { return setupAutoAdvancingDateInput; },
  get startupReadEpoch() { return apiClient.getReadEpoch(); },
  get toast() { return toast; },
  get updateKoreanCurrencyHint() { return updateKoreanCurrencyHint; },
  get updateOverviewCardsAllTime() { return updateOverviewCardsAllTime; },
});
// Later scripts replace selected public loaders and renderers to apply source and broker filters.
Object.assign(window, incomeFeature.publicActions);
// Existing classic-script consumers still share these live values.
Object.defineProperties(window, Object.getOwnPropertyDescriptors(incomeFeature.legacyState));

const realEstateFeature = window.WealthRealEstateFeatureController.create({
  $,
  api,
  closeDialog,
  get currentOwner() { return currentOwner; },
  html,
  loadDashboard,
  loadRealizedPnl,
  loanTypeLabels: accountFeature.loanTypeLabels,
  number,
  get pnlData() { return pnlData; },
  get rawDashboard() { return rawDashboard; },
  get rawLoanAccounts() { return accountFeature.rawLoanAccounts; },
  refreshDialogKoreanHints,
  toast,
  updateKoreanCurrencyHint,
});
const {
  renderRealEstate,
  renderRealEstateWithOwner,
  openRealEstateDialog,
} = realEstateFeature.publicActions;
Object.assign(window, realEstateFeature.publicActions);

investmentFeature.actions.bindHoldingSignals();

// Shared totals/raw asset state remain eager; only stock-page DOM work is lazy.
function currentWealthView() {
  return document.querySelector('.wealth-workspace')?.dataset.activeView || 'invest';
}
function isLedgerViewActive() {
  return appShell.getCurrentModule() === 'ledger' ||
    (currentWealthView() === 'income' && currentIncomeTab === 'ledger');
}


function normalizeYear(val) {
  if (!val) return "";
  const digits = String(val).replace(/\D/g, "");
  if (!digits) return "";
  const num = parseInt(digits, 10);
  if (num >= 2000 && num <= 2099) return String(num);
  if (num >= 0 && num <= 99) return String(2000 + num);
  if (num >= 1970 && num < 2000) return String(num);
  return String(num);
}
window.normalizeYear = normalizeYear;

// ── 14. 가족 구성원 관리 함수들 ──────────────────────────────────────────────
const familyFeature = window.WealthFamilyFeatureController.create({
  api,
  get currentOwner() { return currentOwner; },
  loadDashboard,
  toast,
});
const {
  openFamilyManager,
  loadFamilyMembers,
} = familyFeature.publicActions;
Object.assign(window, familyFeature.publicActions);

window.WealthGlobalActionController.bind({
  document, appShell, selectOwner, switchAccountCategory, openFamilyManager,
  accountActions: accountFeature.actions,
  familyActions: familyFeature.actions,
  incomeActions: incomeFeature.actions,
  insuranceActions: insuranceFeature.actions,
  investmentActions: investmentFeature.actions,
  realEstateActions: realEstateFeature.actions,
  confirm: (message) => window.confirm(message),
  openIntegratedBankDialog, openBankAccountDialog, openSavingAccountDialog, openLoanAccountDialog,
  openInsuranceAccountDialog, openRealEstateDialog,
});

// ── 이벤트 리스너 바인딩 ─────────────────────────────────────────────────────

// 1. 상단 계좌 연결 & 갱신 버튼
const dataActions = window.WealthGlobalActionController;
const dataOperations = {
  $,
  get api() { return api; },
  get action() { return action; },
  get currentOwner() { return currentOwner; },
  get loadAssetRecords() { return loadAssetRecords; },
  invalidateStartupReads,
  get loadDashboard() { return loadDashboard; },
  get loadLedger() { return loadLedger; },
  get loadMarkets() { return loadMarkets; },
  get toast() { return toast; },
};
dataActions.bindPortfolioRefresh(dataOperations);
window.WealthFinancialRefresh.bindFocus(dataOperations);
dataActions.bindDemo(dataOperations);
investmentFeature.actions.bindInvestmentControls();
dataActions.bindClear(dataOperations);

investmentFeature.actions.bindHoldingsList();

// 9. 계좌 목록 클릭
accountFeature.actions.bindAccountList();

// 10. 자산기록 리스트 수정/삭제 및 절세계좌 필터 클릭
investmentFeature.actions.bindRecordsAndAccountFields();

// 실현손익 추가/수정 팝업 내 등록된 계좌 선택 시 자동 채움
incomeFeature.actions.bindAccountSelects();

// 11. 폼 서브밋 핸들러들
investmentFeature.actions.bindHoldingForms();

accountFeature.actions.bindAccountImport();

investmentFeature.actions.bindAssetRecordForm();

accountFeature.actions.bindAccountCash();

accountFeature.actions.bindSaveButtons();

// ── 종목 사전 및 양방향 자동완성 (종목코드 ↔ 종목명) ─────────────────────────
const stockAutocomplete = window.WealthStockAutocomplete.create({
  api, html, document, getDashboard: () => dashboard,
  getActualDividendData: () => actualDividendData, getPnlData: () => pnlData,
});
function populateStockDatalists() { return stockAutocomplete.populateStockDatalists(); }
function attachStockAutoFill(formId, updateFieldsFn) { return stockAutocomplete.attachStockAutoFill(formId, updateFieldsFn); }

// 실제 배당금 파일 가져오기 폼 이벤트
incomeFeature.actions.bindDividendImport();

dataActions.bindBackup(dataOperations);

appShell.bindPwa();

incomeFeature.actions.bindEstimatedTooltip();
incomeFeature.actions.bindRecordForms();

// ── 화면 테마 관리 (Theme Switcher) ────────────────────────────────────────
// 창 크기 변경 시 활성화된 히트맵 재계산

investmentFeature.actions.bindHeatmapResize();

const userAccessFeature = window.WealthUserAccessFeatureController.create({
  window, document, api, html, toast, loadFamilyMembers, loadDashboard, finishStartupIncomeReads,
});
Object.defineProperty(window, 'currentUserProfile', {
  configurable: true,
  get: userAccessFeature.getCurrentUserProfile,
});
Object.assign(window, userAccessFeature.actions);
window.addEventListener('wealth:auth-session', ({detail}) => {
  if (!detail.authenticated) apiClient.resetStartupSessionReads();
});

const userCredentialsFeature = window.WealthUserCredentialsFeatureController.create({ window, document, api, toast });
Object.assign(window, userCredentialsFeature.actions);

function initSavingsListeners() {
  accountFeature.actions.bindBankForms();
  insuranceFeature.actions.bindForm(accountFeature.actions.bindSecuritiesYearlyForm);
  accountFeature.actions.bindSecuritiesTaxPreview();
  accountFeature.actions.bindLoanForm();
  realEstateFeature.actions.bindForm();
}

// ===========================================================================
// 📒 SMART FAMILY HOUSEHOLD LEDGER (스마트 가족 가계부 모듈)
// ===========================================================================
const ledgerFeature = window.WealthLedgerFeatureController.create({
  window, document, $, html, number, api, toast, busy, loadDashboard,
  setupAutoAdvancingDateInput, getKstYearMonth, shiftYearMonth, parseYearMonth,
  getOwner: () => currentOwner,
  getUsername: () => currentUserProfile?.username || '',
  getReadEpoch: apiClient.getReadEpoch,
  invalidateStartupReads,
  getAccounts: () => ({ rawDashboard, dashboard, rawBankAccounts: accountFeature.rawBankAccounts, rawSavingsAccounts: accountFeature.rawSavingsAccounts }),
});
window.WealthLedgerFeature = ledgerFeature;
Object.assign(window, ledgerFeature.actions);

// The existing chart extensions still read these classic-script bindings.
Object.defineProperties(window, {
  currentLedgerYear: { configurable: true, get: ledgerFeature.getYear },
  currentLedgerMonth: { configurable: true, get: ledgerFeature.getMonth },
  rawLedgerData: { configurable: true, get: ledgerFeature.getData, set: ledgerFeature.setData },
});
const { loadLedger } = ledgerFeature;

const brokerImports = window.WealthBrokerImportFeatureController.create({
  window, document, brokerUI, html, number, money,
  getDashboard: () => dashboard,
  loadDashboard, updateOverviewCardsAllTime, invalidateStartupReads,
  loadRealizedPnl: incomeFeature.publicActions.loadRealizedPnl,
  loadActualDividends: incomeFeature.publicActions.loadActualDividends,
  getOwner: () => currentOwner,
  getDividendYear: () => incomeFeature.legacyState.selectedDividendYear,
  getDividendMode: () => incomeFeature.legacyState.currentDividendMode,
});
Object.assign(window, brokerImports.actions);

async function bootstrap() {
  return appShell.bootstrap({
    brokerImports,
    initializeSession: () => initAuthSession(),
    initializeFeatures() {
      initSavingsListeners();
      ledgerFeature.initListeners();
      initPnlMonthNavListeners();
      initDividendMonthNavListeners();
      setupAutoAdvancingDateInput("#pnlSplitDateWrap");
      setupAutoAdvancingDateInput("#divSplitDateWrap");
      setupAutoAdvancingDateInput("#ledgerTxSplitDateWrap");
      setupAutoAdvancingDateInput("#ledgerPaySplitDateWrap");
    },
  });
}

appShell.bindLifecycle({
  bootstrap,
  getDashboard: () => rawDashboard,
  getUserProfile: () => currentUserProfile,
  getIncomeTab: () => currentIncomeTab,
  cancelPendingIncome: () => setIncomeTab.cancelPending?.(),
  renderInvestmentView,
});
