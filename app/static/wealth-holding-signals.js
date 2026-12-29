/* Holding market signals: owns request state, cache, generation guards and presentation. */
(() => {
  'use strict';

  const holdingSignalLabels = {
  SMA20_BREAKDOWN:'20일선 이탈', SMA50_BREAKDOWN:'50일선 이탈', GOLDEN_CROSS:'골든크로스', DEAD_CROSS:'데드크로스',
  SMA20_RECOVERY:'20일선 재돌파', SMA50_RECOVERY:'50일선 재돌파', HIGH20:'20일 고점 돌파', LOW20:'20일 저점 이탈',
  RSI_RECOVERY:'RSI 30 회복', RSI_COOLING:'RSI 70 하향', MACD_UP:'MACD 상향 교차', MACD_DOWN:'MACD 하향 교차'
};

  function create({ $, api, html, number, document, window, globalThis,
                    getDashboard, getRawDashboard, getCurrentOwner, getCurrentUserProfile,
                    currentWealthView }) {
const holdingSignalState = {context: '', rows: [], generation: 0, pending: false, active: false, phase: 'idle', checkedAt: 0, cache: new Map(), requests: new Map()};
const buy = new Set(['GOLDEN_CROSS','SMA20_RECOVERY','SMA50_RECOVERY','HIGH20','RSI_RECOVERY','MACD_UP']);

let display = {};
window.addEventListener('wealth:signal-preferences', event => {
  display = event.detail;
  holdingSignalState.cache.clear();
  renderHoldingSignals();
});
const visibleEvents = events => events.filter(key => display[key] !== false);
window.addEventListener('wealth:auth-session', ({detail}) => {
  if (!detail?.authenticated) {
    holdingSignalState.generation++;
    holdingSignalState.cache.clear();
    holdingSignalState.requests.clear();
    Object.assign(holdingSignalState, {context:'', active:false, rows:[], pending:false, phase:'idle'});
    renderHoldingSignals();
  } else if ((currentWealthView() === 'home' && window.WealthWorkspaceRoute?.resolve().homeTab === 'markets')
          || detailsActive()) {
    const cached = window.WealthHomePreview?.read('signals', getCurrentOwner());
    if (cached?.items) {
      display = cached.display || {};
      Object.assign(holdingSignalState, {rows:cached.items, phase:'loading'});
      renderHoldingSignals();
    }
  }
});
const detailsActive = () => currentWealthView() === 'invest' && window.WealthInvestTabState?.current() === 'signals';
function openSignals(code) {
  $('#technicalRows').dataset.selectedCode = code || '';
  for (const id of ['technicalMarket','technicalDirection','technicalType']) {
    const control = document.getElementById(id);
    if (control) control.value = '';
  }
  if ($('#technicalPeriod')) $('#technicalPeriod').value = '1';
  document.querySelector('[data-invest="signals"]')?.click();
  window.location.hash = 'invest';
  renderHoldingSignals();
}
function trendSummary(trends) {
  const position = {above:'위', below:'아래', equal:'같음'};
  const slope = {up:'상승', down:'하락', flat:'보합'};
  return [['weekly','주봉','주'],['monthly','월봉','개월']].map(([key,label,unit]) => {
    const trend = trends?.[key];
    if (!trend) return label + ' 자료 부족';
    const values = Object.entries(trend.averages).map(([window,item]) =>
      `${window}${unit}선 ${position[item.position]}(${slope[item.slope]})`);
    return [label, trend.date, ...values].join(' · ');
  }).join(' / ');
}
function renderSignalDetails(rows, phase) {
  const target = $('#technicalRows');
  if (!target) return;
  const market = $('#technicalMarket'), direction = $('#technicalDirection'), type = $('#technicalType'), period = $('#technicalPeriod');
  if (type.options.length === 1) {
    for (const [key, label] of Object.entries(holdingSignalLabels)) type.add(new Option(label, key));
    for (const control of [market, direction, type, period]) {
      control.addEventListener('change', () => { target.dataset.selectedCode = ''; renderHoldingSignals(); });
    }
  }
  const cards = [];
  for (const row of rows) {
    if (market.value && row.currency !== market.value) continue;
    const history = row.signal_history || [{date:row.as_of, close:row.close, events:row.events || []}];
    const entries = history.slice(0, Number(period.value)).map(day => {
      const events = visibleEvents(day.events).filter(key => holdingSignalLabels[key] &&
        (!type.value || type.value === key) && (!direction.value || direction.value === (buy.has(key) ? 'buy' : 'sell')));
      if (!events.length) return '';
      const evidence = [['종가',day.close],['20일선',day.sma20],['50일선',day.sma50],['20일 고점',day.high20],
        ['20일 저점',day.low20],['직전 RSI',day.previous_rsi],['RSI',day.rsi],['MACD',day.macd],['신호선',day.signal],
        ['거래량 배수',day.volume_ratio]].filter(([,n]) => Number.isFinite(n)).map(([label,n]) => label + ' ' + number(n,4));
      return `<div class="holding-signal-row"><strong>${html(day.date || '')}</strong>
        ${['buy','sell'].map(side => {
          const labels = events.filter(key => buy.has(key) === (side === 'buy')).map(key => holdingSignalLabels[key]);
          return labels.length ? `<span>${side === 'buy' ? '매수 관심' : '매도 관심'} · ${labels.join(' · ')}</span>` : '';
        }).join('')}<small>${html(evidence.join(' · '))}</small></div>`;
    }).filter(Boolean);
    if (entries.length) cards.push(`<details class="holding-signals" data-code="${html(row.code)}">
      <summary>${html(row.name)} · ${html(row.code)} · ${html(row.currency || '')} · ${entries.length}일</summary>
      <p class="holding-signal-row">${html(trendSummary(row.trends))}</p>
      ${entries.join('')}<small>${html(row.source || '')}</small></details>`);
  }
  target.innerHTML = cards.join('');
  const missing = rows.filter(row => !['ok','insufficient_data'].includes(row.status)).length;
  $('#technicalStatus').textContent = phase === 'loading' ? '조회 중…' : phase === 'error' ? '자료 조회 불가' :
    `${cards.length}종목 · 최근 확정 종가 기준${missing ? ' · 자료 미확인 ' + missing + '종목' : ''}`;
  if (target.dataset.selectedCode) {
    const card = [...target.querySelectorAll('details')].find(node => node.dataset.code === target.dataset.selectedCode);
    if (card) {
      card.open = true;
      if (detailsActive()) card.scrollIntoView({block:'nearest'});
    }
  }
}
function holdingSignalsContext() {
  const source = getRawDashboard() || getDashboard();
  return JSON.stringify([getCurrentUserProfile()?.username, getCurrentOwner(), (source?.accounts || []).map(a => [a.id,a.owner,a.broker,a.name,a.account_type]),
    (source?.holdings || []).map(h => [h.id,h.account_id,h.owner,h.code,h.name,h.currency,h.market,h.quantity])]);
}
function holdingSignalsActive() {
  if (detailsActive()) return globalThis.WealthStartup?.canRead();
  return globalThis.WealthStartup?.canRead() && window.WealthWorkspaceRoute?.resolve().key === 'home' && window.WealthWorkspaceRoute.resolve().homeTab === 'markets'
    && currentWealthView() === 'home' && document.getElementById('homeTab-markets')?.getAttribute('aria-selected') === 'true';
}
function syncHoldingSignalsContext() {
  const context = holdingSignalsContext(), active = holdingSignalsActive();
  if (context !== holdingSignalState.context) {
    const target = $('#technicalRows');
    if (target) target.dataset.selectedCode = '';
  }
  if (context !== holdingSignalState.context || active !== holdingSignalState.active) {
    holdingSignalState.generation++;
    const cached = active ? window.WealthHomePreview?.read('signals', getCurrentOwner()) : null;
    if (cached?.items) display = cached.display || {};
    Object.assign(holdingSignalState, {context, active, rows: cached?.items || [], pending: false, phase: 'idle'});
    renderHoldingSignals();
  }
  if (active) void loadHoldingSignals();
}
function renderHoldingSignals() {
  const host = $('#holdingSignalsRows'), status = $('#holdingSignalsStatus');
  if (!host) return;
  const {rows, phase} = holdingSignalState;
  renderSignalDetails(rows, phase);
  const matches = rows.filter(row => visibleEvents(row.signal_history?.[0]?.events || row.events || []).length);
  const missing = rows.filter(row => !['ok','insufficient_data'].includes(row.status)).length;
  if (status) status.textContent = phase === 'loading' ? (rows.length ? '이전 신호 · 최신 정보 확인 중' : '신호 조회 중…') : phase === 'error' ? (rows.length ? '이전 신호 · 최신 정보 조회 실패' : '자료 조회 불가') :
    phase === 'ready' ? `최근 마감 신호 ${matches.length}종목${missing ? ' · 자료 미확인 ' + missing + '종목' : ''}` : '';
  host.replaceChildren();
  for (const row of matches.slice(0, 3)) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'button secondary holding-signal-row';
    const events = visibleEvents(row.signal_history?.[0]?.events || row.events || []);
    button.textContent = [row.name, row.as_of, ...events.map(key => holdingSignalLabels[key])].filter(Boolean).join(' · ');
    button.addEventListener('click', () => openSignals(row.code));
    host.append(button);
  }
  const all = document.createElement('button');
  all.type = 'button';
  all.className = 'button secondary compact';
  all.textContent = '전체 보기';
  all.addEventListener('click', () => openSignals(null));
  host.append(all);
}
async function loadHoldingSignals() {
  if (!holdingSignalsActive() || holdingSignalState.pending || !(getRawDashboard() || getDashboard())) return;
  const owner = getCurrentOwner(), context = holdingSignalState.context;
  const cached = holdingSignalState.cache.get(context);
  if (holdingSignalState.phase === 'ready' && cached && Date.now() - cached.at < 900000) return;
  if (holdingSignalState.phase === 'error' && Date.now() - holdingSignalState.checkedAt < 30000) return;
  const generation = ++holdingSignalState.generation;
  Object.assign(holdingSignalState, {pending: true, phase: 'loading'});
  renderHoldingSignals();
  try {
    let response;
    if (cached && Date.now() - cached.at < 900000) {
      response = cached.value;
    } else {
      let pending = holdingSignalState.requests.get(context);
      if (!pending) {
        pending = api(`/api/holdings/signals?owner=${encodeURIComponent(owner)}`).then(value => {
          holdingSignalState.cache.set(context, {value, at: Date.now()});
          while (holdingSignalState.cache.size > 8) holdingSignalState.cache.delete(holdingSignalState.cache.keys().next().value);
          return value;
        }).finally(() => {
          if (holdingSignalState.requests.get(context) === pending) holdingSignalState.requests.delete(context);
        });
        holdingSignalState.requests.set(context, pending);
      }
      response = await pending;
    }
    if (generation !== holdingSignalState.generation || context !== holdingSignalsContext() || !holdingSignalsActive()) return;
    if (response.items?.length && response.items.every(row => !['ok','insufficient_data'].includes(row.status))
        && holdingSignalState.rows.length) {
      holdingSignalState.phase = 'error';
      holdingSignalState.checkedAt = Date.now();
      return;
    }
    display = response.display || {};
    Object.assign(holdingSignalState, {rows: response.items || [], phase: 'ready'});
    const items = holdingSignalState.rows.map(({code, name, currency, status, events, as_of, close, signal_history, trends, source}) =>
      ({code, name, currency, status, events, as_of, close, signal_history, trends, source}));
    if (!items.length || items.some(row => ['ok','insufficient_data'].includes(row.status))) {
      window.WealthHomePreview?.write('signals', owner, {items, display});
    }
  } catch (_) {
    if (generation === holdingSignalState.generation && context === holdingSignalsContext() && holdingSignalsActive()) {
      holdingSignalState.phase = 'error';
      holdingSignalState.checkedAt = Date.now();
    }
  } finally {
    if (generation === holdingSignalState.generation) {
      holdingSignalState.pending = false;
      renderHoldingSignals();
    }
  }
}

    // State is the original object, not a second cache or snapshot.
    return Object.freeze({ syncHoldingSignalsContext, loadHoldingSignals, state: holdingSignalState });
  }

  window.WealthHoldingSignals = Object.freeze({ create, labels: Object.freeze(holdingSignalLabels) });
})();
