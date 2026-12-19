(() => {
  'use strict';
  const panel = document.getElementById('tradeJournalPanel');
  if (!panel) return;
  const $ = id => panel.querySelector('#' + id);
  const view = window.WealthTradeJournalView;
  const feedback = window.WealthOperationFeedback;
  const { createTextMatcher, formatRecordCount } = window.WealthFormat;
  const ui = window.WealthBrokerUI.create({document, html:window.WealthFormat.escapeHtml});
  const fixture = JSON.parse(document.head.querySelector('#tradePreviewData[type="application/json"]')?.textContent || 'null');
  const date = $('tradeDate'), range = $('tradeRange'), start = $('tradeStart'), end = $('tradeEnd');
  const defaults = window.WealthDateHelper.getKstDateRange(30);
  if (!date.value) date.value = defaults.toDate;
  ui.applyDefaultDateRange(start,end,defaults);
  $('tradeRangeFields').hidden = !range.checked;
  $('tradeDayFields').hidden = range.checked;
  const bounds = () => range.checked ? [start.value,end.value] : [date.value,date.value];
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
    updatePicks();
    $('tradePlans').disabled = busy || !revision || refreshNeeded;
    $('tradeReload').disabled = busy;
    panel.querySelectorAll('#tradeDayFields button,#tradeDayFields input,#tradeRangeFields input,#tradeRange').forEach(el => {
      el.disabled = committing;
    });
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
          if ([401,403].includes(response.status)) { records = []; plans = []; accounts = []; owners = []; revision = null; }
          filters(); render();
        }
        throw new Error(label(code));
      }
      return result;
    }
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
  // Add exact decimal strings at a common scale within each currency.
  function exactAmounts(values,currency) {
    if (values.some(v => typeof v !== 'string' || !/^\d{1,40}(?:\.\d{1,36})?$/.test(v))) return null;
    const parts = values.map(v => v.split('.'));
    const scale = parts.reduce((n,[,fraction='']) => Math.max(n,fraction.length),0);
    const units = parts.map(([whole,fraction='']) => BigInt(whole + fraction.padEnd(scale,'0')));
    const format = value => {
      const digits = value.toString().padStart(scale+1,'0');
      return view.money(scale ? digits.slice(0,-scale) + '.' + digits.slice(-scale) : digits,currency);
    };
    const whole = value => (value + 10n ** BigInt(scale) / 2n) / (10n ** BigInt(scale));
    const fixed = (value, places) => {
      const shift = scale - places;
      const rounded = shift > 0 ? (value + 10n ** BigInt(shift) / 2n) / 10n ** BigInt(shift) :
        value * 10n ** BigInt(-shift);
      const digits = rounded.toString().padStart(places+1,'0');
      return places ? digits.slice(0,-places) + '.' + digits.slice(-places) : digits;
    };
    return {units,total:units.reduce((a,b) => a+b,0n),format,whole,fixed};
  }

  // Keep decimal multiplication exact until the displayed KRW amount is rounded.
  function krwAmount(amount,rate) {
    const decimal = value => {
      const s = String(value ?? '');
      if (!/^\d{1,20}(?:\.\d{1,18})?$/.test(s)) return null;
      const [a,b=''] = s.split('.');
      return [BigInt(a+b),b.length];
    };
    const a = decimal(amount), b = decimal(rate);
    if (!a || !b || b[0] <= 0n) return null;
    const scale = a[1]+b[1], digits = (a[0]*b[0]).toString().padStart(scale+1,'0');
    return scale ? digits.slice(0,-scale)+'.'+digits.slice(-scale) : digits;
  }
  function tradeKrwAmount(row) {
    if (row.currency === 'KRW') return row.amount;
    return row.currency === 'USD' ? krwAmount(row.amount,row.display_fx_rate) : null;
  }
  function tradeBreakdown(rows) {
    const root = $('tradeDonuts');
    window.WealthDonutChart.dispose(root);
    root.replaceChildren();
    $('tradeBuys').hidden = true;
    // render() already filters the records by the selected date or range,
    // family, account, market, direction and search. Use that same population.
    const trades = rows.filter(r => ['buy','sell'].includes(r.side));
    if (!trades.length) return;
    let missingRate = false;
    for (const [side,title] of [['buy','매수'],['sell','매도']]) {
      const sideRows = trades.filter(r => r.side === side);
      if (!sideRows.length) continue;
      const converted = sideRows.map(tradeKrwAmount);
      // Never silently drop an unconvertible trade from a combined chart.
      if (converted.some(v => !v) || !exactAmounts(converted,'KRW')) {
        missingRate = true;
        continue;
      }
      const currency = 'KRW', group = sideRows;
      const sum = exactAmounts(converted,currency);
      if (!sum?.total) continue;
      const section = document.createElement('section');
      const heading = document.createElement('h4');
      heading.textContent = title + ' 비중';
      section.append(heading);
      root.append(section);
      const stocks = new Map();
      group.forEach((r,i) => {
        const sector = String(r.sector || '').replace(/\s*\((?:보유종목|분류|계획)\)\s*$/, '').trim() || '미확인';
        const key = chartGroup === 'sector' ? sector : r.market + ':' + r.code;
        if (!stocks.has(key)) stocks.set(key,{name:chartGroup === 'sector' ? sector : r.name || (r.market === 'us' ? r.code : '') || '종목명 미확인',
          code:chartGroup === 'sector' ? '' : r.code,key,value:0n});
        stocks.get(key).value += sum.units[i];
      });
      const items = [...stocks.values()].filter(r => r.value > 0n).sort((a,b) =>
        a.value === b.value ? a.key.localeCompare(b.key) : a.value > b.value ? -1 : 1);
      const won = value => view.money(sum.whole(value).toString(),currency);
      view.buyChart(section,currency,items.map(r => ({...r,amount:won(r.value),
        percent:Number((r.value * 100000000n + sum.total/2n) / sum.total)/1000000})),won(sum.total),chartGroup,title);
    }
    if (missingRate) {
      const warning = document.createElement('p');
      warning.textContent = '환율 또는 거래금액을 확인할 수 없어 해당 비중을 표시하지 못했습니다.';
      root.append(warning);
    }
    $('tradeBuys').hidden = false;
    panel.querySelectorAll('[data-trade-chart-group]').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.tradeChartGroup === chartGroup));
    });
    if (!root.children.length) root.textContent = '거래금액 확인 필요';
  }

  function amountSummary(group) {
    if (!group.length) return {won:'—',usd:''};
    const converted = group.map(tradeKrwAmount);
    const total = converted.every(v => v != null) ? exactAmounts(converted,'KRW') : null;
    const dollars = group.filter(r => r.currency === 'USD').map(r => r.amount);
    const usd = dollars.length ? exactAmounts(dollars,'USD') : null;
    const won = total ? new Intl.NumberFormat('ko-KR',{style:'currency',currency:'KRW',
      maximumFractionDigits:0}).format(total.whole(total.total)) : '원화 환산 미확인';
    const dollarText = usd ? '$' + usd.fixed(usd.total,2).replace(/\B(?=(\d{3})+(?!\d))/g,',') :
      dollars.length ? 'USD 금액 미확인' : '';
    return {won,usd:dollarText};
  }
  function showAmount(primary, secondary, group) {
    const summary = amountSummary(group);
    primary.textContent = summary.won;
    secondary.textContent = summary.usd ? summary.usd + ' · 해외 거래분' : '';
    secondary.hidden = !summary.usd;
  }
  async function resolveVisibleFx() {
    if (fixture || fxController || busy || !revision || panel.classList.contains('wealth-invest-hidden')) return;
    const session = window.WealthAuthSession.capture();
    if (!session) return;
    const controller = fxController = new AbortController(), version = serial;
    try {
      while (version === serial && window.WealthAuthSession.isCurrent(session) &&
             !panel.classList.contains('wealth-invest-hidden')) {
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
        if (changed) render();
      }
    } catch (_) {
      // The daily cached rate remains available when Toss cannot be reached.
    } finally {
      if (fxController === controller) fxController = null;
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
      (from && to && r.order_day >= from && r.order_day <= to) &&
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
    tradeBreakdown(ready ? rows : []);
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
      from && to && from <= to ? '주문일(KST) ' + from + (to === from ? '' : ' ~ ' + to) : '조회 날짜를 확인하세요.';
    tableSize?.disconnect();
    const out = $('tradeResults');
    if (!ready || !rows.length) feedback.renderEmpty(out,ready ? '현재 조건에 표시할 거래가 없습니다.' : '저장 목록을 확인해 주세요.');
    else view.render(out,rows,plans,sort,direction);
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
    const [p,r] = await Promise.all(['plans','records'].map(k => op.request(base+k)));
    if (!op.current()) throw new Error(label('DENIED'));
    if (p.revision !== r.revision || JSON.stringify(p.accounts) !== JSON.stringify(r.accounts) || JSON.stringify(p.owners) !== JSON.stringify(r.owners)) throw new Error(label('CONFLICT'));
    picked.clear();
    revision = p.revision; editorTicket = p.editor; refreshNeeded = false;
    plans = p.items; records = r.items; accounts = p.accounts; owners = p.owners;
  }

  function showSchedule(state) {
    autoState = state;
    const {enabled,kr,us,pre_sync=true} = state?.schedule || {enabled:true,kr:'20:50',us:'10:00'};
    $('tradeAutoEnabled').checked = enabled;
    $('tradeKrTime').textContent = '국내 · ' + kr + (pre_sync ? ' 계좌 동기화 완료 후' : ' 거래 조회');
    $('tradeUsTime').value = us;
    $('tradeSync').hidden = false;
    const summary = [state || fixture ? enabled ? '자동 기록 켜짐' : '자동 기록 꺼짐' : '자동 기록 설정'];
    const warnings = [];
    const reviewCounts = [];
    for (const [market,title] of [['kr','국내'],['us','해외']]) {
      const automatic = state?.markets?.[market];
      if (automatic?.last_success) summary.push(title + ' ' + automatic.last_success.slice(0,16).replace('T',' '));
      for (const run of [automatic,state?.manual_markets?.[market]]) {
        if (!run) continue;
        const requested = run.range;
        const heading = title + (requested ? ' ' + periodText(requested) : '');
        if (run.status === 'FAILED') {
          const saved = (run.counts?.new || 0) + (run.counts?.update || 0);
          warnings.push(heading + ' ' + (saved ? saved + '건 반영 후 중단 · ' : '') +
            label(run.error || 'JOURNAL_REVIEW_REQUIRED'));
          if (run.counts?.review) reviewCounts.push([market,heading,run.counts.review,requested]);
        }
        if (run.status === 'RUNNING') warnings.push(heading + ' 동기화 중');
      }
    }
    if (summary.length > 1) summary.splice(1,0,'마지막 성공(KST)');
    $('tradeAutoStatus').textContent = summary.join(' · ');
    $('tradeAutoResult').textContent = warnings.join(' ');
    const links = $('tradeReviewLinks');
    links.replaceChildren();
    for (const [market,title,count,requested] of reviewCounts) {
      const button = document.createElement('button');
      button.type = 'button'; button.className = 'button text compact wealth-ui-button';
      button.dataset.reviewMarket = market; button.textContent = title + ' 확인 필요 ' + count + '건';
      button.onclick = () => openReview(market,title,requested);
      links.append(button);
    }
    $('tradeRebind').hidden = !state?.rebind_required;
    $('tradeRebindHint').textContent = enabled ? '자동 기록을 끄고 설정을 저장한 뒤 진행하세요.' : '계좌와 가족 귀속이 정확한지 확인한 뒤 진행하세요.';
  }

  function openReview(market,title,requested) {
    if (busy || family() !== '모두' || (!fixture && (!editorTicket || refreshNeeded))) return;
    view.reviewDialog(title,{preview:!!fixture, async load() {
      if (fixture) return demo.review[market];
      const op = begin();
      if (!op) return;
      try {
        return await op.request(base+'review',{editor:editorTicket,market,...requested});
      } catch (error) {
        if (op.current()) throw new Error(safeMessage(error));
      } finally { op.finish(); }
    }, async saveValues(tickets) {
      if (fixture || busy || family() !== '모두' || refreshNeeded) return false;
      const op = begin();
      if (!op) return false;
      committing = true;
      buttons();
      try {
        const result = await op.request(base+'review/confirm',{tickets});
        if (!op.current()) return false;
        if (!result.persisted || result.ids?.length !== tickets.length) throw new Error(label('WRITE_UNVERIFIED'));
        refreshNeeded = true;
        await refreshJournal(op);
        if (!op.current()) return false;
        if (!result.ids.every(id => records.some(row => row.id === id))) throw new Error(label('WRITE_UNVERIFIED'));
        filters(); render();
        notice('확인한 거래 ' + result.ids.length + '건 저장 완료 · 확인 필요 건수는 다음 동기화 후 갱신됩니다.');
        return true;
      } catch (error) {
        if (op.current()) {
          // A write may have succeeded before the response was interrupted.
          try { await refreshJournal(op); filters(); render(); }
          catch { refreshNeeded = true; }
          if (op.current()) throw new Error(safeMessage(error));
        }
        return false;
      } finally {
        if (op.current()) committing = false;
        op.finish();
      }
    }, retry:() => syncJournal(false,requested)});
  }

  async function fetchSchedule(op) {
    try {
      const result = await op.request(base+'sync');
      if (op.current()) showSchedule(result);
    } catch {
      if (op.current()) {
        showSchedule(null);
        $('tradeAutoResult').textContent = '자동 기록 설정을 불러오지 못했습니다.';
      }
    }
  }

  async function syncJournal(configure,requested) {
    if (fixture || busy || !autoState || !editorTicket || refreshNeeded || family() !== '모두') return;
    const enabled = $('tradeAutoEnabled').checked;
    const us = $('tradeUsTime').value;
    if (configure && !us) return notice('해외 실행 시각을 입력하세요.');
    if (requested && (!requested.from_date || !requested.to_date || requested.from_date > requested.to_date ||
        requested.to_date > window.WealthDateHelper.getKstIsoDate())) return notice('조회 기간은 오늘까지의 주문일로 선택하세요.');
    if (configure && enabled && !autoState.schedule.enabled &&
        !window.confirm('예약 실행과 계좌 동기화 시 모든 연결 가족의 최근 7일과 저장된 기준일로 확인되는 미동기화 기간의 토스 주문을 자동으로 저장할까요? 매매일지에서 삭제한 주문은 제외를 해제하기 전까지 다시 가져오지 않습니다.')) return;
    const op = begin();
    if (!op) return;
    committing = true;
    buttons();
    let outcome = '';
    notice(configure ? '설정 저장 중…' : (requested ? periodText(requested) + ' · ' : '') + '국내·해외 주문 확인 중…');
    try {
      const result = await op.request(base+'sync',configure ? {editor:editorTicket,enabled,us} :
        {editor:editorTicket,...requested},configure ? 'PATCH' : 'POST');
      if (!op.current()) return;
      showSchedule(result);
      $('tradeAuto').querySelector('details').open = false;
      outcome = configure ? '자동 기록 설정 저장 완료' : (requested ? periodText(requested) + ' · ' : '') + ['kr','us'].map((market,i) => {
        const run = result.sync_result?.[market] || (requested ? result.manual_markets?.[market] : result.markets?.[market]);
        return (i ? '해외 ' : '국내 ') + (run?.status === 'SUCCESS' ?
          '신규 ' + run.counts.new + '건 · 갱신 ' + run.counts.update + '건 · 기존 ' + (run.counts.saved || 0) + '건 · 제외 ' + (run.counts.excluded || 0) + '건' : '확인 필요');
      }).join(' / ');
      notice(outcome);
    } catch (e) {
      if (op.current()) {
        outcome = safeMessage(e); notice(outcome);
        await fetchSchedule(op);
      }
    } finally {
      if (!configure && op.current()) {
        try { await refreshJournal(op); filters(); render(); }
        catch { if (op.current()) { refreshNeeded = true; outcome = '동기화 후 목록 재조회 실패 · 다시 조회하세요.'; notice(outcome); } }
      }
      if (op.current()) committing = false;
      op.finish();
    }
    return op.current() ? outcome : '';
  }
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
  async function manageRemoval(manage, rows) {
    if (busy || !revision || refreshNeeded || (fixture && !demo)) return;
    const expected = revision, owner = family(), ticket = editorTicket;
    if (manage && fixture) {
      rows = records.slice(0,2).map(r => ({...r,code:'EXAMPLE',excluded_at:'2026-12-17T01:00:00Z'}));
    } else if (manage) {
      const op = begin();
      if (!op) return;
      notice('제외 거래 조회 중…');
      try {
        const data = await op.request(base+'exclusions');
        if (!op.current()) return;
        if (data.revision !== expected) throw new Error(label('CONFLICT'));
        rows = data.items.filter(r => (owner === '모두' || owner === r.owner) &&
          (!$('tradeAccount').value || $('tradeAccount').value === r.account_id));
        notice('');
      } catch (error) {
        if (op.current()) notice(safeMessage(error));
        return;
      } finally { op.finish(); }
    }
    if (!manage && !rows.length) return;
    view.removalDialog(rows,manage,async items => {
      if (fixture || busy) return;
      const shown = new Set(visible);
      if (expected !== revision || owner !== family() || ticket !== editorTicket || refreshNeeded ||
          (!manage && items.some(r => !shown.has(r)))) return notice(label('CONFLICT'));
      const op = begin();
      if (!op) return;
      const ids = items.map(r => r.id);
      const payload = {editor:ticket,journal_revision:expected};
      committing = true;
      notice(manage ? '제외 해제 중…' : '삭제 및 제외 등록 중…');
      try {
        const result = ids.length === 1 ?
          await op.request(base+(manage ? 'exclusions/' : 'records/')+encodeURIComponent(ids[0]),payload,'DELETE') :
          await op.request(base+'records/batch-delete',{...payload,ids});
        if (!op.current()) return;
        if (!result.persisted || result.revision !== expected+1 || JSON.stringify(result.ids) !== JSON.stringify(ids))
          throw new Error(label('WRITE_UNVERIFIED'));
        await refreshJournal(op);
        if (!op.current()) return;
        filters(); render();
        if (revision !== result.revision || (!manage && records.some(r => ids.includes(r.id))))
          throw new Error(label('CONFLICT'));
        notice(manage ? '제외를 해제했습니다. 다음 동기화부터 다시 가져올 수 있습니다.' :
          ids.length + '건을 삭제하고 가져오기에서 제외했습니다.');
      } catch (error) {
        if (op.current()) {
          refreshNeeded = true;
          notice(safeMessage(error) + ' 새로고침으로 저장 결과를 확인하세요.');
        }
      } finally {
        if (op.current()) committing = false;
        op.finish();
      }
    },!!fixture);
  }
  $('tradeDelete').onclick = () => manageRemoval(false,visible.filter(r => picked.has(r.id)));
  $('tradeExcluded').onclick = () => manageRemoval(true);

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
    if (!row) return;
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
        notice(safeMessage(e) + ' 새로고침을 눌러 저장 상태를 확인하세요.');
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

  function edit(row = {}, {target, linkOnly, chosen, holding, plan = !row.id} = {}) {
    if ((fixture && !demo) || busy || !revision) return;
    if (holding && !view.compatible(row,holding)) return;
    if (holding && row.id && row.account_id === null) {
      if (window.confirm('이 계획을 선택한 계좌에 연결할까요? 다음 화면에서 저장하면 적용됩니다. 취소하면 기존 계획을 엽니다.'))
        row = {...row,account_id:holding.account_id};
      else holding = null;
    }
    if (!plan && row.plan_id && !plans.some(p => p.id === row.plan_id && view.compatible(p,row)))
      return notice('연결된 계획을 확인할 수 없습니다. 목록을 다시 조회하세요.');
    const expected = revision, editor = editorTicket;
    const permitted = owners.filter(v => family() === '모두' || family() === v);
    const preselected = family() !== '모두' ? family() : (permitted.length === 1 ? permitted[0] : '');
    view.editor({plan,row,linkOnly,chosen,linked:target ? 'trade' : holding ? 'holding' : null,accounts,owners:permitted,preselected,plans,previewOnly:!!fixture,async save(data) {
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
              safeMessage(e) + ' 새로고침을 눌러 확인하고, 미연결이면 기존 계획 연결에서 선택하세요.');
          }
          return true;
        }
        try {
          await refreshJournal(op);
          if (!op.current()) return false;
          if (revision !== result.revision || !plans.some(p => p.id === result.ids[0])) throw new Error(label('CONFLICT'));
          filters(); render();
          notice('투자계획 저장 및 재조회 완료');
        } catch {
          if (op.current()) {
            refreshNeeded = true;
            notice('계획은 저장됐지만 재조회하지 못했습니다. 다시 작성하지 말고 새로고침하세요.');
          }
        }
        return true;
      } finally { op.finish(); }
    }});
  }
  function holdingTargets(items) {
    const choices = new Map();
    for (const h of items) {
      const account = accounts.find(a => a.id === h.account_id);
      if (!account || (family() !== '모두' && account.owner !== family()) ||
          (h.owner && h.owner !== account.owner)) continue;
      const market = ['KRX','KR'].includes(h.market) && h.currency === 'KRW' ? 'kr' :
        ['US','TOSS_US','NAS','NYS','AMX'].includes(h.market) && h.currency === 'USD' ? 'us' : null;
      if (!market || !(market === 'kr' ? /^[0-9A-Z]{6}$/ : /^[A-Z][A-Z0-9.-]{0,19}$/).test(h.code || '')) continue;
      choices.set(account.id,{owner:account.owner,account:account.label,account_id:account.id,
        market,currency:h.currency,code:h.code,name:h.name,sector:h.sector || '',method:'unknown',status:'보유'});
    }
    return [...choices.values()];
  }

  async function managePlans(items, report = notice) {
    if (busy || document.querySelector('#journalEditor[open],#journalPicker[open],#journalRemoval[open],#journalReview[open]')) return;
    const version = scopeVersion;
    if (!(await load()) || !revision) {
      if (scopeVersion === version) report('투자계획을 불러오지 못했습니다.');
      return;
    }
    if (version !== scopeVersion) return;
    const targets = items ? holdingTargets(items) : null;
    if (targets && !targets.length) return report('가족·계좌·종목 정보를 확인할 수 없습니다.');
    const allowed = row => family() === '모두' || row.owner === family();
    view.planPicker(targets,plans.filter(allowed),records.filter(allowed),(holding,p,r) => {
      if (version !== scopeVersion || (holding && p && !view.compatible(p,holding))) return;
      if (r) {
        if (p && view.compatible(p,r) && (!holding || r.account_id === holding.account_id))
          edit(r,{linkOnly:true,chosen:p.id});
        return;
      }
      edit(p || holding || {},{plan:true,holding});
    });
  }
  $('tradePlans').onclick = () => managePlans();

  async function afterAccounts(brokers, version) {
    if (fixture || scopeVersion !== version || family() !== '모두') return '전체 가족 범위에서 동기화하세요.';
    if (busy || document.querySelector('#journalEditor[open],#journalPicker[open],#journalRemoval[open],#journalReview[open]')) return '작업 중이라 건너뛰었습니다.';
    const toss = brokers?.filter(b => b.broker === '토스증권') || [];
    const op = begin();
    if (!op) return '';
    try {
      const state = await op.request(base+'sync');
      if (!op.current()) return '';
      showSchedule(state);
      if (!state.schedule.enabled) return '자동 기록 꺼짐';
      const t = toss[0];
      if (toss.length !== 1 || !['SUCCESS','CONFIRMED_EMPTY'].includes(t.status) ||
          t.holdings_valid !== true || t.cash_valid !== true || t.data_preserved !== false ||
          t.failure_reason) return '토스 계좌 동기화 미확인 · 자동 기록 보류';
      await refreshJournal(op);
      if (!op.current()) return '';
    } finally { op.finish(); }
    if (!op.current() || scopeVersion !== version) return '';
    return syncJournal(false);
  }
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
    if (el === range) {
      $('tradeRangeFields').hidden = !range.checked;
      $('tradeDayFields').hidden = range.checked;
    }
    picked.clear();
    render();
  }
  panel.addEventListener('change',filterChanged);
  $('tradeSearch').addEventListener('input',filterChanged);
  panel.querySelectorAll('[data-trade-chart-group]').forEach(button => button.onclick = () => {
    if (chartGroup === button.dataset.tradeChartGroup) return;
    chartGroup = button.dataset.tradeChartGroup;
    render();
  });
  window.addEventListener('wealth:colors', () => {
    if (!$('tradeBuys').hidden) render();
  });
  window.addEventListener('wealth:portfolio', () => {
    if (revision) render();
  });
  // Holdings can be edited in another investment tab. Re-read the journal's
  // current sector projection on return, without rewriting financial records.
  document.querySelector('.wealth-invest-tabs [data-invest="trades"]')?.addEventListener('click', () => {
    if (!fixture) void load();
  });
  window.addEventListener('focus', () => {
    if (!fixture && window.WealthInvestTabState?.current() === 'trades' &&
        !panel.classList.contains('wealth-invest-hidden')) void load();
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
    showSchedule(null);
    revision = null; editorTicket = null; owners = []; accounts = []; records = []; plans = [];
    $('tradeSearch').value = '';
    $('tradeAccount').value = '';
    notice(''); filters(); render();
    if (!panel.classList.contains('wealth-invest-hidden')) void load();
  }
  window.addEventListener('wealth:view', ({detail}) => {
    if (detail === 'invest' && !fixture && !busy && !panel.classList.contains('wealth-invest-hidden') &&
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
  // Read the same authorized journal records for the portfolio summary.
  const todayAmounts = ['Buy','Sell'].map(side => ({
    side:side.toLowerCase(), amount:document.getElementById('portfolioToday' + side),
    count:document.getElementById('portfolioToday' + side + 'Count')
  }));
  let todayRequest = 0;
  let todayRows = null;
  function portfolioVisible() {
    return document.documentElement.dataset.wealthInvestTab === 'overview' &&
      !document.querySelector('[data-wealth-page="invest"]')?.hidden;
  }
  function todayStatus(message) {
    todayAmounts.forEach(({amount,count}) => {
      if (amount) amount.textContent = message;
      if (count) count.textContent = '';
    });
  }
  function renderToday(rows) {
    const today = window.WealthDateHelper.getKstIsoDate();
    const items = rows.filter(r => r.order_day === today && (family() === '모두' || r.owner === family()));
    todayAmounts.forEach(({side,amount,count}) => {
      if (!amount || !count) return;
      const trades = items.filter(r => r.side === side);
      const summary = amountSummary(trades);
      amount.replaceChildren();
      const won = document.createElement('span');
      won.textContent = summary.won;
      amount.append(won);
      if (summary.usd) {
        const usd = document.createElement('span');
        usd.className = 'portfolio-today-usd';
        usd.textContent = summary.usd + ' · 해외 거래분';
        amount.append(usd);
      }
      count.textContent = trades.length + '건';
    });
  }
  async function loadPortfolioToday() {
    if (!todayAmounts[0].amount || !portfolioVisible()) return;
    const id = ++todayRequest, owner = family();
    if (fixture) { if (demo) { todayRows = records; renderToday(records); } return; }
    const session = window.WealthAuthSession?.capture();
    if (!session) return;
    todayStatus('조회 중…');
    try {
      const response = await fetch(base + 'records',{cache:'no-store',signal:session.signal});
      if (!response.ok) throw new Error();
      const data = await response.json();
      if (id !== todayRequest || owner !== family() || !window.WealthAuthSession.isCurrent(session)) return;
      if (!Array.isArray(data.items)) throw new Error();
      todayRows = data.items;
      renderToday(todayRows);
    } catch (_) {
      if (id === todayRequest && owner === family() && window.WealthAuthSession.isCurrent(session))
        todayStatus('조회 실패');
    }
  }
  function clearPortfolioToday() {
    todayRequest++;
    todayRows = null;
    todayStatus('—');
    void loadPortfolioToday();
  }
  window.addEventListener('wealth:auth-session', clearPortfolioToday);
  window.addEventListener('wealth:journal-owner-change', clearPortfolioToday);
  window.addEventListener('wealth:portfolio', () => {
    if (todayRows && portfolioVisible()) renderToday(todayRows);
  });
  window.addEventListener('wealth:view', ({detail}) => { if (detail === 'invest') void loadPortfolioToday(); });
  filters(); render();
  if (!fixture && !panel.classList.contains('wealth-invest-hidden')) void load();
  void loadPortfolioToday();
})();
