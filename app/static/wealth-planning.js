/* User-confirmed history and investment purpose classification. No trading calls. */
(() => {
  'use strict';
  const home = document.querySelector('[data-wealth-page="home"]');
  const invest = document.querySelector('[data-wealth-page="invest"]');
  if (!home || !invest) return;
  const esc = window.WealthFormat.escapeHtml;
  const won = value => window.WealthFormat.formatWon(value);
  const session = window.WealthAuthSession;
  const summaryOwners = new WeakMap();
  const data = { state: null, summary: null, portfolioView: null, syncBlocked: false };

  const history = window.WealthPlanningHistory.create({ home, data, request, publish, session, esc, won });
  const syncStatus = document.createElement('p');
  syncStatus.className = 'wealth-help wealth-sync-status'; syncStatus.setAttribute('role', 'status');
  document.querySelector('.wealth-owner-bar').after(syncStatus);
  const buckets = window.WealthPlanningBuckets.create({ invest, syncStatus, data, request, publish, session, load, esc, won });
  // Display settings use the existing planning bucket storage contract.
  window.WealthBucketColors = Object.freeze({
    async list() {
      const owner=session.capture();
      if(!owner || owner.username==='admin')return [];
      const state=await request('',undefined,owner);
      if(!session.isCurrent(owner))return [];
      return state.buckets.map(bucket=>({id:bucket.id,label:bucket.name,
        color:bucket.color || buckets.defaultBucketColor(bucket),
        defaultColor:buckets.defaultBucketColor(bucket)}));
    },
    async save(id,color) {
      const owner=session.capture();
      if(!owner || owner.username==='admin')throw new Error('로그인이 필요합니다.');
      if(buckets.hasDraft())throw new Error('전략 버킷의 미저장 변경을 먼저 저장하거나 다시 불러와 주세요.');
      const state=await request('',undefined,owner);
      if(!session.isCurrent(owner))return;
      if(buckets.hasDraft())throw new Error('전략 버킷의 미저장 변경을 먼저 저장해 주세요.');
      const item=state.buckets.find(bucket=>bucket.id===id);
      if(!item)throw new Error('버킷을 찾을 수 없습니다. 다시 조회해 주세요.');
      const nextColor=color || buckets.defaultBucketColor(item);
      if(!window.WealthColorPicker.valid(nextColor))throw new Error('색상이 유효하지 않습니다.');
      const payload=window.WealthBucketEditorModel.payload(state,state.buckets.map(bucket=>
        bucket.id===id?{...bucket,color:window.WealthColorPicker.normalizeHexColor(nextColor)}:{...bucket}));
      const next=await request('/buckets',payload,owner);
      if(publish(next,owner))buckets.renderAfterLoad(true);
    }
  });
  const costs = window.WealthTradingCosts.create({session,getPortfolio:()=>data.portfolioView});
  const rebalancing = window.WealthRebalancingController.create({ invest, session, costs, getPortfolio: () => data.portfolioView });
  const exitSimulation = window.WealthExitSimulationController.create({costs,getPortfolio:()=>data.portfolioView});
  const nav = document.createElement('div'); nav.className = 'wealth-invest-tabs';
  nav.setAttribute('aria-label','투자 화면 선택');
  const investmentTabs = [
    ['overview','포트폴리오','portfolio'], ['heatmap','히트맵','map'],
    ['signals','기술적 신호','invest'],
    ['records','주식기록','calendar-grid'],
    ['buckets','전략 버킷','target'], ['tax_accounts','절세계좌','receipt'],
    ['holdings','보유종목','list']
  ];
  nav.innerHTML = investmentTabs.map(([key,label,icon]) =>
    `<button type="button" data-invest="${key}"><span class="wealth-ui-icon" data-icon="${icon}" aria-hidden="true"></span>${label}</button>`).join('');
  const signals = document.createElement('section');
  signals.id = 'technicalSignalsPanel';
  signals.className = 'panel wealth-invest-hidden';
  signals.innerHTML = `<h2>보유종목 기술적 신호</h2>
    <div class="settings-management-actions">
      <select id="technicalMarket" aria-label="시장"><option value="">전체 시장</option><option value="KRW">국내</option><option value="USD">해외</option></select>
      <select id="technicalDirection" aria-label="신호 방향"><option value="">전체 신호</option><option value="buy">매수 관심</option><option value="sell">매도 관심</option></select>
      <select id="technicalType" aria-label="신호 종류"><option value="">모든 지표</option></select>
      <select id="technicalPeriod" aria-label="조회 기간"><option value="1">최근 마감</option><option value="10">최근 10거래일</option></select>
    </div>
    <details class="holding-score-guide"><summary>신호 점수 계산 기준</summary>
      <p>매수·매도 방향별 신호 40점, 20일·50일 이동평균과 같은 방향이면 각각 15점, 거래량 최대 30점을 합산합니다.</p>
      <p>직전 20거래일 평균 대비 거래량이 0.8배 미만 0점, 0.8배 이상 10점, 1.2배 이상 20점, 1.5배 이상 30점입니다. 자료가 부족하면 점수를 표시하지 않습니다. 점수는 수익 확률이 아닙니다.</p>
      <p>차트 패턴은 완료된 일봉의 기준선 돌파·이탈을 확인합니다. 형태 판정은 추정이며 오신호가 발생할 수 있습니다. 패턴별 알림은 설정에서 켤 수 있습니다.</p>
      <p>볼린저 밴드, 스토캐스틱, OBV, ADX·DI 신호도 확인합니다. ATR은 변동성 참고값입니다.</p>
      <p>RSI·MACD·OBV 다이버전스는 확인된 두 고저점을 비교합니다. 두 번째 지점은 이후 2거래일이 지나야 확인되며, 추세 반전 확정 신호는 아닙니다.</p>
      <p>다이버전스 거래량 점수는 확인일 거래량 최대 20점과 두 번째 지점의 상대 거래량이 20% 이상 감소한 경우 10점으로 계산합니다. 비교 자료가 없으면 기존 거래량 기준을 사용합니다.</p>
    </details>
    <details class="holding-score-guide"><summary>신호 백테스트</summary>
      <p>보유종목의 과거 신호 이후 5·20·60거래일 등락을 비교합니다.</p>
      <div class="settings-management-actions">
        <select id="signalBacktestSymbol" aria-label="백테스트 종목"><option value="">종목 선택</option></select>
        <button id="signalBacktestRun" class="button secondary compact" type="button" disabled>백테스트 조회</button>
      </div>
      <div id="signalBacktestResult" role="status" aria-live="polite"></div>
    </details>
    <p id="technicalStatus" role="status"></p><details class="holding-signals"><summary>신호 충돌 · 상대강도 · 변동성 · 이력</summary><div id="holdingSignalDiagnostics"></div></details><div id="technicalRows"></div>`;
  invest.prepend(nav, signals);
  window.dispatchEvent(new Event('wealth:signal-backtest-ready'));
  function selectTab(tab) {
    tab = window.WealthInvestTabState.select(tab);
    ['summaryPanel','assetHeatmapPanel','holdingsPanel'].forEach(id => document.getElementById(id).classList.toggle('wealth-invest-hidden', !((tab === 'overview' && id === 'summaryPanel') || (tab === 'heatmap' && id === 'assetHeatmapPanel') || (tab === 'holdings' && id === 'holdingsPanel'))));
    document.getElementById('recordsPanel').classList.toggle('wealth-invest-hidden',tab !== 'records');
    signals.classList.toggle('wealth-invest-hidden', tab !== 'signals');
    buckets.panel.classList.toggle('wealth-invest-hidden',tab !== 'buckets');
    rebalancing.onTab(tab === 'holdings');
    exitSimulation.onTab(tab === 'holdings');
    if (tab === 'records' || tab === 'tax_accounts') {
      const view = document.querySelector(`#recordViewTabs [data-view="${tab === 'tax_accounts' ? 'tax_accounts' : 'combo'}"]`);
      if (view && !view.classList.contains('active')) view.click();
      document.getElementById('recordsPanel').classList.remove('wealth-invest-hidden');
    }
    nav.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed',String(b.dataset.invest === tab)));
    window.dispatchEvent(new CustomEvent('wealth:view',{detail:'invest'}));
  }
  nav.addEventListener('click', e => { const tab = e.target.closest('button[data-invest]'); if (tab) selectTab(tab.dataset.invest); });
  selectTab(window.WealthInvestTabState.current());
  buckets.mountTargetDialog();

  async function request(path, payload, owner) {
    if (!session.isCurrent(owner)) return;
    const response = await fetch('/api/planning' + path, payload
      ? {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}
      : {signal: owner.signal});
    if (!session.isCurrent(owner)) return;
    const result = await response.json();
    if (!response.ok) throw new Error(result.detail || '저장하지 못했습니다.');
    return result;
  }

  let loadGeneration = 0;
  let previewOwner = '모두';
  function restoreHistory(owner) {
    previewOwner = owner;
    data.historyOwner = owner;
    const cached = window.WealthHomePreview?.read('history', owner);
    data.preview = Array.isArray(cached) && cached.every(row => row && row.owner === owner
      && /^\d{4}-\d{2}-\d{2}$/.test(row.date) && Number.isFinite(row.net_worth))
      ? {owner, history: cached} : null;
    history.render();
  }
  function cacheHistory(owner) {
    if (!data.state || !owner) return;
    const rows = data.state.history.filter(row => row.owner === owner).map(row => ({
      owner, date: row.date, net_worth: row.net_worth,
    }));
    window.WealthHomePreview?.write('history', owner, rows);
  }

  function publish(result, owner) {
    if (!session.isCurrent(owner)) return false;
    loadGeneration++;
    data.state = result;
    window.WealthHomePreview?.write('bucket-list', '모두', {at:Date.now(), data:window.WealthDashboardDisplayPreview.projectRows(
      (result.buckets || []).map(bucket => ({name:bucket.name, amount:bucket.target, currency:'%'})))});
    window.WealthDashboardDisplayPreview?.clear('bucketPanel');
    data.preview = null;
    cacheHistory(data.summary?.owner || previewOwner);
    return true;
  }

  async function load(discardDraft = false) {
    const owner = session.capture();
    if (!owner) return;
    const generation = ++loadGeneration;
    const preview = window.WealthHomePreview?.read('bucket-list', '모두');
    if (!buckets.hasDraft()) window.WealthDashboardDisplayPreview?.showRows('bucketPanel', preview);
    try {
      const next = await request('', undefined, owner);
      if (generation !== loadGeneration) return;
      if (!publish(next, owner)) return;
      history.render();
      buckets.renderAfterLoad(discardDraft);
    } catch (error) {
      if (!session.isCurrent(owner) || generation !== loadGeneration) return;
      if (!buckets.hasDraft()) window.WealthDashboardDisplayPreview?.showRows('bucketPanel', preview, 'error');
      history.showError(data.preview ? "이전 기록 · 최신 정보 조회 실패" : error.message);
      buckets.showError(error.message);
    }
  }

  window.addEventListener('beforeunload', e => {
    if (buckets.hasDraft() || history.hasDraft() || rebalancing.hasDraft()) { e.preventDefault(); e.returnValue = ''; }
  });
  window.addEventListener('wealth:auth-session', ({detail}) => {
    if (detail.authenticated) {
      // Password changes can activate a new session without a role event.
      const owner = session.capture();
      queueMicrotask(() => {
        if (!session.isCurrent(owner) || owner.username === 'admin' || owner === roleOwner) return;
        void load();
        void loadDashboard().catch(() => {});
      });
      return;
    }
    loadGeneration++;
    data.preview = null;
    data.historyOwner = null;
    previewOwner = "모두";
    data.state = data.summary = data.portfolioView = null;
    data.syncBlocked = false;
    syncStatus.textContent = '';
    history.reset();
    buckets.reset();
    costs.reset();
    rebalancing.reset();
    exitSimulation.reset();
  });
  let roleOwner = null;
  window.addEventListener('wealth:role', ({detail}) => {
    roleOwner = session.capture();
    if(!detail.isAdminUser) {
      restoreHistory(previewOwner);
      void load();
    }
    buckets.closeTarget();
  });
  window.addEventListener('wealth:planning-refresh', () => load());
  window.addEventListener('wealth:financial-data', () => {
    if ((home.getClientRects().length || invest.getClientRects().length)
        && !buckets.hasDraft() && !history.hasDraft()) void load();
  });
  window.addEventListener('wealth:owner-selected', ({detail}) => {
    if (!session.capture() || previewOwner === detail) return;
    data.summary = null;
    restoreHistory(detail);
  });
  window.addEventListener('wealth:summary', ({detail}) => {
    const owner = session.capture();
    if (!owner || !detail) return;
    // Color changes may replay the last summary object from another session.
    if (summaryOwners.has(detail) && summaryOwners.get(detail) !== owner) return;
    summaryOwners.set(detail, owner);
    data.summary = detail;
    if (previewOwner !== detail.owner) restoreHistory(detail.owner);
    if (data.state) cacheHistory(detail.owner);
    history.render();
  });
  window.addEventListener('wealth:portfolio', ({detail}) => {
    if (!session.capture()) return;
    const previousOwner = data.portfolioView?.owner;
    data.portfolioView = detail;
    buckets.onPortfolio(previousOwner);
    void costs.load().catch(()=>{});
    rebalancing.onPortfolio();
    exitSimulation.onPortfolio();
  });
  window.addEventListener('wealth:sync', ({detail}) => {
    if (!session.capture()) return;
    data.syncBlocked = detail.state !== 'success';
    const labels = {running:'증권사 잔고·보유종목 동기화 중…',partial:'일부 증권사 동기화 실패 — 결과를 확인한 뒤 다시 동기화하세요.',error:'계좌 동기화 실패 — 다시 시도하세요.',empty:'동기화된 증권사가 없습니다. 설정의 OpenAPI를 확인하세요.',success:`전체 설정 증권사 동기화 성공 · ${new Date().toLocaleString('ko-KR')}`};
    syncStatus.textContent = detail.message || labels[detail.state] || '';
    history.render();
  });
  window.addEventListener('wealth:view',({detail})=>{if(detail==='home')requestAnimationFrame(history.render);});
  window.addEventListener('resize',()=>{if(!home.hidden)requestAnimationFrame(history.render);});
})();
