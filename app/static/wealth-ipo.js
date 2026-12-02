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
  let marketIpos = [];
  let canonicalMarketIpos = [];
  let marketSnapshotRevision = 0;

  function setMarketIpos(items, { projection = false } = {}) {
    marketIpos = Array.isArray(items) ? items : [];
    if (!projection) {
      canonicalMarketIpos = marketIpos;
      marketSnapshotRevision += 1;
      window.dispatchEvent(new CustomEvent('wealth:ipo-market-changed'));
    }
  }
  let refreshInFlight = false;
  let historicalImportInFlight = false;
  let historicalImportTicket = null;
  let historicalImportCanCommit = false;

  const formatMoney = window.WealthFormat.formatMoney;

  function escapeHtml(str) {
    return window.WealthFormat.escapeOptionalHtml(str);
  }


  function setHistoricalPreviewMessage(message) { return window.WealthIpoHistoricalPreviewView.renderMessage(message); }
  function renderHistoricalImportPreview(payload) { return window.WealthIpoHistoricalPreviewView.render(payload); }
  function setHistoricalImportBusy(busy, phase = '') {
    historicalImportInFlight = busy;
    const openButton = document.getElementById('ipoHistoricalImportBtn');
    const previewButton = document.getElementById('ipoHistoricalPreviewBtn');
    const commitButton = document.getElementById('ipoHistoricalCommitBtn');
    const fileInput = document.getElementById('ipoHistoricalImportFile');

    if (openButton) openButton.disabled = busy || refreshInFlight;
    if (fileInput) fileInput.disabled = busy;

    if (previewButton) {
      previewButton.disabled = busy;
      if (busy) {
        previewButton.setAttribute('aria-busy', 'true');
        previewButton.textContent = phase === 'preview' ? '조회 중…' : '미리보기';
      } else {
        previewButton.removeAttribute('aria-busy');
        previewButton.textContent = '미리보기';
      }
    }

    if (commitButton) {
      commitButton.disabled = busy || !historicalImportCanCommit;
      if (busy && phase === 'commit') {
        commitButton.setAttribute('aria-busy', 'true');
        commitButton.textContent = '반영 중…';
      } else {
        commitButton.removeAttribute('aria-busy');
        commitButton.textContent = '확인 후 반영';
      }
    }
  }

  let marketLoaded = false;
  let ipoLoadPending = null;

  function loadIpoSchedule() {
    if (ipoLoadPending) return ipoLoadPending;
    const wrapper = document.getElementById('ipoListWrapper');
    if (!wrapper) return Promise.resolve();
    const revision = marketSnapshotRevision;

    ipoLoadPending = (async () => {
      try {
        // 1. Fetch user applications and current revision
        const appRes = await fetch('/api/ipo/applications');
        if (appRes.ok) {
          const appData = await appRes.json();
          currentRevision = appData.revision || 0;
          userApplications = appData.applications || {};
          if (Array.isArray(appData.family_members) && appData.family_members.length > 0) {
            familyMembers = appData.family_members;
          }
        }

        // 2. Fetch canonical market IPO records
        const marketData = await window.fetchJson('/api/ipo/market', marketLoaded ? { cache: 'no-store' } : {});
        marketLoaded = true;
        // A GET started before a successful refresh cannot replace its snapshot.
        if (revision !== marketSnapshotRevision) return;
        setMarketIpos(marketData.ipos);
        renderIpoList();
      } catch (err) {
        if (revision !== marketSnapshotRevision) return;
        console.error('Failed to load IPO data:', err);
        wrapper.innerHTML = '<p class="empty-text" style="padding:24px;text-align:center;">공모주 데이터를 불러오는 중 오류가 발생했습니다.</p>';
      }
    })().finally(() => { ipoLoadPending = null; });
    return ipoLoadPending;
  }

  async function refreshIpoSchedule() {
    if (refreshInFlight || historicalImportInFlight) return;
    const button = document.getElementById('ipoRefreshBtn');
    const historicalButton = document.getElementById('ipoHistoricalImportBtn');
    const wrapper = document.getElementById('ipoListWrapper');
    refreshInFlight = true;
    if (button) {
      button.disabled = true;
      button.setAttribute('aria-busy', 'true');
      button.textContent = '갱신 중…';
    }
    if (historicalButton) historicalButton.disabled = true;
    try {
      const data = await window.fetchJson('/api/ipo/market/refresh', { method: 'POST' });
      if (Array.isArray(data.market?.ipos)) {
        setMarketIpos(data.market.ipos);
        renderIpoList();
        const calendar = window.WealthCalendar;
        if (calendar?.isCalendarPanelActive?.()) await calendar.loadCalendar();
      }
      if (data.refresh?.status === 'partial' && wrapper) {
        const message = document.createElement('p');
        message.className = 'empty-text ipo-refresh-error';
        message.textContent = 'Npay 일정을 일부만 확인했습니다. 확인하지 못한 일정은 기존 정보를 유지합니다.';
        wrapper.prepend(message);
      }
    } catch (err) {
      console.error('Failed to refresh IPO market data:', err);
      if (wrapper) {
        const message = document.createElement('p');
        message.className = 'empty-text ipo-refresh-error';
        message.dataset.ui = 'alert';
        message.setAttribute('role', 'alert');
        message.textContent = '공모주 일정 동기화에 실패했습니다. 기존 데이터를 유지합니다.';
        wrapper.prepend(message);
      }
    } finally {
      refreshInFlight = false;
      if (button) {
        button.disabled = false;
        button.removeAttribute('aria-busy');
        button.textContent = '새로고침';
      }
      if (historicalButton) historicalButton.disabled = false;
    }
  }

  function openHistoricalImportDialog() {
    if (refreshInFlight || historicalImportInFlight) return;
    const dialog = document.getElementById('ipoHistoricalImportDialog');
    const preview = document.getElementById('ipoHistoricalImportPreview');
    const commit = document.getElementById('ipoHistoricalCommitBtn');
    const input = document.getElementById('ipoHistoricalImportFile');
    historicalImportTicket = null;
    historicalImportCanCommit = false;
    if (preview) preview.replaceChildren();
    if (input) input.value = '';
    if (commit) commit.disabled = true;
    dialog?.showModal();
  }

  async function previewHistoricalImport() {
    if (historicalImportInFlight || refreshInFlight) return;
    const input = document.getElementById('ipoHistoricalImportFile');
    const commit = document.getElementById('ipoHistoricalCommitBtn');
    const file = input?.files?.[0];
    if (!file) {
      setHistoricalPreviewMessage('파일을 선택해 주세요.');
      return;
    }

    historicalImportTicket = null;
    historicalImportCanCommit = false;
    if (commit) commit.disabled = true;

    const data = new FormData();
    data.append('file', file);
    setHistoricalImportBusy(true, 'preview');

    try {
      const response = await fetch('/api/ipo/historical-import/preview', {
        method: 'POST',
        body: data,
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload?.detail?.message || '미리보기에 실패했습니다.');
      }

      historicalImportTicket = payload.preview_ticket || null;
      const s = payload.summary || {};
      historicalImportCanCommit = Boolean(
        historicalImportTicket && ((s.new || 0) + (s.enrichable || 0) > 0)
      );
      renderHistoricalImportPreview(payload);
    } catch (err) {
      historicalImportTicket = null;
      historicalImportCanCommit = false;
      setHistoricalPreviewMessage(err?.message || '미리보기에 실패했습니다.');
    } finally {
      setHistoricalImportBusy(false);
    }
  }

  async function commitHistoricalImport() {
    if (!historicalImportTicket || !historicalImportCanCommit || historicalImportInFlight || refreshInFlight) return;
    const confirmed = window.confirm(
      '미리보기에서 확인된 신규 및 안전하게 보완 가능한 과거 공모주만 반영합니다. 기존 값은 덮어쓰지 않습니다. 반영할까요?'
    );
    if (!confirmed) return;

    setHistoricalImportBusy(true, 'commit');
    try {
      const response = await fetch('/api/ipo/historical-import/commit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ preview_ticket: historicalImportTicket }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload?.detail?.message || '반영에 실패했습니다.');
      }

      if (Array.isArray(payload.market?.ipos)) setMarketIpos(payload.market.ipos);
      historicalImportTicket = null;
      historicalImportCanCommit = false;
      schedule.setFilterGroup('LISTED');
      schedule.setMonthExplicitlySelected(false);
      schedule.setHistoryInitialized(false);
      document.getElementById('ipoHistoricalImportDialog')?.close();
      renderIpoList();
    } catch (err) {
      historicalImportTicket = null;
      historicalImportCanCommit = false;
      setHistoricalPreviewMessage(
        `${err?.message || '반영에 실패했습니다.'} 다시 미리보기를 실행해 주세요.`
      );
    } finally {
      setHistoricalImportBusy(false);
    }
  }


  async function setIpoScheduleExcluded(ipoId, excluded) {
    const latest = await fetch("/api/ipo/applications");
    if (!latest.ok) throw new Error("표시 설정을 읽지 못했습니다.");
    const state = await latest.json();
    const response = await fetch(`/api/ipo/visibility/${encodeURIComponent(ipoId)}`, {
      method: "PUT", headers: {"Content-Type": "application/json"},
      body: JSON.stringify({excluded, revision: state.revision})
    });
    if (!response.ok) throw new Error(response.status === 409 ? "다른 변경이 있습니다. 다시 시도해 주세요." : "일정 표시 설정 저장 실패");
    marketSnapshotRevision += 1;
    if (ipoLoadPending) await ipoLoadPending;
    await loadIpoSchedule();
    if (window.WealthCalendar) await window.WealthCalendar.loadCalendar();
  }
  window.setIpoScheduleExcluded = setIpoScheduleExcluded;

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

  // Both entry points share the original application/account/allocation controls.
  let ipoDetailDialog=null,detailEpoch=0,detailTrigger=null;
  function ensureIpoDetailDialog(){
    if(ipoDetailDialog)return;
    ipoDetailDialog=window.WealthDialogShell.ensure({
      id:'ipoSharedDetailDialog', labelledBy:'ipoSharedDetailTitle',
      onClose:()=>{detailEpoch++;detailTrigger?.focus();},
    });
  }
  window.addEventListener('wealth:role',()=>{detailEpoch++;ipoDetailDialog?.close();});
  async function openIpoDetail(id,trigger=null){
    if(typeof id!=='string'||!id.trim())return;
    ensureIpoDetailDialog();
    if(trigger)detailTrigger=trigger;
    const epoch=++detailEpoch,identity=currentUserProfile?.id||currentUserProfile?.username;
    ipoDetailDialog.dataset.ipo=id;
    ipoDetailDialog.innerHTML='<div class="ipo-shared-detail"><div class="dialog-head"><h2 id="ipoSharedDetailTitle">공모주 자세히</h2><button type="button" class="button secondary" data-reload-ipo>다시 불러오기</button><button type="button" class="button secondary" data-close-ipo>닫기</button></div><div role="status">불러오는 중…</div><div data-ipo-detail-content></div></div>';
    ipoDetailDialog.querySelector('[data-close-ipo]').onclick=()=>ipoDetailDialog.close();
    ipoDetailDialog.querySelector('[data-reload-ipo]').onclick=()=>{if(window.confirm('입력값을 버리고 최신 상태를 다시 불러올까요?'))void openIpoDetail(id);};
    if(!ipoDetailDialog.open)ipoDetailDialog.showModal();
    const status=ipoDetailDialog.querySelector('[role=status]');
    try{
      const [marketResponse,appResponse]=await Promise.all([fetch('/api/ipo/market'),fetch('/api/ipo/applications')]);
      if(!marketResponse.ok||!appResponse.ok)throw Error('공모주 원본을 조회하지 못했습니다.');
      const [market,apps]=await Promise.all([marketResponse.json(),appResponse.json()]);
      if(!ipoDetailDialog.open||epoch!==detailEpoch||identity!==(currentUserProfile?.id||currentUserProfile?.username))return;
      const matches=(market.ipos||[]).filter(ipo=>ipo.ipo_id===id);
      if(matches.length!==1)throw Error('공모주 원본 식별이 모호합니다. 저장할 수 없습니다.');
      const ipo=matches[0];currentRevision=apps.revision;userApplications=apps.applications||{};
      if(Array.isArray(apps.family_members))familyMembers=apps.family_members;
      const app=userApplications[id]||{},controls=renderApplicationControls(id,app);
      const content=ipoDetailDialog.querySelector('[data-ipo-detail-content]');
      content.innerHTML=`<article class="ipo-card ipo-shared-card" data-ipo-id="${escapeHtml(id)}" data-application-revision="${apps.revision}"><header class="ipo-detail-company"><h3>${escapeHtml(ipo.company_name)}</h3><dl class="ipo-detail-dates"><div><dt>청약 기간</dt><dd>${escapeHtml(ipo.subscription_start||'미정')} ~ ${escapeHtml(ipo.subscription_end||'미정')}</dd></div><div><dt>공모가</dt><dd>${formatMoney(ipo.final_offer_price)}원</dd></div><div><dt>${ipo.actual_listing_date?'실제 상장일':'상장 예정일'}</dt><dd>${escapeHtml(ipo.actual_listing_date||ipo.expected_listing_date||'미정')}</dd></div></dl></header><div class="ipo-family-members-row">${controls.memberCheckboxesHtml}</div><div class="ipo-applicant-accounts">${controls.applicantAccountsHtml}</div><button type="button" class="button secondary" data-ipo-pnl>실현손익 입력</button></article>`;
      content.querySelector('[data-ipo-pnl]').onclick=()=>{ipoDetailDialog.close();location.hash='#pnl';if(typeof openPnlRecordDialog==='function')openPnlRecordDialog();};
      attachCheckboxListeners(content);
      await Promise.all([...content.querySelectorAll('.ipo-applicant-account')].map(hydrateApplicantAccountControl));
      status.textContent='';
    }catch(error){if(epoch===detailEpoch)status.textContent=error.message;}
  }
  async function refreshApplicantViews(id){
    const panel=document.getElementById('ipoPanel');
    if(panel&&!panel.classList.contains('wealth-income-hidden'))await loadIpoSchedule();
    if(ipoDetailDialog?.open&&ipoDetailDialog.dataset.ipo===id)await openIpoDetail(id);
    window.dispatchEvent(new CustomEvent('wealth-ipo-app-updated',{detail:{ipo_id:id,revision:currentRevision}}));
  }
  window.WealthIpoDetail={open:openIpoDetail};



  async function hydrateApplicantAccountControls() {
    const wrapper = document.getElementById('ipoListWrapper');
    if (!wrapper) return;
    const controls = Array.from(wrapper.querySelectorAll('.ipo-applicant-account'));
    await Promise.all(controls.map(control => hydrateApplicantAccountControl(control)));
  }

  async function hydrateApplicantAccountControl(control) {
    if(control.dataset.hydrated)return;control.dataset.hydrated='true';
    const identity=currentUserProfile?.id||currentUserProfile?.username;
    const sameIdentity=()=>identity===(currentUserProfile?.id||currentUserProfile?.username);
    let controlRevision=currentRevision,pending=false;
    const acceptRevision=revision=>{controlRevision=revision;if(!sameIdentity())return false;currentRevision=revision;return true;};
    const runMutation=async action=>{if(pending||!control.isConnected||!sameIdentity())return;pending=true;control.inert=true;try{await action();}finally{pending=false;control.inert=false;}};
    const ipoId = control.dataset.ipo;
    const owner = control.dataset.owner;
    const brokerSelect = control.querySelector('.ipo-applicant-broker');
    const accountSelect = control.querySelector('.ipo-applicant-account-select');
    const saveButton = control.querySelector('.ipo-applicant-account-save');
    const status = control.querySelector('.ipo-applicant-account-status');
    const allocationInput = control.querySelector('.ipo-allocation-quantity');
    const allocationSave = control.querySelector('.ipo-allocation-save');
    const allocationSummary = control.querySelector('.ipo-allocation-summary');
    const saleSelect = control.querySelector('.ipo-sale-candidate');
    const saleQuantity = control.querySelector('.ipo-sale-match-quantity');
    const saleLinkSave = control.querySelector('.ipo-sale-link-save');
    const saleLinks = control.querySelector('.ipo-sale-links');
    let currentMapping = userApplications[ipoId]?.applicants?.[owner] || null;
    try {
      const brokers = await window.WealthIpoApplicantApi.loadBrokers(ipoId);
      window.WealthIpoApplicantView.renderOptions(brokerSelect, brokers.map(item => ({ id: item.broker_id, label: item.display_name })), brokers.length ? '' : '증권사 정보 없음', escapeHtml);
      brokerSelect.disabled = brokers.length === 0;
      if (currentMapping && brokers.some(item => item.broker_id === currentMapping.broker_id)) {
        brokerSelect.value = currentMapping.broker_id;
      }
      let candidateGeneration=0;
      const reloadCandidates = async () => {
        const generation=++candidateGeneration;
        const broker = brokerSelect.value;
        if (!broker) return;
        accountSelect.disabled = true;
        saveButton.disabled = true;
        const remap = Boolean(currentMapping && currentMapping.broker_id !== broker);
        const result = await window.WealthIpoApplicantApi.loadAccountCandidates(ipoId, owner, broker, remap);
        if(!sameIdentity()||!control.isConnected||generation!==candidateGeneration||broker!==brokerSelect.value)return;
        window.WealthIpoApplicantView.renderOptions(accountSelect, window.WealthIpoApplicantModel.accountOptions(result.candidates), '계좌를 선택하세요', escapeHtml);
        const preferredId = currentMapping?.broker_id === result.broker_id ? currentMapping.account_id : result.auto_selected_account_id;
        if (preferredId) accountSelect.value = preferredId;
        accountSelect.disabled = (result.candidates || []).length === 0 || result.resolution_status === 'MAPPING_CONFLICT';
        saveButton.disabled = !accountSelect.value || result.resolution_status === 'MAPPING_CONFLICT';
        saveButton.textContent = currentMapping ? '계좌 변경' : '계좌 연결';
        window.WealthIpoApplicantView.renderAccountStatus(status, result.resolution_status);
      };
      brokerSelect.addEventListener('change', () => reloadCandidates().catch(() => { status.textContent = '계좌 후보를 불러오지 못했습니다'; }));
      accountSelect.addEventListener('change', () => { saveButton.disabled = !accountSelect.value; });
      saveButton.addEventListener('click', () => runMutation(async () => {
        saveButton.disabled = true;
        try {
          const isRemap = Boolean(currentMapping);
          if (isRemap && !window.confirm('현재 연결된 청약 계좌를 변경하시겠습니까?')) return;
          const endpoint = isRemap
            ? `/api/ipo/applications/${encodeURIComponent(ipoId)}/applicants/${encodeURIComponent(owner)}/account/remap`
            : `/api/ipo/applications/${encodeURIComponent(ipoId)}/applicants/${encodeURIComponent(owner)}/account`;
          const payload = { broker: brokerSelect.value, account_id: accountSelect.value, revision: controlRevision };
          if (isRemap) payload.expected_current_account_id = currentMapping.account_id;
          const response = await fetch(endpoint, {
            method: 'PUT', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          if (!response.ok) throw new Error('account mapping rejected');
          const result = await response.json();
          if(!acceptRevision(result.revision))return;
          userApplications[ipoId] = userApplications[ipoId] || {};
          userApplications[ipoId].applicants = userApplications[ipoId].applicants || {};
          currentMapping = { broker_id: result.broker_id, account_id: result.account_id };
          userApplications[ipoId].applicants[owner] = currentMapping;
          saveButton.textContent = '계좌 변경';
          status.textContent = isRemap ? '계좌 변경됨' : '계좌 연결됨';
          await refreshApplicantViews(ipoId);
        } catch (err) {
          status.textContent = '계좌 연결에 실패했습니다';
        } finally {
          saveButton.disabled = !accountSelect.value;
        }
      }));
      const loadAllocation = async () => {
        if (!currentMapping) return;
        const result = await window.WealthIpoApplicantApi.loadAllocation(ipoId, owner);
        if (!result) return;
        const allocation = result.allocation;
        allocationInput.disabled = false;
        allocationSave.disabled = false;
        if (allocation) {
          allocationInput.value = allocation.quantity;
          window.WealthIpoApplicantView.renderAllocationSummary(allocationSummary, window.WealthIpoApplicantModel.allocationSummary(allocation, result.has_dangling_links));
          window.WealthIpoApplicantView.renderSaleLinks(saleLinks, window.WealthIpoApplicantModel.saleLinks(result.links), escapeHtml);
          saleLinks.querySelectorAll('.ipo-pnl-detail').forEach(button=>button.addEventListener('click',async()=>{
            const identity=currentUserProfile?.id||currentUserProfile?.username;
            button.disabled=true;
            try{
              const result=await api(`/api/realized-pnl?owner=${encodeURIComponent(owner)}&year=all&trade_type=all`);
              if(identity!==(currentUserProfile?.id||currentUserProfile?.username)||!control.isConnected)return;
              const record=(result.records||[]).find(record=>String(record.id)===button.dataset.pnlRecordId&&record.owner===owner);
              if(!record)throw Error('연결된 실현손익 기록을 확인하지 못했습니다.');
              ipoDetailDialog?.close();await openPnlRecordDialog(record);
            }catch(error){allocationSummary.textContent=error.message;}
            finally{button.disabled=false;}
          }));
          saleLinks.querySelectorAll('.ipo-sale-unlink').forEach(button => button.addEventListener('click', () => runMutation(async () => {
            if (!window.confirm('이 매도 기록과 공모주 배정의 연결을 해제하시겠습니까?\n실현손익 기록 자체는 삭제되지 않습니다.')) return;
            try {
              const response = await fetch(`/api/ipo/applications/${encodeURIComponent(ipoId)}/applicants/${encodeURIComponent(owner)}/allocation/links/${encodeURIComponent(button.dataset.pnlRecordId)}`, {
                method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ revision: controlRevision }),
              });
              if (!response.ok) throw new Error('sale unlink rejected');
              const result = await response.json(); if(!acceptRevision(result.revision))return; await refreshApplicantViews(ipoId);
            } catch (err) { allocationSummary.textContent = '매도 연결 해제에 실패했습니다'; }
          })));
        } else allocationSummary.textContent = '공모가 기준 배정수량을 입력하세요';
        const sales = await window.WealthIpoApplicantApi.loadSaleCandidates(ipoId, owner);
        saleSelect.innerHTML = '<option value="">매도 후보 선택</option>' + sales.map(item => `<option value="${escapeHtml(item.pnl_record_id)}" data-available="${escapeHtml(item.available_quantity)}">${escapeHtml(item.date)} · ${escapeHtml(item.available_quantity)}주</option>`).join('');
        saleSelect.disabled = !allocation || sales.length === 0;
        saleQuantity.disabled = saleSelect.disabled;
        saleLinkSave.disabled = saleSelect.disabled;
      };
      allocationSave.addEventListener('click', () => runMutation(async () => {
        try {
          const response = await fetch(`/api/ipo/applications/${encodeURIComponent(ipoId)}/applicants/${encodeURIComponent(owner)}/allocation`, {
            method: 'PUT', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ quantity: allocationInput.value, revision: controlRevision }),
          });
          if (!response.ok) throw new Error('allocation rejected');
          const result = await response.json(); if(!acceptRevision(result.revision))return; await refreshApplicantViews(ipoId);
        } catch (err) { allocationSummary.textContent = '배정수량 저장에 실패했습니다'; }
      }));
      saleSelect.addEventListener('change', () => {
        const option = saleSelect.options[saleSelect.selectedIndex];
        saleQuantity.value = option?.dataset.available || '';
        saleQuantity.max = option?.dataset.available || '';
      });
      saleLinkSave.addEventListener('click', () => runMutation(async () => {
        try {
          const response = await fetch(`/api/ipo/applications/${encodeURIComponent(ipoId)}/applicants/${encodeURIComponent(owner)}/allocation/links`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ pnl_record_id: saleSelect.value, matched_quantity: saleQuantity.value, revision: controlRevision }),
          });
          if (!response.ok) throw new Error('sale link rejected');
          const result = await response.json(); if(!acceptRevision(result.revision))return; await refreshApplicantViews(ipoId);
        } catch (err) { allocationSummary.textContent = '매도 연결에 실패했습니다'; }
      }));
      await reloadCandidates();
      await loadAllocation();
    } catch (err) {
      if (brokerSelect) brokerSelect.innerHTML = '<option value="">증권사 정보 없음</option>';
      if (status) status.textContent = '계좌 후보를 불러오지 못했습니다';
    }
  }

  function attachCheckboxListeners(wrapper = document.getElementById('ipoListWrapper')) {
    if (!wrapper) return;

    // Member checkbox change
    wrapper.querySelectorAll('.ipo-member-chk').forEach(chk => {
      chk.addEventListener('change', async event => {
        const ipoId = chk.dataset.ipo;
        const card = chk.closest('.ipo-card');
        const checkedMembers = [];
        card.querySelectorAll('.ipo-member-chk').forEach(c => {
          if (c.dataset.ipo === ipoId && c.checked) checkedMembers.push(c.dataset.member);
        });

        await saveApplicationState(ipoId, checkedMembers, card);
      });
    });

    // '모두' checkbox change
    wrapper.querySelectorAll('.ipo-all-chk').forEach(allChk => {
      allChk.addEventListener('change', async event => {
        const ipoId = allChk.dataset.ipo;
        const card = allChk.closest('.ipo-card');
        const targetChecked = allChk.checked;

        const nextMembers = [];
        card.querySelectorAll('.ipo-member-chk').forEach(c => {
          if (c.dataset.ipo !== ipoId) return;
          c.checked = targetChecked;
          if (targetChecked) nextMembers.push(c.dataset.member);
        });
        allChk.indeterminate = false;

        await saveApplicationState(ipoId, nextMembers, card);
      });
    });
  }

  const applicationSaves=new WeakSet();
  async function saveApplicationState(ipoId, appliedOwners, cardElement) {
    const identity=currentUserProfile?.id||currentUserProfile?.username;
    if(applicationSaves.has(cardElement))return;
    applicationSaves.add(cardElement);cardElement.inert=true;
    try {
      const res = await fetch(`/api/ipo/applications/${encodeURIComponent(ipoId)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          applied_owners: appliedOwners,
          revision: Number(cardElement.dataset.applicationRevision),
        }),
      });

      if(identity!==(currentUserProfile?.id||currentUserProfile?.username))return;
      if (res.status === 409) {
        alert('다른 화면이나 기기에서 청약 신청 정보가 변경되었습니다. 최신 정보를 불러옵니다.');
        await loadIpoSchedule();
        return;
      }

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.detail || `Server returned HTTP ${res.status}`);
      }

      const data = await res.json();
      currentRevision = data.revision;cardElement.dataset.applicationRevision=String(data.revision);
      userApplications[ipoId] = {
        ipo_id: ipoId,
        target_owners: data.target_owners,
        applied_owners: data.applied_owners,
        target_frozen_at: data.target_frozen_at,
        updated_at: data.updated_at,
        state: data.state,
        all_applied: data.all_applied,
        applicants: userApplications[ipoId]?.applicants || {},
      };

      // Update the '모두' checkbox state in UI
      const allChk = [...cardElement.querySelectorAll('.ipo-all-chk')].find(c => c.dataset.ipo === ipoId);
      if (allChk) {
        allChk.checked = data.all_applied;
        allChk.indeterminate = data.state === 'some';
      }

      // Notify other modules (e.g. Calendar detail)
      window.dispatchEvent(new CustomEvent('wealth-ipo-app-updated', {
        detail: { ipo_id: ipoId, revision: data.revision, applications: userApplications },
      }));
    } catch (err) {
      console.error('Failed to update IPO application:', err);
      alert(`신청 상태 저장 실패: ${err.message}`);
      await loadIpoSchedule();
    } finally { applicationSaves.delete(cardElement);cardElement.inert=false; }
  }

  // Synchronize when applications are modified in other views (e.g. Calendar)
  window.addEventListener('wealth-ipo-app-updated', async (e) => {
    if(ipoDetailDialog?.open&&e.detail?.applications)await openIpoDetail(ipoDetailDialog.dataset.ipo);
    const ipoPanel = document.getElementById('ipoPanel');
    if (ipoPanel && !ipoPanel.classList.contains('wealth-income-hidden')) {
      await loadIpoSchedule();
    }
  });

  document.getElementById('ipoRefreshBtn')?.addEventListener('click', refreshIpoSchedule);
  const schedule = window.WealthIpoScheduleController.create({
    source: {
      get canonicalMarketIpos() { return canonicalMarketIpos; },
      get userApplications() { return userApplications; },
      get familyMembers() { return familyMembers; },
      get currentRevision() { return currentRevision; },
    },
    escapeHtml, formatMoney, hasConfirmedListing, currentKstYearMonth, shiftIpoMonth,
    renderApplicationControls, setIpoScheduleExcluded, attachCheckboxListeners, hydrateApplicantAccountControls,
  });
  const { renderIpoList } = schedule;

  document.getElementById('ipoHistoricalImportBtn')?.addEventListener('click', openHistoricalImportDialog);
  document.getElementById('ipoHistoricalPreviewBtn')?.addEventListener('click', previewHistoricalImport);
  document.getElementById('ipoHistoricalCommitBtn')?.addEventListener('click', commitHistoricalImport);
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
    getMarketIpos: () => marketIpos.slice(),
    getCanonicalMarketIpos: () => canonicalMarketIpos.slice(),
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
