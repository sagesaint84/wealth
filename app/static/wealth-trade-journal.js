(() => {
  'use strict';
  const panel = document.getElementById('tradeJournalPanel');
  if (!panel) return;
  const journalVisible = () => !panel.classList.contains('wealth-income-hidden') &&
    !panel.closest('[data-wealth-page="income"]')?.hidden;
  const $ = id => panel.querySelector('#' + id);
  const view = window.WealthTradeJournalView;
  const feedback = window.WealthOperationFeedback;
  const { createTextMatcher, formatRecordCount } = window.WealthFormat;
  const ui = window.WealthBrokerUI.create({document, html:window.WealthFormat.escapeHtml});
  const fixture = JSON.parse(document.head.querySelector('#tradePreviewData[type="application/json"]')?.textContent || 'null');
  const date = $('tradeDate'), range = $('tradeRange'), start = $('tradeStart'), end = $('tradeEnd');
  const defaults = window.WealthDateHelper.getKstDateRange(1);
  const periods = window.WealthPeriodFilter;
  let chartPeriod = '1D';
  const periodTabs = periods.createPeriodTabs('tradePeriod');
  $('tradePeriodTabs').append(periodTabs);
  if (!date.value) date.value = defaults.toDate;
  ui.applyDefaultDateRange(start,end,defaults);
  $('tradeRangeFields').hidden = !range.checked;
  $('tradeDayFields').hidden = range.checked;
  const bounds = () => chartPeriod === 'ALL' ? ['', ''] : range.checked ? [start.value,end.value] : [date.value,date.value];
  const selectedPeriod = () => {
    const [from_date,to_date] = bounds();
    return {from_date,to_date};
  };
  const periodText = period => period.from_date === period.to_date ? period.from_date : period.from_date + ' ~ ' + period.to_date;
  const family = () => typeof currentOwner === 'string' ? currentOwner : '모두';
  const base = '/api/trade-journal/';
  const errors = {
    JOURNAL_PRE_SYNC_REQUIRED:'토스 계좌 동기화를 확인할 수 없어 자동 기록을 건너뛰었습니다.',
    JOURNAL_WINDOW_CLOSED:'실행 시간이 지나 자동 기록을 중단했습니다. 저장 목록을 확인하세요.',
    SYNC_BUSY:'거래 동기화가 이미 진행 중입니다. 잠시 후 다시 확인하세요.',
    TOO_LARGE:'요청 용량을 초과했습니다. 선택 범위를 나눠 다시 시도하세요.',
    JOURNAL_SETTINGS_BUSY:'자동 기록 설정을 변경 중입니다. 잠시 후 다시 시도하세요.',
    JOURNAL_REVIEW_REQUIRED:'자동 기록을 완료하지 못했습니다. 토스 계좌와 주문 내역을 확인하세요.',
    JOURNAL_UNAVAILABLE:'일지 처리 실패 · 저장 목록을 확인한 뒤 다시 조회하세요.',
    INVALID_REQUEST:'주문일과 조회 기간을 확인하세요.',
    DENIED:'가족 또는 계좌 권한을 확인하세요.', ORIGIN_DENIED:'접속 주소와 서버의 공개 주소를 확인하세요.',
    CONFLICT:'다른 변경이 있습니다. 입력 내용을 보관한 뒤 목록을 다시 조회하세요.',
    INVALID_INPUT:'종목코드, 입력 길이와 가격을 확인하세요. 원화는 정수, 달러는 소수점 4자리까지 입력하세요.',
    PLAN_MISMATCH:'계획의 종목·가족·계좌가 다릅니다.', STORAGE_UNAVAILABLE:'일지 파일을 확인할 수 없습니다. 원본을 점검하세요.',
    WRITE_UNVERIFIED:'저장 결과 미확인 · 재조회 후 확인하세요.', IDENTITY_HOLD:'확인이 필요한 주문은 보류했습니다. 검증된 거래는 저장 목록에서 확인하세요.',
    ORDER_SELECTION_CHANGED:'주문이나 체결 내역이 바뀌어 자동 기록을 중단했습니다.',
    ORDER_DETAIL_CHANGED:'주문 목록과 개별 주문 상세가 일치하지 않습니다. 다시 조회하세요.',
    SOURCE_CHANGED:'저장 대상이 변경되었습니다. 다시 조회하세요.', TICKET_EXPIRED:'편집 시간이 만료됐습니다. 다시 조회하세요.',
    OPENAPI_REQUIRED:'기존 토스증권 OpenAPI 연결을 확인하세요.', ORDER_AUTH_CHANGED:'인증 설정이 변경되었습니다.',
    ACCOUNT_SCOPE_CHANGED:'종합매매 계좌 연결을 확인하세요.', ORDER_ACCESS_DENIED:'토스 주문 조회 권한을 확인하세요.',
    ORDER_RATE_LIMITED:'토스증권 API 호출 한도에 도달했습니다. 잠시 후 다시 시도하세요.',
    REQUEST_LIMITED:'서비스 요청이 제한되었습니다. 잠시 후 다시 시도하세요.', ORDER_READ_FAILED:'주문 API 조회 실패',
    ORDER_PAGE_INCOMPLETE:'주문 페이지 수신 불완전', ORDER_FORMAT_INVALID:'응답 형식 확인 필요'
  };
  const demo = fixture?.journal;
  let plans = [], records = [], accounts = [], owners = [];
  let revision, editorTicket, busy = false, serial = 0, pending, scopeVersion = 0;
  let chartGroup = 'stock', autoState = null;
  let committing = false, refreshNeeded = false;
  let sort = 'order_day', direction = 'desc';
  const pageSize = 50;
  let pageIndex = 0;
  const notice = text => feedback.renderMessage($('tradeNotice'),text);
  const label = key => Object.hasOwn(errors,key) ? errors[key] : '요청을 처리하지 못했습니다.';
  const safeMessage = error => Object.values(errors).includes(error.message) ? error.message :
    '응답을 확인할 수 없습니다. 다시 조회하세요.';
  let visible = [];
  let fxController = null;
  const fxAttempted = new Set();
  const picked = new Set();
  function updatePicks() {
    const blocked = busy || !revision || refreshNeeded;
    const all = $('tradePickAll');
    all.checked = !!visible.length && picked.size === visible.length;
    all.indeterminate = !!picked.size && !all.checked;
    all.disabled = blocked || !visible.length;
    $('tradeDelete').disabled = blocked || !picked.size;
    $('tradeDelete').textContent = '선택 삭제 (' + picked.size + ')';
    $('tradeExcluded').disabled = blocked;
    panel.querySelectorAll('[data-pick-trade]').forEach(box => {
      box.checked = picked.has(box.dataset.pickTrade);
      box.disabled = blocked;
    });
  }
  function buttons() {
    panel.querySelectorAll('[data-date-scope="trades"] button,[data-date-scope="trades"] input').forEach(el => {
      el.disabled=committing;
    });
    updatePicks();
    $('tradePlans').disabled = busy || !revision || refreshNeeded;
    $('tradeReload').disabled = busy;
    panel.querySelectorAll('#tradeDayFields button,#tradeDayFields input,#tradeRangeFields input,#tradeRange,[data-trade-period]').forEach(el => {
      el.disabled = busy || committing;
    });
    $('tradeSync').disabled = busy || committing || chartPeriod === 'ALL';
    panel.querySelectorAll('[data-method],[data-plan-for],[data-open-plan],[data-link],[data-edit],[data-remove-trade]').forEach(el => {
      el.disabled = busy || refreshNeeded || !revision;
    });
    $('tradeAuto').querySelectorAll('button,input').forEach(el => {
      el.disabled = busy || family() !== '모두' || !editorTicket || !autoState || !!fixture;
      if (el.dataset.reviewMarket && fixture) el.disabled = false;
    });
    $('tradeRebindButton').disabled = $('tradeRebindButton').disabled || !!autoState?.schedule.enabled;
    feedback.setButtonPending($('tradeSync'),$('tradeSync').disabled,committing ? '동기화 중…' : '지금 동기화',
      {ariaBusy:committing});
  }
  function invalidate() {
    serial++;
    fxController?.abort();
    fxController = null;
    fxAttempted.clear();
    pending?.abort();
    pending = null;
    busy = committing = false;
  }
  function begin() {
    invalidate();
    const session = window.WealthAuthSession.capture();
    if (!session || fixture) return null;
    const id = serial;
    pending = new AbortController();
    const signal = pending.signal;
    const owner = family();
    const current = () => id === serial && family() === owner && window.WealthAuthSession.isCurrent(session);
    busy = true;
    buttons();
    const request=window.WealthTradeJournalReadTransport.create({signal,current,label,onDenied(status) {
      if ([401,403].includes(status)) { records=[];plans=[];accounts=[];owners=[];revision=null; }
      filters();render();
    }});
    return {request,current,finish() {
      if (current()) { busy = false; buttons(); queueMicrotask(() => void resolveVisibleFx()); }
    }};
  }
  function filters() {
    const choices = (id, list, title) => view.options($(id),list,title,$(id).value);
    window.WealthSelectOptionsView.renderStockScope($('tradeAccount'),$('tradeMarket'),
      accounts.filter(a => family() === '모두' || a.owner === family()));
    choices('tradeSide',[['buy','매수'],['sell','매도']],'거래 전체');
  }
  function compareNumbers(a,b) {
    const [wholeA,partA=''] = String(a ?? '').split('.');
    const [wholeB,partB=''] = String(b ?? '').split('.');
    const length = Math.max(partA.length,partB.length);
    return wholeA.localeCompare(wholeB,'en',{numeric:true}) ||
      partA.padEnd(length,'0').localeCompare(partB.padEnd(length,'0'));
  }
  const { tradeKrwAmount, tradeBreakdown, amountSummary, showAmount } =
    window.WealthTradeJournalSummary.create({ document, panel, $, view });

  async function resolveVisibleFx() {
    if (fixture || fxController || busy || !revision || !journalVisible()) return;
    const session = window.WealthAuthSession.capture();
    if (!session) return;
    const controller = fxController = new AbortController(), version = serial;
    let changedSinceRender = false, lastRender = Date.now();
    try {
      while (version === serial && window.WealthAuthSession.isCurrent(session) &&
             journalVisible()) {
        const batch = visible.filter(r => r.currency === 'USD' && r.filled_at && !fxAttempted.has(r.id)).slice(0,5);
        if (!batch.length) break;
        batch.forEach(r => fxAttempted.add(r.id));
        const response = await fetch(base + 'fx/resolve',{method:'POST',cache:'no-store',signal:controller.signal,
          headers:{'Content-Type':'application/json'},body:JSON.stringify({ids:batch.map(r => r.id)})});
        if (!response.ok || version !== serial || !window.WealthAuthSession.isCurrent(session)) break;
        const data = await response.json();
        if (version !== serial || !window.WealthAuthSession.isCurrent(session)) break;
        let changed = false;
        for (const row of batch) {
          const quote = data.quotes?.[row.id];
          if (quote?.display_fx_source === 'TOSS' && Number(quote.display_fx_rate) > 0) {
            Object.assign(row,quote); changed = true;
          }
        }
        changedSinceRender ||= changed;
        if (changedSinceRender && Date.now() - lastRender >= 1000) {
          changedSinceRender = false; lastRender = Date.now(); render();
        }
      }
    } catch (_) {
      // The daily cached rate remains available when Toss cannot be reached.
    } finally {
      if (fxController === controller) {
        fxController = null;
        if (changedSinceRender && version === serial && journalVisible()) render();
      }
    }
  }
  const scrollHint = $('tradeScrollHint');
  function updateScrollHint() {
    const table = $('tradeResults').querySelector('.journal-record-table');
    scrollHint.hidden = !table || !table.clientWidth || table.scrollWidth - table.clientWidth - table.scrollLeft <= 1;
  }
  const tableSize = window.ResizeObserver ? new ResizeObserver(updateScrollHint) : null;

  function render() {
    const [from,to] = bounds();
    const matches = createTextMatcher($('tradeSearch').value);
    const rows = records.filter(r => (fixture || family() === '모두' || r.owner === family()) &&
      (chartPeriod === 'ALL' || (from && to && r.order_day >= from && r.order_day <= to)) &&
      window.WealthDashboardOwnerModel.matchesStockScope(r,{account:$('tradeAccount').value,market:$('tradeMarket').value}) &&
      (!$('tradeSide').value || r.side === $('tradeSide').value) &&
      matches([r.name,r.code,r.memo,r.reason,r.sector,r.account].join(' ')));
    rows.sort((a,b) => {
      const key = r => sort === 'order_day' ? r.order_day + r.order_time : String(r[sort] ?? '');
      const cmp =
        (sort === 'amount' && a.currency.localeCompare(b.currency)) ||
        (['amount','quantity'].includes(sort) ? compareNumbers(key(a),key(b)) : key(a).localeCompare(key(b),'ko',{numeric:true}));
      return direction === 'asc' ? cmp : -cmp;
    });
    const ready = !!revision;
    visible = ready ? rows : [];
    const visibleIds = new Set(visible.map(r => r.id));
    for (const id of picked) if (!visibleIds.has(id)) picked.delete(id);
    tradeBreakdown(ready ? rows : [], chartGroup);
    $('tradeAuto').hidden = family() !== '모두';
    $('tradeCount').textContent = ready ? formatRecordCount(rows.length) : '—';
    for (const [side,id] of [['buy','Buy'],['sell','Sell']]) {
      const group = rows.filter(r => r.side === side);
      $('trade' + id + 'Count').textContent = ready ? formatRecordCount(group.length) : '—';
      if (ready) showAmount($('trade' + id + 'Amount'),$('trade' + id + 'Usd'),group);
      else {
        $('trade' + id + 'Amount').textContent = '—';
        $('trade' + id + 'Usd').hidden = true;
      }
    }
    const fxNote = $('tradeFxNote');
    fxNote.hidden = !ready || !rows.some(r => r.currency === 'USD');
    const usdRows = rows.filter(r => r.currency === 'USD');
    fxNote.textContent = usdRows.some(r => !tradeKrwAmount(r)) ? '일부 거래의 환율 또는 금액 미확인' :
      usdRows.every(r => r.display_fx_source === 'TOSS') ? '토스 체결 시각 기준환율 적용' :
      '토스 기준환율 우선 · 미확인 시 일별 환율 적용';
    $('tradeScope').textContent =
      chartPeriod === 'ALL' ? '주문일(KST) 전체 기간' : from && to && from <= to ? '주문일(KST) ' + from + (to === from ? '' : ' ~ ' + to) : '조회 날짜를 확인하세요.';
    periodTabs.querySelectorAll('[data-trade-period]').forEach(button => {
      const active = button.dataset.tradePeriod === chartPeriod;
      button.classList.toggle('active',active); button.setAttribute('aria-pressed',String(active));
    });
    tableSize?.disconnect();
    const out = $('tradeResults');
    if (!ready || !rows.length) feedback.renderEmpty(out,ready ? '현재 조건에 표시할 거래가 없습니다.' : '저장 목록을 확인해 주세요.');
    const pages = Math.max(1, Math.ceil(visible.length / pageSize));
    pageIndex = Math.min(pageIndex, pages - 1);
    const first = pageIndex * pageSize;
    if (ready && rows.length) view.render(out,rows.slice(first, first + pageSize),plans,sort,direction);
    $('tradePagination').hidden = pages <= 1;
    $('tradePageStatus').textContent = pages > 1 ? `${first + 1}–${Math.min(first + pageSize, visible.length)} / ${visible.length}건 · ${pageIndex + 1} / ${pages}` : '';
    $('tradePagePrev').disabled = pageIndex === 0;
    $('tradePageNext').disabled = pageIndex >= pages - 1;
    const table = out.querySelector('.journal-record-table');
    if (table) {
      table.onscroll = updateScrollHint;
      tableSize?.observe(table);
      tableSize?.observe(table.firstElementChild);
    }
    updateScrollHint();
    buttons();
    queueMicrotask(() => void resolveVisibleFx());
  }

  async function refreshJournal(op) {
    const [from,to] = bounds();
    const query = from && to && from <= to ? '?' + new URLSearchParams({from_date:from,to_date:to}) : '';
    if (chartPeriod !== 'ALL' && !query) throw new Error(label('INVALID_REQUEST'));
    const [p,r] = await Promise.all([op.request(base+'plans'),op.request(base+'records'+query)]);
    if (!op.current()) throw new Error(label('DENIED'));
    if (p.revision !== r.revision || JSON.stringify(p.accounts) !== JSON.stringify(r.accounts) || JSON.stringify(p.owners) !== JSON.stringify(r.owners)) throw new Error(label('CONFLICT'));
    picked.clear();
    revision = p.revision; editorTicket = p.editor; refreshNeeded = false;
    plans = p.items; records = r.items; accounts = p.accounts; owners = p.owners;
  }

  const {showSchedule,fetchSchedule,syncJournal,afterAccounts}=window.WealthTradeJournalSyncController.create({
    get busy(){return busy;},
    get fixture(){return fixture;},
    get autoState(){return autoState;},
    set autoState(value){autoState=value;},
    get editorTicket(){return editorTicket;},
    get refreshNeeded(){return refreshNeeded;},
    set refreshNeeded(value){refreshNeeded=value;},
    get family(){return family;},
    get $(){return $;},
    get notice(){return notice;},
    get periodText(){return periodText;},
    get begin(){return begin;},
    get committing(){return committing;},
    set committing(value){committing=value;},
    get buttons(){return buttons;},
    get base(){return base;},
    get safeMessage(){return safeMessage;},
    get refreshJournal(){return refreshJournal;},
    get filters(){return filters;},
    get render(){return render;},
    get openReview(){return openReview;},
    get label(){return label;},
    get scopeVersion(){return scopeVersion;}
  });
  const {openReview}=window.WealthTradeJournalReviewController.create({
    get busy(){return busy;},
    get family(){return family;},
    get fixture(){return fixture;},
    get editorTicket(){return editorTicket;},
    get refreshNeeded(){return refreshNeeded;},
    set refreshNeeded(value){refreshNeeded=value;},
    get view(){return view;},
    get begin(){return begin;},
    get demo(){return demo;},
    get base(){return base;},
    get committing(){return committing;},
    set committing(value){committing=value;},
    get buttons(){return buttons;},
    get records(){return records;},
    get filters(){return filters;},
    get render(){return render;},
    get notice(){return notice;},
    get label(){return label;},
    get safeMessage(){return safeMessage;},
    get refreshJournal(){return refreshJournal;},
    get syncJournal(){return syncJournal;}
  });


  $('tradeRebindButton').onclick = async () => {
    if (fixture || busy || !autoState?.rebind_required || autoState.schedule.enabled || !editorTicket || family() !== '모두') return;
    if (!window.confirm('현재 토스 계좌와 가족 귀속을 확인했습니까? 새 범위는 최근 7일부터 시작하며, 이전 범위의 미수집 거래는 별도 확인이 필요합니다.')) return;
    const op = begin();
    if (!op) return;
    try {
      const result = await op.request(base+'sync',{editor:editorTicket,action:'rebind_scope'},'PATCH');
      if (!op.current()) return;
      if (!result.persisted) throw new Error(label('WRITE_UNVERIFIED'));
      await refreshJournal(op);
      if (!op.current()) return;
      filters(); render();
      await fetchSchedule(op);
      if (op.current()) notice('계좌 확인 및 재개 준비 완료. 자동 기록 사용을 선택하고 설정을 저장하세요.');
    } catch (error) {
      if (op.current()) { refreshNeeded = true; notice(safeMessage(error) + ' 새로고침으로 상태를 확인하세요.'); }
    } finally { op.finish(); }
  };
  $('tradeAutoSave').onclick = () => syncJournal(true);
  $('tradeSync').onclick = () => syncJournal(false,selectedPeriod());
  showSchedule(null);

  async function load() {
    if (fixture) return true;
    if (busy) return false;
    const op = begin();
    if (!op) return false;
    try {
      await refreshJournal(op);
      if (family() === '모두') await fetchSchedule(op);
      if (!op.current() || !revision) return false;
      filters(); render();
      return true;
    } catch (e) {
      if (op.current()) {
        revision = editorTicket = null;
        records = []; plans = []; accounts = []; owners = [];
        notice(safeMessage(e)); filters(); render();
      }
      return false;
    } finally { op.finish(); }
  }
  $('tradeReload').onclick = () => { notice(''); void load(); };
  const {manageRemoval,changeMethod,edit,managePlans}=window.WealthTradeJournalEditController.create({
    get busy(){return busy;},
    get revision(){return revision;},
    set revision(value){revision=value;},
    get refreshNeeded(){return refreshNeeded;},
    set refreshNeeded(value){refreshNeeded=value;},
    get fixture(){return fixture;},
    get demo(){return demo;},
    get family(){return family;},
    get editorTicket(){return editorTicket;},
    set editorTicket(value){editorTicket=value;},
    get records(){return records;},
    get plans(){return plans;},
    get accounts(){return accounts;},
    get owners(){return owners;},
    get view(){return view;},
    get begin(){return begin;},
    get base(){return base;},
    get committing(){return committing;},
    set committing(value){committing=value;},
    get notice(){return notice;},
    get label(){return label;},
    get safeMessage(){return safeMessage;},
    get refreshJournal(){return refreshJournal;},
    get filters(){return filters;},
    get render(){return render;},
    get panel(){return panel;},
    get buttons(){return buttons;},
    get scopeVersion(){return scopeVersion;},
    get load(){return load;},
    get holdingTargets(){return holdingTargets;},
    get visible(){return visible;},
    get saveRecord(){return saveRecord;},
    get $(){return $;}
  });
  $('tradeDelete').onclick = () => manageRemoval(false,visible.filter(r => picked.has(r.id)));
  $('tradeExcluded').onclick = () => manageRemoval(true);

  const {saveRecord}=window.WealthTradeJournalRecordMutations.create({
    get base(){return base;},
    get editorTicket(){return editorTicket;},
    get revision(){return revision;},
    get label(){return label;},
    get refreshJournal(){return refreshJournal;},
    get records(){return records;},
    get filters(){return filters;},
    get render(){return render;}
  });


  const holdingTargets=items=>window.WealthTradeJournalPlanModel.holdingTargets(items,accounts,family());

  $('tradePlans').onclick = () => managePlans();


  window.WealthTradeJournal = Object.freeze({managePlans,afterAccounts,scope:() => scopeVersion});

  panel.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.dataset.removeTrade) return void manageRemoval(false,visible.filter(r => r.id === button.dataset.removeTrade));
    if (button.hasAttribute('data-journal-detail')) {
      const detail = button.closest('tr').nextElementSibling;
      if (detail?.id === button.getAttribute('aria-controls')) {
        detail.hidden = !detail.hidden;
        button.setAttribute('aria-expanded', String(!detail.hidden));
      }
      return;
    }
    const {edit:key,sortTrade,tradeDay,planFor} = button.dataset;
    if (planFor) {
      const row = records.find(r => r.id === planFor);
      if (row && !row.plan_id) {
        const {owner,account_id,market,currency,code,name,sector,method} = row;
        edit({owner,account_id,market,currency,code,name,sector,method,status:'계획'},{target:row});
      }
      return;
    }
    if (button.dataset.openPlan) {
      const row = records.find(r => r.id === button.dataset.openPlan);
      const p = plans.find(p => p.id === row?.plan_id && view.compatible(p,row));
      if (p) edit(p,{plan:true});
      return;
    }
    if (button.dataset.link) {
      const row = records.find(r => r.id === button.dataset.link);
      if (row) edit(row,{linkOnly:true});
      return;
    }
    if (key) {
      const row = records.find(r => r.id === key);
      if (row) edit(row);
    }
    if (sortTrade) {
      pageIndex = 0;
      direction = sort === sortTrade && direction === 'desc' ? 'asc' : 'desc';
      sort = sortTrade; render();
      panel.querySelector('[data-sort-trade="' + sort + '"]')?.focus();
    }
    if (tradeDay) {
      date.stepUp(Number(tradeDay));
      date.dispatchEvent(new Event('change',{bubbles:true}));
    }
  });
  function filterChanged(event) {
    if (committing) return;
    const el = event.target;
    if (el === $('tradePickAll') || el.dataset.pickTrade) {
      for (const row of visible) {
        if (el === $('tradePickAll') || el.dataset.pickTrade === row.id) {
          if (el.checked) picked.add(row.id); else picked.delete(row.id);
        }
      }
      updatePicks();
      return;
    }
    if (el.closest('#tradeAuto')) return;
    if (el.dataset.method) { void changeMethod(el); return; }
    pageIndex = 0;
    if (el === range) {
      $('tradeRangeFields').hidden = !range.checked;
      $('tradeDayFields').hidden = range.checked;
    }
    if ([date,range,start,end].includes(el)) {
      chartPeriod = range.checked ? null : '1D';
      records = []; revision = null;
      picked.clear(); render();
      if (!fixture) void load();
      return;
    }
    picked.clear();
    render();
  }
  panel.addEventListener('change',filterChanged);
  window.WealthDateScope?.register('trades',panel.querySelector('.trade-journal-controls > .trade-date-bar'),scope=>{
    if (committing) return;
    if (busy) invalidate();
    date.value=scope.anchor; start.value=scope.from; end.value=scope.to;
    range.checked=scope.mode!=='1D'; chartPeriod=scope.mode==='RANGE'?null:scope.mode;
    $('tradeRangeFields').hidden=!range.checked; $('tradeDayFields').hidden=range.checked;
    pageIndex=0; records=[]; revision=null; picked.clear(); render();
    if (!fixture) void load();
  });
  if (window.WealthDateScope?.get('trades')) $('tradePeriodTabs').hidden=true;
  periodTabs.addEventListener('click',event => {
    const button = event.target.closest('[data-trade-period]');
    if (!button || busy || committing) return;
    const mode = button.dataset.tradePeriod;
    pageIndex = 0;
    const anchor = (chartPeriod === null && range.checked ? end.value : date.value) || defaults.toDate;
    const selected = periods.dateRangeForMode(anchor,mode);
    if (!selected) return;
    chartPeriod = mode;
    date.value = anchor;
    range.checked = mode !== '1D' && mode !== 'ALL';
    if (range.checked) { start.value = selected.from; end.value = selected.to; }
    $('tradeRangeFields').hidden = !range.checked;
    $('tradeDayFields').hidden = range.checked || mode === 'ALL';
    records = []; revision = null; picked.clear(); render();
    if (!fixture) void load();
  });
  $('tradeSearch').addEventListener('input',filterChanged);
  $('tradePagePrev').onclick = () => { if (pageIndex > 0) { pageIndex--; render(); } };
  $('tradePageNext').onclick = () => {
    if ((pageIndex + 1) * pageSize < visible.length) { pageIndex++; render(); }
  };
  panel.querySelectorAll('[data-trade-chart-group]').forEach(button => button.onclick = () => {
    if (chartGroup === button.dataset.tradeChartGroup) return;
    chartGroup = button.dataset.tradeChartGroup;
    render();
  });
  window.addEventListener('wealth:colors', () => {
    if (!$('tradeBuys').hidden) render();
  });
  window.addEventListener('wealth:portfolio', () => {
    if (revision && journalVisible()) render();
  });
  // Holdings can be edited in another investment tab. Re-read the journal's
  // current sector projection on return, without rewriting financial records.
  window.addEventListener('focus', () => {
    if (!fixture && journalVisible()) void load();
  });
  function reset() {
    if (fixture) return;
    scopeVersion++;
    invalidate();
    for (const id of ['journalEditor','journalPicker','journalRemoval','journalReview']) {
      const dialog = document.getElementById(id);
      if (dialog) { window.WealthDialogShell.close(dialog); dialog.replaceChildren(); }
    }
    autoState = null;
    chartGroup = 'stock';
    pageIndex = 0;
    showSchedule(null);
    revision = null; editorTicket = null; owners = []; accounts = []; records = []; plans = [];
    $('tradeSearch').value = '';
    $('tradeAccount').value = '';
    notice(''); filters(); render();
    if (journalVisible()) void load();
  }
  window.addEventListener('wealth:income-view', () => {
    if (journalVisible() && !fixture && !busy &&
        !document.querySelector('#journalEditor[open],#journalPicker[open],#journalRemoval[open],#journalReview[open]')) void load();
  });
  window.addEventListener('wealth:auth-session', reset);
  window.addEventListener('wealth:journal-owner-change', reset);
  if (demo) {
    const today = date.value;
    const cents = (n,c) => c === 'USD' ? (n/100).toFixed(2) : String(n);
    const orders = fixture.fills.map(([offset,time,owner,broker,account,market,currency,side,name,code,quantity,price]) => ({
      order_day:new Date(Date.parse(today)+offset*86400000).toISOString().slice(0,10),order_time:time,owner,account,
      market:market === '국내' ? 'kr':'us',currency,side:side === '매수' ? 'buy':'sell',name,code,quantity,amount:cents(quantity*price,currency)
    }));
    owners = [...new Set(orders.map(r => r.owner).filter(Boolean))];
    revision = 1;
    if (demo.schedule) showSchedule(demo.schedule);
    plans = demo.plans;
    accounts = demo.accounts;
    records = orders.map((r,i) => ({...r,...demo.rows[i],id:'example-'+i,
        average_price:cents(fixture.fills[i][11],r.currency),status_label:'전량 체결'}));
  }
  const { loadPortfolioToday } = window.WealthTradeJournalPortfolioToday.create({
    window, document, fixture, demo, getRecords: () => records, family, amountSummary, base,
  });
  filters(); render();
  if (!fixture && journalVisible()) void load();
  void loadPortfolioToday();
})();
