(() => {
  'use strict';
  const panel = document.getElementById('tradeJournalPanel');
  if (!panel) return;
  const $ = id => panel.querySelector('#' + id);
  const view = window.WealthTradeJournalView;
  const feedback = window.WealthOperationFeedback;
  const { createTextMatcher, formatRecordCount } = window.WealthFormat;
  const ui = window.WealthBrokerUI.create({document, html:window.WealthFormat.escapeHtml});
  const feed = window.WealthBrokerRealizedFeedController.create();
  const fixture = JSON.parse(document.head.querySelector('#tradePreviewData[type="application/json"]')?.textContent || 'null');
  const tabs = panel.querySelectorAll('[data-journal]');
  const date = $('tradeDate'), range = $('tradeRange'), start = $('tradeStart'), end = $('tradeEnd');
  const defaults = window.WealthDateHelper.getKstDateRange(30);
  if (!date.value) date.value = defaults.toDate;
  ui.applyDefaultDateRange(start,end,defaults);
  $('tradeRangeFields').hidden = !range.checked;
  $('tradeDayFields').hidden = range.checked;
  const bounds = () => range.checked ? [start.value,end.value] : [date.value,date.value];
  const family = () => typeof currentOwner === 'string' ? currentOwner : '모두';
  const base = '/api/trade-journal/';
  const selected = new Set();
  const limit = 50;
  const visible = new Map();
  let eligible = [], partial = false;
  let soleAccount = '', manualAccount = false, previewing = false;
  const errors = {
    JOURNAL_RECOVERY_READ_ONLY:'복구 모드에서는 매매일지를 읽을 수 있으며 저장은 중지됩니다.',
    JOURNAL_UNAVAILABLE:'일지 처리 실패 · 저장 목록을 확인한 뒤 다시 조회하세요.',
    INVALID_REQUEST:'주문일과 조회 기간을 확인하세요.',
    DENIED:'가족 또는 계좌 권한을 확인하세요.', ORIGIN_DENIED:'접속 주소와 서버의 공개 주소를 확인하세요.',
    CONFLICT:'다른 변경이 있습니다. 입력 내용을 보관한 뒤 목록을 다시 조회하세요.',
    INVALID_INPUT:'종목코드, 입력 길이와 가격을 확인하세요. 원화는 정수, 달러는 소수점 4자리까지 입력하세요.',
    PLAN_MISMATCH:'계획의 종목·가족·계좌가 다릅니다.', STORAGE_UNAVAILABLE:'일지 파일을 확인할 수 없습니다. 원본을 점검하세요.',
    WRITE_UNVERIFIED:'저장 결과 미확인 · 재조회 후 확인하세요.', IDENTITY_HOLD:'주문 식별 검증 전에는 저장할 수 없습니다.',
    ORDER_SELECTION_CHANGED:'선택한 주문이 사라졌거나 체결 내역이 바뀌었습니다. 다시 조회하세요.',
    ORDER_DETAIL_CHANGED:'주문 목록과 개별 주문 상세가 일치하지 않습니다. 다시 조회하세요.',
    SOURCE_CHANGED:'미리보기 이후 저장 대상이 변경되었습니다. 다시 조회하세요.', TICKET_EXPIRED:'선택이 만료됐습니다. 다시 조회하세요.',
    OPENAPI_REQUIRED:'기존 토스증권 OpenAPI 연결을 확인하세요.', ORDER_AUTH_CHANGED:'인증 설정이 변경되었습니다.',
    ACCOUNT_SCOPE_CHANGED:'종합매매 계좌 연결을 확인하세요.', ORDER_ACCESS_DENIED:'토스 주문 조회 권한을 확인하세요.',
    ORDER_RATE_LIMITED:'토스증권 API 호출 한도에 도달했습니다. 잠시 후 다시 시도하세요.',
    REQUEST_LIMITED:'서비스 요청이 제한되었습니다. 잠시 후 다시 시도하세요.', ORDER_READ_FAILED:'주문 API 조회 실패',
    ORDER_PAGE_INCOMPLETE:'주문 페이지 수신 불완전', ORDER_FORMAT_INVALID:'응답 형식 확인 필요'
  };
  const demo = fixture?.journal;
  let mode = fixture && !demo ? 'import' : 'records';
  let plans = [], records = [], orders = [], accounts = [], owners = [];
  let orderStatus = "조회 전", orderNotice = "";
  let revision, editorTicket, selectionTicket, confirmTicket, busy = false, serial = 0, pending, loaded = false;
  let committing = false, refreshNeeded = false;
  let sort = 'order_day', direction = 'desc';
  const importing = () => mode === 'import';
  const notice = text => feedback.renderMessage($('tradeNotice'),text);
  const label = key => Object.hasOwn(errors,key) ? errors[key] : '요청을 처리하지 못했습니다.';
  const safeMessage = error => Object.values(errors).includes(error.message) ? error.message :
    '응답을 확인할 수 없습니다. 다시 조회하세요.';
  function dismiss() {
    confirmTicket = null;
    $('tradeReview').hidden = true;
    $('tradeReviewRows').replaceChildren();
    $('tradeSave').disabled = true;
  }
  function discardSelection() {
    selected.clear();
    selectionTicket = null;
    dismiss();
  }
  function buttons() {
    const blocked = !fixture && family() !== '모두';
    feedback.setButtonPending($('tradeFetch'),busy || blocked || !!fixture,busy && !previewing && !committing ? '조회 중…' : '토스 거래 조회',{ariaBusy:busy});
    $('tradeNewPlan').disabled = (!!fixture && !demo) || busy || refreshNeeded || !revision ||
      !owners.some(owner => family() === '모두' || owner === family());
    const unavailable = !fixture && (!selectionTicket || blocked || partial);
    ui.renderSelectionState({badgeId:'tradeSelection', count:selected.size, buttonId:'tradePreview',
      disabled:busy || !!confirmTicket || unavailable || !selected.size || selected.size > limit});
    feedback.setButtonPending($('tradePreview'),$('tradePreview').disabled,
      previewing ? '주문 확인 중…' : confirmTicket ? '미리보기 열림' : '선택 거래 가져오기',{ariaBusy:previewing});
    feedback.setButtonPending($('tradeSave'),busy || !confirmTicket || !!fixture,
      committing ? '검증 및 저장 중…' : '저장 확정',{ariaBusy:committing});
    panel.querySelectorAll('[data-journal],.trade-journal-controls input,.trade-journal-controls select,[data-trade-day],#tradeClose')
      .forEach(el => { el.disabled = committing || (importing() && busy) || (el.id === 'tradeOwner' && blocked); });
    panel.querySelectorAll('[data-method],[data-plan-for],[data-edit]').forEach(el => {
      el.disabled = busy || refreshNeeded || !revision;
    });
    const first = $('tradeFirstPlan');
    if (first) first.disabled = $('tradeNewPlan').disabled;
    if (!importing()) return;
    panel.querySelectorAll('[data-trade-fill]').forEach(el => {
      el.checked = selected.has(el.dataset.tradeFill);
      el.disabled = busy || unavailable || !visible.has(el.dataset.tradeFill) || (!el.checked && selected.size >= limit);
    });
    const count = eligible.filter(key => selected.has(key)).length;
    const all = count > 0 && count === Math.min(limit,eligible.length);
    for (const id of ['tradeSelectAll','tradeSelectAllMobile']) {
      ui.renderSelectAllState(id,all,busy || unavailable || !eligible.length);
      if ($(id)) $(id).indeterminate = count > 0 && !all;
    }
    const skipped = visible.size - eligible.length;
    $('tradeSelectHint').textContent = [
      partial ? '부분 조회로 저장할 수 없습니다. 다시 조회하세요.' :
        loaded && unavailable ? (busy ? '거래를 조회하고 있습니다.' : '거래를 다시 조회한 뒤 선택하세요.') :
        selected.size ? '중복과 주문 상세를 확인한 뒤 저장을 확정하세요.' : '거래를 선택하면 저장 전 미리보기를 열 수 있습니다.',
      skipped ? '전체 선택 제외 ' + skipped + '건(저장됨·확인 필요·계좌 또는 가족 미확인).' : '',
      eligible.length > limit || selected.size === limit ? '한 번에 최대 50건만 선택합니다.' : ''
    ].filter(Boolean).join(' ');
  }
  function invalidate(keepReview = false) {
    serial++;
    pending?.abort();
    pending = null;
    busy = committing = previewing = false;
    if (!keepReview) dismiss();
  }
  function begin(keepReview = false) {
    invalidate(keepReview);
    const session = window.WealthAuthSession.capture();
    if (!session || fixture) return null;
    const id = serial;
    pending = new AbortController();
    const signal = pending.signal;
    const owner = family();
    const current = () => id === serial && family() === owner && window.WealthAuthSession.isCurrent(session);
    busy = true;
    buttons();
    async function request(url, payload, method = 'POST') {
      const response = await fetch(url,{signal,cache:'no-store',method:payload ? method : 'GET',
        headers:payload ? {'Content-Type':'application/json'} : {},body:payload ? JSON.stringify(payload) : undefined});
      const result = await response.json().catch(() => null);
      if (response.ok && !result) throw new Error(label('JOURNAL_UNAVAILABLE'));
      if (!current()) throw new Error('화면 변경');
      if (!response.ok) {
        const code = response.status === 429 && result?.code !== 'ORDER_RATE_LIMITED' ?
          'REQUEST_LIMITED' : result?.code;
        if (response.status === 401 || (response.status === 403 && code !== 'ORIGIN_DENIED') || ['ACCOUNT_SCOPE_CHANGED','ORDER_AUTH_CHANGED','OPENAPI_REQUIRED'].includes(code)) {
          clearOrders();
          if ([401,403].includes(response.status)) { records = []; plans = []; accounts = []; owners = []; revision = null; }
          filters(); render();
        }
        if (importing() && ['TICKET_EXPIRED','SOURCE_CHANGED','ORDER_SELECTION_CHANGED','ORDER_DETAIL_CHANGED',
          'ORDER_PAGE_INCOMPLETE','ORDER_FORMAT_INVALID','CONFLICT','DENIED'].includes(code)) {
          discardSelection();
          orderNotice = label(code);
          orderStatus = '재조회 필요';
          render();
        }
        throw new Error(label(code));
      }
      return result;
    }
    return {request,current,finish() { if (current()) { busy = false; buttons(); } }};
  }
  function filters() {
    const choices = (id, list, title) => view.options($(id),list,title,$(id).value);
    choices('tradeOwner',owners.map(n => [n,n]),'가족 모두');
    if (!fixture && family() !== '모두') $('tradeOwner').value = family();
    $('tradeOwner').disabled = !fixture && family() !== '모두';
    const rows = importing() ? orders : accounts;
    const labels = new Map(rows.filter(r => !$('tradeOwner').value || r.owner === $('tradeOwner').value)
      .map(r => importing() ? [r.account_alias,r.account] : [r.id,r.label]));
    const entries = [...labels].filter(([key]) => key);
    // Only a sole server-mapped alias can be preselected. WTS destination defaults
    // are local IDs and cannot authorize or identify an OpenAPI source account.
    if (importing() && !manualAccount && soleAccount && entries.length === 1 && entries[0][0] === soleAccount) {
      ui.populateBrokerSourceAccountSelect($('tradeAccount'),[{
        source_account_key:soleAccount,source_account_label:entries[0][1]
      }],'토스증권');
    } else {
      choices('tradeAccount',entries,'전체 계좌');
    }
    choices('tradeMarket',[['kr','국내'],['us','해외']],'국내·해외');
    choices('tradeSide',[['buy','매수'],['sell','매도']],'거래 전체');
    choices('tradeBroker',[],importing() ? '토스증권' : '전체 증권사');
    $('tradeBroker').parentElement.hidden = true;
  }
  function compareNumbers(a,b) {
    const [wholeA,partA=''] = String(a ?? '').split('.');
    const [wholeB,partB=''] = String(b ?? '').split('.');
    const length = Math.max(partA.length,partB.length);
    return wholeA.localeCompare(wholeB,'en',{numeric:true}) ||
      partA.padEnd(length,'0').localeCompare(partB.padEnd(length,'0'));
  }
  // Add exact decimal strings at a common scale within each currency.
  function amountSummary(group) {
    const lines = [];
    for (const currency of ['KRW','USD']) {
      const values = group.filter(r => r.currency === currency).map(r => r.amount);
      if (!values.length) continue;
      if (values.some(v => typeof v !== 'string' || !/^\d{1,20}(?:\.\d{1,18})?$/.test(v))) {
        lines.push(currency + ' 금액 미확인');
        continue;
      }
      const parts = values.map(v => v.split('.'));
      const scale = parts.reduce((n,[,fraction='']) => Math.max(n,fraction.length),0);
      const total = parts.reduce((sum,[whole,fraction='']) => sum + BigInt(whole + fraction.padEnd(scale,'0')),0n);
      const digits = total.toString().padStart(scale+1,'0');
      const amount = scale ? digits.slice(0,-scale) + '.' + digits.slice(-scale) : digits;
      lines.push(view.money(amount,currency));
    }
    if (group.some(r => !['KRW','USD'].includes(r.currency))) lines.push('통화 미확인');
    return lines.join('\n') || '—';
  }
  function render() {
    const plan = mode === 'plans';
    const [from,to] = bounds();
    const matches = createTextMatcher($('tradeSearch').value);
    const source = plan ? plans : importing() ? orders : records;
    const rows = source.filter(r => (fixture || family() === '모두' || r.owner === family()) &&
      (plan || (from && to && r.order_day >= from && r.order_day <= to)) &&
      (!$('tradeOwner').value || r.owner === $('tradeOwner').value) &&
      (!$('tradeAccount').value || (importing() ? r.account_alias : r.account_id) === $('tradeAccount').value) &&
      (!$('tradeMarket').value || r.market === $('tradeMarket').value) &&
      (plan || !$('tradeSide').value || r.side === $('tradeSide').value) &&
      matches([r.name,r.code,r.memo,r.reason,r.sector,r.account].join(' ')));
    rows.sort((a,b) => {
      const key = r => sort === 'order_day' ? r.order_day + r.order_time : String(r[sort] ?? '');
      const cmp = plan ? a.created_at.localeCompare(b.created_at) :
        (sort === 'amount' && a.currency.localeCompare(b.currency)) ||
        (['amount','quantity'].includes(sort) ? compareNumbers(key(a),key(b)) : key(a).localeCompare(key(b),'ko',{numeric:true}));
      return direction === 'asc' ? cmp : -cmp;
    });
    visible.clear();
    if (importing()) {
      for (const row of rows) {
        if (row.selection_key) visible.set(row.selection_key,row);
      }
    }
    eligible = [...visible.values()].filter(r => !partial && r.owner && r.owner !== '모두' &&
      r.account_alias && r.account && ['new','update'].includes(r.import_status)).map(r => r.selection_key);
    const previous = selected.size;
    for (const key of selected) if (!visible.has(key)) selected.delete(key);
    if (previous !== selected.size) {
      dismiss();
      notice([orderNotice,'필터로 숨겨진 ' + (previous - selected.size) + '건을 선택에서 제외했습니다.'].join(' '));
    }
    const ready = importing() ? loaded : !!revision;
    $('tradeCount').textContent = ready ? formatRecordCount(rows.length) : '—';
    for (const [side,id] of [['buy','Buy'],['sell','Sell']]) {
      const group = rows.filter(r => r.side === side);
      $('trade' + id + 'Count').textContent = ready ? formatRecordCount(group.length) : '—';
      const qualifier = !importing() ? '' : partial ? '부분 조회 · 잠정' :
        orderStatus === '조회 실패' || orderStatus === '재조회 필요' ? '이전 조회 · 미확정' : '';
      $('trade' + id + 'Amount').textContent = ready ?
        [qualifier,amountSummary(group)].filter(Boolean).join('\n') : '—';
    }
    $('tradeScope').textContent = plan ? '계획 상태는 실제 보유 여부와 별개입니다.' :
      from && to && from <= to ? '주문일(KST) ' + from + (to === from ? '' : ' ~ ' + to) : '조회 날짜를 확인하세요.';
    const out = $('tradeResults');
    if (!ready) feedback.renderEmpty(out, importing() ? '토스 거래 조회를 눌러 주세요.' : '저장 목록을 확인해 주세요.');
    else if (plan && !plans.length) {
      feedback.renderEmpty(out,'아직 작성한 투자계획이 없습니다.', {
        inlineStyle:'display:grid;justify-items:center;gap:12px;padding:24px 0 96px'
      });
      const first = document.createElement('button');
      first.id = 'tradeFirstPlan';
      first.type = 'button';
      first.className = 'button primary';
      first.textContent = '첫 투자계획 작성';
      first.onclick = () => edit();
      out.firstElementChild.append(first);
    } else if (!rows.length) feedback.renderEmpty(out,'현재 조건에 표시할 항목이 없습니다.');
    else if (plan) view.renderPlans(out,rows);
    else view.render(out,rows,plans,importing(),selected,sort,direction);
    buttons();
  }

  async function refreshJournal(op) {
    const [p,r] = await Promise.all(['plans','records'].map(k => op.request(base+k)));
    if (!op.current()) throw new Error(label('DENIED'));
    if (p.revision !== r.revision || JSON.stringify(p.accounts) !== JSON.stringify(r.accounts) || JSON.stringify(p.owners) !== JSON.stringify(r.owners)) throw new Error(label('CONFLICT'));
    revision = p.revision; editorTicket = p.editor; refreshNeeded = false;
    plans = p.items; records = r.items; accounts = p.accounts; owners = p.owners;
  }

  async function load(savedIds) {
    if (fixture) return;
    const op = begin();
    if (!op) return;
    try {
      await refreshJournal(op);
      if (!op.current()) return;
      filters();
      if (savedIds) {
        const ids = new Set(records.map(row => row.id));
        notice(savedIds.every(id => ids.has(id)) ? savedIds.length + '건 저장 및 재조회 완료' :
          '저장 응답을 받았지만 일부 기록을 조회할 수 없습니다. 계좌와 가족 범위를 확인하세요.');
      }
      if (!savedIds && !owners.length) notice('가족 구성원을 등록한 후 투자계획을 작성하세요.');
      render();
    } catch (e) {
      if (op.current()) {
        revision = null; editorTicket = null;
        notice((savedIds ? '저장 후 목록 재조회 실패 · ' : '') + safeMessage(e)); render();
      }
    } finally { op.finish(); }
  }

  function clearOrders() {
    orders = []; loaded = partial = false; discardSelection();
    soleAccount = ''; manualAccount = false;
    orderStatus = '조회 전'; orderNotice = '';
    $('tradeEvidence').textContent = '';
  }
  function show(next,savedIds) {
    invalidate();
    if (mode !== next && (importing() || next === 'import')) {
      $('tradeAccount').value = '';
      if (next === 'import' && !fixture) clearOrders();
    }
    mode = next;
    selected.clear();
    tabs.forEach(t => t.setAttribute('aria-pressed',String(t.dataset.journal === mode)));
    const plan = mode === 'plans';
    panel.querySelector('.trade-journal-controls > .trade-date-bar').hidden = plan;
    panel.querySelector('.trade-journal-summary').hidden = plan;
    $('tradeSide').parentElement.hidden = plan;
    panel.querySelector('.trade-journal-filters').classList.toggle('journal-plan-filters',plan);
    $('tradeNewPlan').hidden = importing();
    $('tradeFetch').hidden = !importing() || !!fixture;
    $('tradeBulk').hidden = $('tradeSelectHint').hidden = $('tradeSelection').hidden = $('tradePreview').hidden = !importing();
    $('tradeCoverage').hidden = !importing();
    $('tradeTitle').textContent = plan ? '투자계획' : importing() ? '조회된 주문' : '저장된 거래';
    $('tradeHint').textContent = fixture ? '합성 예시 · 실제 조회와 저장은 지원하지 않습니다.' : importing() ?
      '기간을 선택해 조회한 후 가져올 주문을 선택하세요.' :
      plan ? '매수 전부터 목표가와 투자 근거를 기록하세요.' : '저장된 주문과 투자 메모를 확인하세요.';
    notice('');
    if (importing()) {
      notice(orderNotice);
      if (!fixture && family() !== '모두') notice('가족 모두에서만 토스 주문을 조회할 수 있습니다.');
    }
    filters(); render();
    if (!importing() && (savedIds || !panel.classList.contains('wealth-invest-hidden'))) void load(savedIds);
  }

  $('tradeFetch').onclick = async () => {
    if (busy || fixture || family() !== '모두') return;
    const [from,to] = bounds();
    if (!from || !to || from > to || (Date.parse(to)-Date.parse(from))/86400000 >= 200) return notice('주문일 기준 최대 200일을 선택하세요.');
    const op = begin();
    if (!op) return;
    discardSelection();
    buttons();
    try {
      const result = await op.request('/api/toss/order-history',{from_date:from,to_date:to,market:$('tradeMarket').value || 'all'});
      if (!op.current()) return;
      if (result.kind !== 'orders' || result.source !== 'toss_openapi' || !Array.isArray(result.rows)) throw new Error('응답 형식 오류');
      partial = !!result.partial;
      if (result.partial && loaded && orders.length && orders.every(r => result.accounts.includes(r.account_alias))) {
        orderStatus = '일부만 조회됨';
        orderNotice = ['일부 거래만 조회되어 저장할 수 없습니다.', ...(result.issues || []).map(label),
          ...(!result.journal_unavailable && orders.some(r => !r.owner) ? ['가족 미지정 계좌는 조회만 가능합니다. 보유종목에서 계좌 소유자를 확인하세요.'] : []),'이전 목록 유지 · 다시 조회하세요.'].join(' ');
        notice(orderNotice);
        render();
        return;
      }
      orders = result.rows;
      const only = !partial && result.accounts?.length === 1 ? result.accounts[0] : '';
      soleAccount = only && orders.length && orders.every(r => r.account_alias === only &&
        r.owner && r.owner !== '모두' && r.owner === orders[0].owner) ? only : '';
      owners = [...new Set(orders.map(r => r.owner).filter(Boolean))];
      loaded = true;
      selectionTicket = partial ? null : result.selection_ticket;
      orderStatus = result.partial ? '일부만 조회됨' : '조회됨 · 누락 가능';
      orderNotice = [...(partial ? ['일부 거래만 조회되어 저장할 수 없습니다.'] : []), ...(result.issues || []).map(label),
        ...(!result.journal_unavailable && orders.some(r => !r.owner) ? ['가족 미지정 계좌는 조회만 가능합니다. 보유종목에서 계좌 소유자를 확인하세요.'] : []),
        ...(!partial && !selectionTicket && !result.journal_unavailable ? ['선택 확인 정보를 받지 못했습니다. 다시 조회하세요.'] : []),
        ...(result.journal_unavailable ? [label('STORAGE_UNAVAILABLE') + ' 저장 여부와 미리보기는 확인할 수 없습니다.'] : [])].join(' ');
      notice(orderNotice);
      $('tradeCoverage').hidden = false;
      $('tradeEvidence').textContent = '주문 ' + orders.length + '건 · 주문별 누적 체결입니다. 전체 수신과 개별 체결 식별은 미확인입니다. 종료 주문은 계좌당 최대 10페이지입니다.';
      filters(); render();
    } catch (e) {
      if (op.current()) {
        orderStatus = '조회 실패';
        discardSelection();
        orderNotice = safeMessage(e) + (loaded ? ' · 이전 결과 유지' : '');
        notice(orderNotice); render();
      }
    } finally { op.finish(); }
  };

  $('tradePreview').onclick = async () => {
    if (busy || confirmTicket || partial || !selected.size || selected.size > limit || (!fixture && (!selectionTicket || family() !== '모두'))) return;
    const rows = [...visible.values()];
    const selection = {selectedIndices:new Set(rows.map((r,i) => selected.has(r.selection_key) ? i : -1).filter(i => i >= 0))};
    const chosen = feed.selectedImportItems(selection, (_,i) => rows[i]);
    if (chosen.length !== selected.size) return notice(label('SOURCE_CHANGED'));
    notice(orderNotice);
    const op = fixture ? null : begin();
    if (!fixture && !op) return;
    if (op) {
      previewing = true;
      buttons();
      notice('선택한 주문 ' + chosen.length + '건을 순서대로 확인하고 있습니다.');
    }
    try {
      const result = fixture ? {items:chosen.map(r => ({status:r.import_status}))} :
        await op.request(base+'import/preview',{selection_ticket:selectionTicket,keys:chosen.map(r => r.selection_key)});
      if (op && !op.current()) return;
      if (!Array.isArray(result.items) || result.items.length !== chosen.length) throw new Error(label('SOURCE_CHANGED'));
      $('tradeReviewRows').replaceChildren(...result.items.map((item,i) => {
        const r = chosen[i], li = document.createElement('li');
        const before = !fixture && item.status === 'update' ? '기존 ' + item.before_quantity + '주 ' + view.money(item.before_amount,r.currency) + ' → 최신 ' : '';
        const detail = fixture ? '합성 예시' : item.detail_matched ? '주문 상세 일치' : '주문 상세 미확인';
        li.textContent = [r.order_day, r.account, r.owner || '가족 미지정', r.name || r.code,
          r.side === 'buy' ? '매수' : r.side === 'sell' ? '매도' : '방향 미확인', before + r.quantity + '주',
          view.money(r.amount,r.currency),view.states[item.status],detail].join(' · ');
        return li;
      }));
      const matched = result.items.every(item => item.detail_matched === true && ['saved','new','update'].includes(item.status));
      confirmTicket = !fixture && !partial && !result.partial && matched ? result.ticket : null;
      const count = status => result.items.filter(item => item.status === status).length;
      const summary = '신규 ' + count('new') + '건 · 갱신 ' + count('update') + '건 · 이미 저장됨 ' + count('saved') + '건 · 확인 필요 ' + count('review') + '건';
      const message = fixture ? '합성 예시 · 저장 불가' :
        partial || result.partial ? '부분 조회입니다. 전체 조회를 다시 시도하세요.' :
        confirmTicket ? '신규·갱신 건만 저장합니다. 기존 메모와 계획은 유지됩니다.' :
        count('saved') === chosen.length ? '모두 저장된 주문입니다.' :
        !matched ? '계좌·가족 또는 주문 상세를 확인하지 못했습니다. 확인 필요 주문을 제외하고 다시 조회하세요.' :
        '저장 확인 정보가 발급되지 않았습니다. 거래를 다시 조회하세요.';
      feedback.renderMessage($('tradeReviewHint'),summary + ' · ' + message);
      notice(orderNotice);
      $('tradeReview').hidden = false;
      $('tradeReview').focus();
      $('tradeReview').scrollIntoView({block:'nearest'});
    } catch (e) { if (op?.current()) notice(safeMessage(e)); }
    finally {
      if (op?.current()) previewing = false;
      op?.finish();
      if (fixture) buttons();
    }
  };
  $('tradeSave').onclick = async () => {
    if (!confirmTicket || busy || fixture) return;
    const ticket = confirmTicket;
    confirmTicket = null;
    const op = begin(true);
    if (!op) return;
    committing = true;
    buttons();
    feedback.renderMessage($('tradeReviewHint'),'주문 상세를 다시 확인한 후 한 번에 저장합니다.');
    try {
      const result = await op.request(base+'import/confirm',{ticket});
      if (result.persisted !== true || !Array.isArray(result.ids) || !result.ids.length ||
          result.ids.length > selected.size || new Set(result.ids).size !== result.ids.length) {
        throw new Error(label('WRITE_UNVERIFIED'));
      }
      if (op.current()) {
        clearOrders();
        revision = null;
        show('records',result.ids);
        notice('저장 후 목록을 확인하고 있습니다.');
      }
    } catch (e) {
      if (op.current()) {
        discardSelection();
        orderNotice = safeMessage(e) + ' 저장 목록을 확인한 뒤 다시 조회하세요.';
        orderStatus = '재조회 필요';
        notice(orderNotice);
        render();
      }
    } finally {
      if (op.current()) committing = false;
      op.finish();
    }
  };
  $('tradeClose').onclick = () => { dismiss(); buttons(); $('tradePreview').focus(); };
  async function saveRecord(op, row, changes) {
    const data = {method:row.method,memo:row.memo,plan_id:row.plan_id,...changes};
    const result = await op.request(base+'records/'+row.id,{
      ...data,editor:editorTicket,revision:row.revision,journal_revision:revision
    },'PATCH');
    if (!op.current()) return;
    if (result.persisted !== true || result.ids?.length !== 1 || result.ids[0] !== row.id)
      throw new Error(label('WRITE_UNVERIFIED'));
    await refreshJournal(op);
    if (!op.current()) return;
    const saved = records.find(r => r.id === row.id);
    if (!saved || saved.revision !== row.revision + 1 || Object.keys(data).some(k => saved[k] !== data[k]))
      throw new Error(label('WRITE_UNVERIFIED'));
    filters(); render();
  }

  async function changeMethod(select) {
    const row = records.find(r => r.id === select.dataset.method);
    if (!row || mode !== 'records') return;
    const method = select.value;
    select.value = row.method;
    if (busy || refreshNeeded || !revision || method === row.method) return;
    if (fixture) return notice('합성 예시 · 투자 방식 변경은 저장되지 않습니다.');
    const op = begin();
    if (!op) return;
    committing = true;
    buttons();
    notice('투자 방식을 저장하고 있습니다.');
    try {
      await saveRecord(op,row,{method});
      if (op.current()) notice('투자 방식 저장 및 재조회 완료');
    } catch (e) {
      if (op.current()) {
        refreshNeeded = true;
        notice(safeMessage(e) + ' 거래일지 탭을 다시 눌러 저장 상태를 확인하세요.');
        render();
      }
    } finally {
      if (op.current()) {
        committing = false;
        op.finish();
        const active = Array.from(panel.querySelectorAll('[data-method]')).find(el =>
          el.dataset.method === row.id && el.getClientRects().length);
        active?.focus({preventScroll:true});
      }
    }
  }

  function edit(row = {}, target = null) {
    if ((fixture && !demo) || busy || !revision) return;
    const plan = !row.id || mode === 'plans';
    if (!plan && row.plan_id && !plans.some(p => p.id === row.plan_id && view.compatible(p,row)))
      return notice('연결된 계획을 확인할 수 없습니다. 목록을 다시 조회하세요.');
    const expected = revision, editor = editorTicket;
    const permitted = owners.filter(v => family() === '모두' || family() === v);
    const preselected = $('tradeOwner').value || (permitted.length === 1 ? permitted[0] : '');
    view.editor({plan,row,linked:!!target,accounts,owners:permitted,preselected,plans,previewOnly:!!fixture,async save(data) {
      if (busy || revision !== expected || editorTicket !== editor) throw new Error(label('CONFLICT'));
      const op = begin();
      if (!op) return false;
      try {
        if (!plan) {
          await saveRecord(op,row,data);
          if (!op.current()) return false;
          notice('거래 수정 및 재조회 완료');
          return true;
        }
        const result = await op.request(base + 'plans' + (row.id ? '/' + row.id : ''),
          {...data,editor,revision:row.revision || 0,journal_revision:expected},row.id ? 'PATCH' : 'POST');
        if (!op.current()) return false;
        if (result.persisted !== true || result.ids?.length !== 1) throw new Error(label('WRITE_UNVERIFIED'));
        if (target) {
          // POST has committed. Never return to the create form if linking fails.
          const id = result.ids[0];
          try {
            await refreshJournal(op);
            if (!op.current()) return false;
            const current = records.find(r => r.id === target.id);
            const created = plans.find(p => p.id === id);
            if (revision !== result.revision || !current || current.revision !== target.revision ||
                current.plan_id || !created || created.account_id !== current.account_id || !view.compatible(created,current))
              throw new Error(label('CONFLICT'));
            await saveRecord(op,current,{plan_id:id});
            if (!op.current()) return false;
            notice('투자계획 저장 및 거래 연결 확인 완료');
          } catch (e) {
            if (!op.current()) return false;
            revision = editorTicket = null;
            filters(); render();
            notice('투자계획 저장 완료 (' + id.slice(0,6) + '). 연결을 확인하지 못했습니다. ' +
              safeMessage(e) + ' 거래일지 탭을 다시 눌러 확인하고, 미연결이면 기존 계획 연결에서 선택하세요.');
          }
          return true;
        }
        $('tradeOwner').value = data.owner;
        $('tradeAccount').value = $('tradeMarket').value = $('tradeSearch').value = '';
        show('plans');
        notice('저장 완료');
        return true;
      } finally { op.finish(); }
    }});
  }
  $('tradeNewPlan').onclick = () => edit();
  tabs.forEach(tab => { tab.onclick = () => {
    if (mode !== tab.dataset.journal || (!importing() && (!revision || refreshNeeded) && !busy)) show(tab.dataset.journal);
  }; });
  panel.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.hasAttribute('data-journal-detail')) {
      const detail = button.closest('tr').nextElementSibling;
      if (detail?.id === button.getAttribute('aria-controls')) {
        detail.hidden = !detail.hidden;
        button.setAttribute('aria-expanded', String(!detail.hidden));
      }
      return;
    }
    const {edit:key,sortTrade,tradeDay,planFor} = button.dataset;
    if (planFor && mode === 'records') {
      const row = records.find(r => r.id === planFor);
      if (row && !row.plan_id) {
        const {owner,account_id,market,currency,code,name,sector,method} = row;
        edit({owner,account_id,market,currency,code,name,sector,method,status:'계획'},row);
      }
      return;
    }
    if (key) {
      const row = (mode === 'plans' ? plans : records).find(r => r.id === key);
      if (row) edit(row);
    }
    if (sortTrade) {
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
    if (el.dataset.method) { void changeMethod(el); return; }
    const bulk = el.id === 'tradeSelectAll' || el.id === 'tradeSelectAllMobile';
    if (bulk || el.dataset.tradeFill) {
      if (!importing() || busy || el.disabled) return;
      if (bulk) {
        selected.clear();
        if (el.checked) eligible.slice(0,limit).forEach(key => selected.add(key));
      } else {
        const key = el.dataset.tradeFill;
        if (el.checked && visible.has(key) && selected.size < limit) selected.add(key);
        else selected.delete(key);
      }
      notice(orderNotice);
      dismiss(); buttons(); return;
    }
    if (el === $('tradeAccount') && importing()) manualAccount = true;
    if (el === range) {
      $('tradeRangeFields').hidden = !range.checked;
      $('tradeDayFields').hidden = range.checked;
    }
    if (importing()) {
      invalidate();
      if (!fixture && [date,start,end,range,$('tradeMarket')].includes(el)) {
        clearOrders(); notice('');
      }
    }
    if (el === $('tradeOwner')) filters();
    render();
  }
  panel.addEventListener('change',filterChanged);
  $('tradeSearch').addEventListener('input',filterChanged);
  function reset() {
    if (fixture) return;
    const dialog = document.getElementById('journalEditor');
    if (dialog) { window.WealthDialogShell.close(dialog); dialog.replaceChildren(); }
    clearOrders(); revision = null; editorTicket = null; owners = []; accounts = []; records = []; plans = [];
    $('tradeSearch').value = '';
    $('tradeAccount').value = $('tradeOwner').value = '';
    $('tradeEvidence').textContent = '';
    show(mode);
  }
  window.addEventListener('wealth:view', () => {
    if (!fixture && !busy && !revision && !importing() && !panel.classList.contains('wealth-invest-hidden')) void load();
  });
  window.addEventListener('wealth:auth-session', reset);
  window.addEventListener('wealth:journal-owner-change', reset);
  if (fixture) {
    const today = date.value;
    const cents = (n,c) => c === 'USD' ? (n/100).toFixed(2) : String(n);
    orders = (fixture.wts || fixture.fills.map(([offset,time,owner,broker,account,market,currency,side,name,code,quantity,price]) => ({
      order_day:new Date(Date.parse(today)+offset*86400000).toISOString().slice(0,10),order_time:time,owner,account,
      market:market === '국내' ? 'kr':'us',currency,side:side === '매수' ? 'buy':'sell',name,code,quantity,amount:cents(quantity*price,currency)
    }))).map((r,i) => ({order_day:today,account:'예시 계좌',...r,account_alias:r.account || 'demo',selection_key:String(i),import_status:'review'}));
    owners = [...new Set(orders.map(r => r.owner).filter(Boolean))];
    if (demo) {
      revision = 1;
      plans = demo.plans;
      accounts = demo.accounts;
      records = orders = orders.map((r,i) => ({...r,...demo.rows[i],id:'example-'+i,
        average_price:cents(fixture.fills[i][11],r.currency),status_label:'전량 체결'}));
    }
    loaded = true;
  }
  show(mode);
})();
