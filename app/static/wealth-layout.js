/* Navigation and presentation only. Existing panels, handlers and owner rules are retained. */
(() => {
  'use strict';
  window.WealthApplyPeriodButtonSelection = (buttons, period) => {
    window.WealthIncomeTabsController.applyTabSelection(buttons, 'period', period, false);
  };

  const dashboardPeriods = ['1D', '1W', '1M', '1Y', 'ALL', 'TOTAL'];
  const marketAllPeriods = ['3Y', '5Y', '10Y', 'MAX'];
  const normalizePeriod = value => typeof value === 'string' ? value.trim().toUpperCase() : '';

  function createDashboardPeriodControls({ document, market, records, heatmap }) {
    function applyPeriod(id, period, area, syncControls) {
      area.setPeriod(period);
      window.WealthApplyPeriodButtonSelection(document.querySelectorAll(`#${id} .heatmap-tab`), period);
      syncControls?.();
      area.render();
    }

    function setDashboardPeriod(period, subOption = null) {
      const code = normalizePeriod(period);
      const isMarketSub = marketAllPeriods.includes(code);
      if (!dashboardPeriods.includes(code) && !isMarketSub) return;

      const explicitSub = normalizePeriod(subOption);
      if (marketAllPeriods.includes(explicitSub)) market.setAllSub(explicitSub);
      else if (isMarketSub) market.setAllSub(code);
      else if (code === 'ALL' || code === 'TOTAL') market.setAllSub('MAX');

      const all = isMarketSub || code === 'ALL' || code === 'TOTAL';
      const commonPeriod = all ? 'ALL' : code;
      applyPeriod('marketPeriodTabs', commonPeriod, market, () => window.WealthDateScope?.syncMode('market',commonPeriod));
      applyPeriod('recordPeriodTabs', commonPeriod, records);
      applyPeriod('heatmapPeriodTabs', all ? 'TOTAL' : code, heatmap);
    }

    function bindTabs(target, selector) {
      target?.addEventListener('click', event => {
        const button = event.target.closest(selector);
        if (button) setDashboardPeriod(button.dataset.period);
      });
    }

    function bindMarketPeriod() {
      if (window.WealthDateScope) {
        window.WealthDateScope.register('market',document.getElementById('marketDateControls'),scope=>{
          if (scope.mode==='RANGE') market.setRange(scope);
          else setDashboardPeriod(scope.mode);
        });
        return;
      }
      bindTabs(document, '#marketPeriodTabs .heatmap-tab');
    }

    function bindPeriodTabList(id) {
      bindTabs(document.getElementById(id), '.heatmap-tab');
    }

    return { setDashboardPeriod, bindMarketPeriod, bindPeriodTabList };
  }

  window.WealthDashboardPeriodControls = Object.freeze({ create: createDashboardPeriodControls });


  // Presentation only. Never substitute legacy valuation fields for paid-in
  // principal, nor combine period-based pensions with lump-sum/refund inputs.
  window.WealthInsuranceReturnDisplay = (accounts, owner = '모두') => {
    const items = (accounts || []).filter(item => owner === '모두' || (item.owner || '모두') === owner);
    const limit = '기간·향후 추가 납입·세금 절감액 미반영. 연환산·IRR·확정 수익률이 아닙니다.';
    let included = 0;
    const scope = () => `${!included ? '산정 가능 상품 없음' : included === items.length ? '전체 상품 기준' : '일부 상품 기준'} · ${included}/${items.length}개 상품 산정`;
    const unavailable = reason => ({rate: null, included, total: items.length, scope: scope(), description: `예상 단순수익률 미산정: ${reason}. ${limit}`});
    if (!items.length) return unavailable('대상 상품 없음');
    let paid = 0, expected = 0;
    for (const item of items) {
      if ((item.payout_type && item.payout_type !== 'lump_sum') ||
          ['national_pension', 'irp'].includes(item.insurance_type) ||
          Number(item.monthly_payout) > 0) {
        continue; // National pension/IRP/monthly pensions have a separate analysis.
      }
      if (!Number.isFinite(item.total_paid_amount) || item.total_paid_amount <= 0 ||
          !Number.isFinite(item.expected_amount) || item.expected_amount < 0 ||
          (item.monthly_payout != null && (!Number.isFinite(item.monthly_payout) || item.monthly_payout < 0)) ||
          (item.converted_total_asset != null &&
            (!Number.isFinite(item.converted_total_asset) || item.converted_total_asset !== item.expected_amount))) {
        continue;
      }
      paid += item.total_paid_amount;
      expected += item.expected_amount;
      included += 1;
    }
    if (!included) return unavailable('연금형 또는 누적납입액·예상 수령액 근거 누락/불일치 상품만 존재');
    const rate = (expected - paid) / paid * 100;
    if (!Number.isFinite(paid) || !Number.isFinite(expected) || !Number.isFinite(rate)) return unavailable('비정상 합계');
    return {rate, included, total: items.length, scope: scope(), description: `예상 단순수익률: 일시금/해약환급금 입력액과 누적납입액 비교. ${scope()}. ${limit}`};
  };
  // Display policy only: keep authoritative weights/amounts/rates untouched.
  window.WealthAssetReturnDisplay = (item, property = null, insurance = null) => {
    if (item.name === '보험') return Number.isFinite(insurance?.rate) ? insurance.rate : null;
    if (['현금·예수금', '임차보증금'].includes(item.name)) return null;
    const source = item.name === '부동산' ? property : {
      rate: item.return_rate, profit: item.profit_krw, cost: item.cost_value_krw,
    };
    if (!source || !Number.isFinite(source.rate) || !Number.isFinite(source.profit)
        || !Number.isFinite(source.cost) || source.cost <= 0) return null;
    return source.rate;
  };
  const root = document.getElementById('userAssetDashboardWrapper');
  if (!root) return;
  const routeState = window.WealthWorkspaceRoute;
  // The initial HTML already contains the current workspace and final panel parents.
  const layout = root.querySelector('.wealth-workspace');
  if (!layout) return;
  const page = key => layout.querySelector(`[data-wealth-page="${key}"]`);
  page('settings').insertAdjacentHTML('afterbegin', window.WealthSettingsSurfaceMarkup());
  const settingsHash = location.hash.slice(1);
  const requestedSettingsTab = settingsHash.startsWith('settings/') ? settingsHash.slice(9) : 'api';
  const initialSettingsTab = ['api', 'notifications', 'design'].includes(requestedSettingsTab)
    ? requestedSettingsTab : 'api';
  page('settings').querySelectorAll('[data-settings-tab]').forEach(tab => {
    const active = tab.dataset.settingsTab === initialSettingsTab;
    tab.setAttribute('aria-selected', String(active));
    tab.tabIndex = active ? 0 : -1;
  });
  page('settings').querySelectorAll('[data-settings-panel]').forEach(panel => {
    panel.hidden = panel.dataset.settingsPanel !== initialSettingsTab;
  });
  const move = (id, target) => { const node = document.getElementById(id); if (node) target.append(node); };
  const recordSide = document.getElementById('recordsPanel')?.querySelector('.record-side');
  const recordToolbar = document.getElementById('recordsPanel')?.querySelector('.records-head .toolbar');
  if (recordSide && recordToolbar) {
    const detailHead = document.createElement('div');
    detailHead.className = 'wealth-record-detail-head';
    detailHead.innerHTML = '<strong>기록 상세 보기</strong>';
    detailHead.append(recordToolbar);
    recordSide.prepend(detailHead);
  }
  const assetCategoryTabs = document.createElement('div');
  assetCategoryTabs.id = 'assetCategoryTabs';
  assetCategoryTabs.className = 'account-category-tabs wealth-section-tabs';
  assetCategoryTabs.setAttribute('role', 'tablist');
  assetCategoryTabs.setAttribute('aria-label', '자산 종류 선택');
  assetCategoryTabs.innerHTML = `
    <button type="button" class="account-cat-tab active" data-cat="securities">📈 증권</button>
    <button type="button" class="account-cat-tab" data-cat="banking">🏦 은행</button>
    <button type="button" class="account-cat-tab" data-cat="insurance">🛡️ 연금·보험</button>
    <button type="button" class="account-cat-tab" data-cat="real_estate">🏠 부동산</button>
    <button type="button" class="account-cat-tab" data-cat="tax">🧾 세금</button>`;
  const assetPanels = {securities:'catPanelSecurities',banking:'catPanelBanking',insurance:'catPanelInsurance',real_estate:'catPanelRealEstate',tax:'catPanelTax'};
  const taxPanel=document.createElement('section');taxPanel.id='catPanelTax';taxPanel.setAttribute('role','tabpanel');
  taxPanel.setAttribute('aria-label','세금 정보');document.getElementById('accountsPanel').append(taxPanel);
  const assetButtons = assetCategoryTabs.querySelectorAll('button');
  assetButtons.forEach(button => {
    button.setAttribute('role','tab'); button.setAttribute('aria-controls',assetPanels[button.dataset.cat]);
  });
  window.WealthIncomeTabsController.applyTabSelection(assetButtons, 'cat', window.WealthAssetCategoryState?.current() || 'securities');
  page('assets').prepend(assetCategoryTabs);
  const revealAssetTab = button => {
    if (!button || !assetCategoryTabs.getClientRects().length) return;
    const tab = button.getBoundingClientRect(), strip = assetCategoryTabs.getBoundingClientRect();
    if (tab.left < strip.left || tab.right > strip.right) {
      button.scrollIntoView({block:'nearest', inline:'nearest', behavior:'instant'});
    }
  };
  assetCategoryTabs.addEventListener('click', event => revealAssetTab(event.target.closest('button')));
  assetCategoryTabs.addEventListener('focusin', event => revealAssetTab(event.target.closest('button')));
  window.addEventListener('wealth:view', ({detail}) => {
    if (detail === 'assets') revealAssetTab(assetCategoryTabs.querySelector('[aria-selected="true"]'));
  });
  const incomeTabs = document.createElement('div');
  incomeTabs.id = 'incomeTabs';
  incomeTabs.className = 'wealth-section-tabs income-tabs';
  incomeTabs.setAttribute('role', 'tablist');
  incomeTabs.setAttribute('aria-label', '머니 로그 항목 선택');
  incomeTabs.innerHTML = `
    <button type="button" class="income-tab active" data-income="calendar" role="tab" aria-selected="true">📅 캘린더</button>
    <button type="button" class="income-tab" data-income="pnl" role="tab" aria-selected="false">📈 실현손익</button>
    <button type="button" class="income-tab" data-income="dividend" role="tab" aria-selected="false">💰 배당·이자</button>
    <button type="button" class="income-tab" data-income="ledger" role="tab" aria-selected="false">🧾 가계부</button>
    <button type="button" class="income-tab" data-income="ipo" role="tab" aria-selected="false">🔔 공모주</button>
    <button type="button" class="income-tab" data-income="trades" role="tab" aria-selected="false">📒 매매일지</button>`;
  const journalPanel = document.getElementById('tradeJournalPanel');
  journalPanel.classList.remove('wealth-invest-hidden');
  page('income').append(journalPanel);
  // Select detached tabs before insertion; the core reuses this same route state.
  const initialIncomeTab = routeState.resolve().incomeTab;
  window.WealthIncomeTabsController.applyTabSelection(incomeTabs.querySelectorAll('[data-income]'), 'income', initialIncomeTab);
  page('income').prepend(incomeTabs);
  const revealIncomeTab = () => {
    if (page('income').hidden) return;
    const button = incomeTabs.querySelector('[aria-selected="true"]');
    if (!button) return;
    const tab = button.getBoundingClientRect(), strip = incomeTabs.getBoundingClientRect();
    if (tab.left < strip.left || tab.right > strip.right) {
      incomeTabs.scrollLeft += tab.left < strip.left
        ? tab.left - strip.left : tab.right - strip.right;
    }
  };
  incomeTabs.addEventListener('focusin', revealIncomeTab);
  window.addEventListener('wealth:income-view', revealIncomeTab);
  window.addEventListener('resize', revealIncomeTab);

  const accountsPanel = document.getElementById('accountsPanel');
  function enhanceAccountLists(root = accountsPanel) {
    const select = selector => [...(root.matches?.(selector) ? [root] : []), ...root.querySelectorAll(selector)];
    select('.mini-delete-button').forEach(button => {
      if (button.closest('.wealth-row-more')) return;
      const more = document.createElement('details');
      more.className = 'wealth-row-more';
      const summary = document.createElement('summary');
      summary.textContent = '⋯';
      summary.setAttribute('aria-label', '추가 작업');
      button.before(more);
      more.append(summary, button);
      button.textContent = '삭제';
      button.setAttribute('aria-label', button.title || '삭제');
    });
    const labels = ['은행', '계좌 이름', '계좌 번호', '소유자', '잔고 (KRW)', '메모', '관리'];
    select('.banks-table tbody tr').forEach(row => {
      [...row.cells].forEach((cell, index) => {
        const label = labels[index] || '';
        if (cell.dataset.label !== label) cell.dataset.label = label;
      });
    });
  }
  new MutationObserver(records => {
    const added = new Set(records.flatMap(record => [...record.addedNodes])
      .filter(node => node.nodeType === 1 && accountsPanel.contains(node)));
    for (const node of added) {
      let ancestor = node.parentElement;
      while (ancestor && ancestor !== accountsPanel && !added.has(ancestor)) ancestor = ancestor.parentElement;
      if (!added.has(ancestor)) enhanceAccountLists(node);
    }
  }).observe(accountsPanel, { childList: true, subtree: true });
  enhanceAccountLists();
  const settingsCard = page('settings').querySelector('.wealth-settings-card');
  const actions = settingsCard.querySelector('.wealth-settings-actions');
  const footer = document.getElementById('appCommonFooter');
  const footerParent = footer?.parentNode;
  const accountPanel = document.getElementById('settingsAccountSection');
  if (footer) accountPanel.append(footer);
  const danger = document.getElementById('clearButton');
  if (danger) {
    const disclosure = document.createElement('details');
    disclosure.className = 'wealth-danger-zone';
    disclosure.innerHTML = '<summary>데이터 삭제 · 주의가 필요한 작업</summary><p>백업을 먼저 확인하세요. 삭제 시 기존 확인 절차가 진행됩니다.</p>';
    disclosure.append(danger);
    accountPanel.append(disclosure);
  }
  window.addEventListener('wealth:role', ({ detail }) => {
    const headerActions = document.querySelector('.topbar-actions');
    if (detail.isAdminUser) {
      if (footer && footerParent) footerParent.append(footer);
      move('topbarFamilyBtn', headerActions);
      if (danger && footer) footer.append(danger);
    } else {
      move('changePwBtn', actions);
      const logout = headerActions?.querySelector('a[href="/logout"]');
      if (logout) actions.append(logout);
    }
  });
  const homeTabs = document.getElementById('homeTabs');
  const homeButtons = [...homeTabs.querySelectorAll('[data-home-tab]')];
  const selectHomeTab = button => {
    if (!button || button.getAttribute('aria-selected') === 'true') return;
    location.hash = button.dataset.homeTab === 'portfolio' ? 'home' : `home/${button.dataset.homeTab}`;
  };
  homeTabs.addEventListener('click', event => selectHomeTab(event.target.closest('[data-home-tab]')));
  homeTabs.addEventListener('keydown', event => {
    const index = homeButtons.indexOf(event.target);
    if (index < 0) return;
    const target = {ArrowRight:(index+1)%3, ArrowLeft:(index+2)%3, Home:0, End:2}[event.key];
    if (target === undefined) return;
    event.preventDefault();
    homeButtons[target].focus({preventScroll:true});
    selectHomeTab(homeButtons[target]);
  });
  let activeView = null;
  function navigate(focus = false) {
    const { requested, key, incomeTab } = routeState.sync(layout);
    if (focus && activeView !== key) {
      document.getElementById('wealthPageTitle').focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
    activeView = key;
    if (key === 'income') {
      window.setIncomeTab?.(incomeTab, { updateHash: false });
      revealIncomeTab();
    }
    window.dispatchEvent(new CustomEvent('wealth:view', { detail: requested === 'ledger' ? 'ledger' : key }));
  }
  window.addEventListener('hashchange', () => navigate(true));
  layout.querySelector('.wealth-skip').addEventListener('click', event => {
    event.preventDefault();
    document.getElementById('wealthPageTitle').focus();
  });
  navigate();
  const won = value => window.WealthFormat.formatWon(value);
  const signedWon = value => `${Number(value) >= 0 ? '+' : ''}${won(Number(value) || 0)}`;
  const pct = value => `${Number(value) >= 0 ? '+' : ''}${Number(value || 0).toFixed(2)}%`;
  const setText = (id, value) => { const el = document.getElementById(id); if (el) el.textContent = value; };
  const setSigned = (id, value, formatter = signedWon) => { const el = document.getElementById(id); if (!el) return; const n = Number(value); el.textContent = formatter(value); el.classList.toggle('is-positive', Number.isFinite(n) && n > 0); el.classList.toggle('is-negative', Number.isFinite(n) && n < 0); };
  const investmentShares = (stock, property) => {
    const total = stock + property;
    if (!Number.isFinite(stock) || !Number.isFinite(property) || !Number.isFinite(total) || total <= 0) return ['—', '—'];
    return [stock, property].map(value => {
      const ratio = value / total * 100;
      return Number.isFinite(ratio) ? `${ratio.toFixed(1)}%` : '—';
    });
  };
  const investmentDetail = (value, share) => `${Number.isFinite(value) ? won(value) : '—'} (${share})`;
  // Store display projections only. Holdings survive tab restarts; never replay a dashboard or write response.
  const previewKey = 'wealth.home.display.v1';
  const holdingsPreviewKey = 'wealth.holdings.display.v1';
  const displayPreviewKey = 'wealth.display.views.v1';
  const dashboardPreviewKey = 'wealth.dashboard.source.v1';
  const previewStorage = {
    read(kind, owner = '모두') {
      const user = window.WealthAuthSession?.capture()?.username;
      if (!user || user === 'admin') return null;
      try {
        if (kind === 'dashboard-source') {
          const saved = JSON.parse(localStorage.getItem(dashboardPreviewKey));
          return saved?.user === user ? saved.value : null;
        }
        if (kind === 'holdings') {
          const saved = JSON.parse(localStorage.getItem(holdingsPreviewKey));
          return saved?.user === user ? saved.views?.[owner] || null : null;
        }
        const durable = JSON.parse(localStorage.getItem(displayPreviewKey));
        const entry = durable?.user === user ? durable.views?.[JSON.stringify([kind, owner])] : null;
        if (entry) return entry.value;
        const saved = JSON.parse(sessionStorage.getItem(previewKey));
        if (saved?.user !== user) return null;
        const previous = saved.views?.[JSON.stringify([kind, owner])];
        return previous && Date.now() - previous.at < 86400000 && previous.at <= Date.now() ? previous.value : null;
      } catch { return null; }
    },
    write(kind, owner, value) {
      const user = window.WealthAuthSession?.capture()?.username;
      if (!user || user === 'admin') return;
      try {
        if (kind === 'dashboard-source') {
          localStorage.setItem(dashboardPreviewKey, JSON.stringify({user, value}));
          return;
        }
        if (kind === 'holdings') {
          let saved = null;
          try { saved = JSON.parse(localStorage.getItem(holdingsPreviewKey)); } catch {}
          const views = saved?.user === user ? saved.views || {} : {};
          views[owner] = value;
          localStorage.setItem(holdingsPreviewKey, JSON.stringify({user, views}));
          return;
        }
        let saved = null;
        try { saved = JSON.parse(localStorage.getItem(displayPreviewKey)); } catch {}
        const views = saved?.user === user && saved.views ? saved.views : {};
        if (kind.startsWith('range:')) {
          for (const key of Object.keys(views)) if (key.startsWith('["range:')) delete views[key];
        }
        views[JSON.stringify([kind, owner])] = {at: Date.now(), value};
        localStorage.setItem(displayPreviewKey, JSON.stringify({user, views}));
      } catch { /* Private browsing and quota limits must not block live data. */ }
    },
    clear() {
      try { sessionStorage.removeItem(previewKey); } catch {}
    },
    clearHoldings() {
      try { localStorage.removeItem(dashboardPreviewKey); } catch {}
      try { localStorage.removeItem(holdingsPreviewKey); } catch {}
      try { localStorage.removeItem(displayPreviewKey); } catch {}
    },
  };
  window.WealthHomePreview = Object.freeze(previewStorage);
  const assetFields = ['netWorth','invest','expected','realized','safe','debt','stock','property',
    'propertyExpected','propertyExpectedRate','propertyPurchaseValue','stockExpected','stockExpectedRate',
    'dayProfit','propertyRealized','realizedTrade','dividendInterest','realizedYear','realizedMonth',
    'cash','deposits','insurance'];
  function projectSummary(summary) {
    const values = Object.fromEntries(assetFields.map(key => [key, Number.isFinite(summary[key]) ? summary[key] : null]));
    const classifications = (summary.classifications || []).map(item => ({
      name: item.name, market_value_krw: item.market_value_krw, cost_value_krw: item.cost_value_krw,
      profit_krw: item.profit_krw, return_rate: item.return_rate, holding_count: item.holding_count,
    }));
    return {...values, classifications, dayDate: summary.dayDate, owner: summary.owner,
      insuranceReturn: summary.insuranceReturn && {rate:summary.insuranceReturn.rate,
        description:summary.insuranceReturn.description}};
  }
  const portfolioPanel = document.getElementById('homeAssetPortfolioPanel');
  const previewStatus = document.createElement('p');
  previewStatus.className = 'wealth-help';
  previewStatus.setAttribute('role', 'status');
  previewStatus.hidden = true;
  portfolioPanel.querySelector('h3, h2')?.after(previewStatus);
  let selectedOwner = '모두';
  let lastAssetSummary = null;
  let assetSummarySession = null;
  const ownsAssetSummary = () => !window.WealthAuthSession || window.WealthAuthSession.isCurrent(assetSummarySession);
  const homeRenderQueue = window.WealthVisibleRenderQueue.create({
    visible: () => !!document.getElementById('homeAssetPortfolioPanel').getClientRects().length,
    isCurrent: ownsAssetSummary,
  });
  function renderAssetSummary(s) {
    setText('wealthAssetNetWorth', won(s.netWorth));
    setText('wealthAssetInvest', won(s.invest));
    setText('wealthAssetExpected', won(s.expected));
    setText('wealthAssetRealized', won(s.realized));
    setText('wealthAssetSafe', won(s.safe));
    setText('wealthAssetDebtDetail', won(s.debt));
    const [stockShare, propertyShare] = investmentShares(s.stock, s.property);
    setText('wealthAssetPropertyDetail', investmentDetail(s.property, propertyShare));
    setText('wealthAssetStockDetail', investmentDetail(s.stock, stockShare));
    setSigned('wealthAssetPropertyExpected', s.propertyExpected, value => `${signedWon(value)} (${pct(s.propertyExpectedRate)})`);
    setSigned('wealthAssetStockExpected', s.stockExpected, value => `${signedWon(value)} (${pct(s.stockExpectedRate)})`);
    setSigned('wealthAssetDayDetail', s.dayProfit);
    setText('wealthAssetDayDate', s.dayDate ? `${s.dayDate} 대비` : '전일 대비');
    setSigned('wealthAssetPropertyRealized', s.propertyRealized);
    setSigned('wealthAssetTradeDetail', s.realizedTrade);
    setSigned('wealthAssetDividendDetail', s.dividendInterest);
    setText('wealthAssetYearDetail', signedWon(s.realizedYear));
    setText('wealthAssetMonthDetail', signedWon(s.realizedMonth));
    setText('wealthAssetSafeDetail', won(s.cash));
    setText('wealthAssetDepositDetail', won(s.deposits));
    setText('wealthAssetInsuranceDetail', won(s.insurance));
    const palette = ['#9b8afb','#61c9b2','#6ea6ec','#e7bc71','#c891bd','#5aa9cf','#ef7b8e','#8bbf74','#a9a1d6'];
    const items = (s.classifications || []).filter(item => Number(item.market_value_krw || 0) > 0).map((item, index) => ({ ...item, color: window.WealthColorPreferences.register('asset_category_colors',item,palette[index % palette.length]), colorKey: window.WealthColorPreferences.keyFor('asset_category_colors',item) }));
    const total = items.reduce((sum, item) => sum + Math.max(0, Number(item.market_value_krw || 0)), 0);
    const root = document.getElementById('homePortfolioAllocation');
    const rows = items.map(item => {
      const label = item.name;
      let detail = Number(item.holding_count || 0) + '종목';
      if (label === '부동산') detail = '부동산 평가액';
      else if (label === '현금·예수금') detail = '은행 예수금·예적금 포함';
      else if (label === '보험') detail = '예상 수령액·해약환급금 등';
      const rate = window.WealthAssetReturnDisplay(item, {
        rate:s.propertyExpectedRate, profit:s.propertyExpected, cost:s.propertyPurchaseValue,
      }, s.insuranceReturn);
      const metricText = rate === null ? '' : pct(rate);
      return {...item, key:'asset:' + label, value:Number(item.market_value_krw), amountText:won(item.market_value_krw),
        detail, metricText, metricClass:rate >= 0 ? 'is-positive' : 'is-negative',
        metricTitle:label === '보험' ? s.insuranceReturn?.description || '보험 수익률' : '수익률'};
    });
    window.WealthDonutChart.renderPortfolio(root, {title:'전체 자산 구성', caption:'',
      totalText:won(s.netWorth), centerLabel:'전체 자산', centerText:window.WealthFormat.compactWon(total),
      items:rows, colorGroup:'asset_category_colors'});
  }
  document.querySelectorAll('.wealth-filter-details').forEach(node => {
    if (matchMedia('(max-width: 767px)').matches) node.open = false;
  });
  function paintSummary(summary, cached) {
    lastAssetSummary = summary;
    assetSummarySession = window.WealthAuthSession?.capture();
    previewStatus.hidden = !cached;
    previewStatus.textContent = cached ? '이전 자료 · 최신 정보 확인 중' : '';
    homeRenderQueue.update('portfolio', () => renderAssetSummary(summary));
  }
  function clearSummary() {
    lastAssetSummary = null;
    assetSummarySession = null;
    homeRenderQueue.clear();
    previewStatus.hidden = true;
    portfolioPanel.querySelectorAll('[id^="wealthAsset"]').forEach(node => {
      if (node.matches('strong,small')) {
        node.textContent = '—';
        node.classList.remove('is-positive','is-negative');
      }
    });
    document.getElementById('homePortfolioAllocation').replaceChildren();
  }
  function restoreSummary() {
    const cached = previewStorage.read('summary', selectedOwner);
    if (!cached || cached.owner !== selectedOwner || !Number.isFinite(cached.netWorth)
        || !Array.isArray(cached.classifications) || !cached.classifications.every(item =>
          item && typeof item.name === 'string' && Number.isFinite(item.market_value_krw))) {
      clearSummary();
      return;
    }
    paintSummary(cached, true);
  }
  window.addEventListener('wealth:summary', ({ detail: s }) => {
    const summary = s;
    if (!summary || !window.WealthAuthSession?.capture()) return;
    selectedOwner = summary.owner || '모두';
    if (summary.savedPreview) {
      paintSummary(summary, true);
      return;
    }
    const projected = projectSummary(summary);
    const unchanged = lastAssetSummary && JSON.stringify(projectSummary(lastAssetSummary)) === JSON.stringify(projected);
    if (!unchanged) paintSummary(summary, false);
    else {
      lastAssetSummary = summary;
      previewStatus.hidden = true;
      previewStatus.textContent = '';
    }
    previewStorage.write('summary', selectedOwner, projected);
  });
  window.addEventListener('wealth:workspace-visible', () => homeRenderQueue.flush());
  window.addEventListener('wealth:view', ({detail}) => {
    if (detail === 'home') homeRenderQueue.flush();
  });
  window.addEventListener('wealth:owner-selected', ({detail}) => {
    if (selectedOwner === detail) return;
    selectedOwner = detail;
    restoreSummary();
  });
  window.addEventListener('wealth:auth-session', ({detail}) => {
    if (!detail?.authenticated) {
      clearSummary();
      selectedOwner = '모두';
      return;
    }
    const user = window.WealthAuthSession?.capture()?.username;
    try {
      if (JSON.parse(localStorage.getItem(dashboardPreviewKey))?.user !== user) localStorage.removeItem(dashboardPreviewKey);
    } catch { try { localStorage.removeItem(dashboardPreviewKey); } catch {} }
    try {
      if (JSON.parse(localStorage.getItem(holdingsPreviewKey))?.user !== user) localStorage.removeItem(holdingsPreviewKey);
    } catch { try { localStorage.removeItem(holdingsPreviewKey); } catch {} }
    try {
      if (JSON.parse(localStorage.getItem(displayPreviewKey))?.user !== user) localStorage.removeItem(displayPreviewKey);
    } catch { try { localStorage.removeItem(displayPreviewKey); } catch {} }
    try {
      if (JSON.parse(sessionStorage.getItem(previewKey))?.user !== user) previewStorage.clear();
    } catch { previewStorage.clear(); }
    restoreSummary();
  });
  document.addEventListener('click', event => {
    if (event.target.closest?.('a[href="/logout"]')) previewStorage.clearHoldings();
  });
  window.addEventListener('wealth:colors', () => {
    if (lastAssetSummary && ownsAssetSummary()) {
      homeRenderQueue.update('portfolio', () => renderAssetSummary(lastAssetSummary));
    }
  });
  window.addEventListener('wealth:dashboard-error', () => {
    if (!previewStatus.hidden) previewStatus.textContent = '이전 자료 · 최신 정보 조회 실패';
  });
})();

// Settings operational status is an optional UI module. It fails independently
// so dashboard navigation remains available even if the module cannot load.
import('/static/wealth-automation-status.js?v=technical2').catch(() => {});
