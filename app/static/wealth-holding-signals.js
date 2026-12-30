/* Holding market signals: owns request state, cache, generation guards and presentation. */
(() => {
  'use strict';

  const holdingSignalLabels = {
  SMA20_BREAKDOWN:'20일선 이탈', SMA50_BREAKDOWN:'50일선 이탈', GOLDEN_CROSS:'골든크로스', DEAD_CROSS:'데드크로스',
  SMA20_RECOVERY:'20일선 재돌파', SMA50_RECOVERY:'50일선 재돌파', HIGH20:'20일 고점 돌파', LOW20:'20일 저점 이탈',
  RSI_RECOVERY:'RSI 30 회복', RSI_COOLING:'RSI 70 하향', MACD_UP:'MACD 상향 교차', MACD_DOWN:'MACD 하향 교차',
  DOUBLE_BOTTOM:'쌍바닥 저항 돌파', DOUBLE_TOP:'쌍봉 지지 이탈',
  TRIPLE_BOTTOM:'삼중 바닥 저항 돌파', TRIPLE_TOP:'삼중 천장 지지 이탈',
  INVERSE_HEAD_SHOULDERS:'역헤드앤숄더 돌파', HEAD_SHOULDERS:'헤드앤숄더 이탈',
  ASCENDING_TRIANGLE:'상승 삼각형 돌파', DESCENDING_TRIANGLE:'하락 삼각형 이탈',
  SYMMETRIC_TRIANGLE_UP:'대칭 삼각형 상단 돌파', SYMMETRIC_TRIANGLE_DOWN:'대칭 삼각형 하단 이탈',
  FALLING_WEDGE:'하락 쐐기 상단 돌파', RISING_WEDGE:'상승 쐐기 하단 이탈',
  BULL_FLAG:'상승 깃발형 돌파', BEAR_FLAG:'하락 깃발형 이탈',
  ROUNDING_BOTTOM:'원형 바닥 저항 돌파', ROUNDING_TOP:'원형 천장 지지 이탈',
  BOLL_UP:'볼린저 상단 돌파', BOLL_DOWN:'볼린저 하단 이탈',
  STOCH_UP:'스토캐스틱 상향 교차', STOCH_DOWN:'스토캐스틱 하향 교차',
  OBV_UP:'OBV 20일선 상향', OBV_DOWN:'OBV 20일선 하향',
  DMI_UP:'ADX 동반 +DI 상향', DMI_DOWN:'ADX 동반 -DI 상향'
};
const divergenceKeys = [];
for (const indicator of ['RSI','MACD','OBV']) {
  for (const [kind,label] of [['REG_BULL','일반 상승'],['REG_BEAR','일반 하락'],
    ['HIDDEN_BULL','히든 상승'],['HIDDEN_BEAR','히든 하락']]) {
    const key = indicator + '_' + kind;
    holdingSignalLabels[key] = label + ' ' + indicator + ' 다이버전스';
    divergenceKeys.push(key);
  }
}

  function create({ $, api, html, number, document, window, globalThis,
                    getDashboard, getRawDashboard, getCurrentOwner, getCurrentUserProfile,
                    currentWealthView }) {
let backtest;
window.addEventListener('wealth:signal-backtest-ready', renderHoldingSignals);
const holdingSignalState = {context: '', rows: [], generation: 0, pending: false, active: false, phase: 'idle', checkedAt: 0, cache: new Map(), requests: new Map()};
const buy = new Set(['GOLDEN_CROSS','SMA20_RECOVERY','SMA50_RECOVERY','HIGH20','RSI_RECOVERY','MACD_UP']);
const sell = new Set(['SMA20_BREAKDOWN','SMA50_BREAKDOWN','DEAD_CROSS','LOW20','RSI_COOLING','MACD_DOWN']);
for (const key of ['DOUBLE_BOTTOM','TRIPLE_BOTTOM','INVERSE_HEAD_SHOULDERS','ASCENDING_TRIANGLE',
  'SYMMETRIC_TRIANGLE_UP','FALLING_WEDGE','BULL_FLAG','ROUNDING_BOTTOM',
  'BOLL_UP','STOCH_UP','OBV_UP','DMI_UP']) buy.add(key);
for (const key of ['DOUBLE_TOP','TRIPLE_TOP','HEAD_SHOULDERS','DESCENDING_TRIANGLE',
  'SYMMETRIC_TRIANGLE_DOWN','RISING_WEDGE','BEAR_FLAG','ROUNDING_TOP',
  'BOLL_DOWN','STOCH_DOWN','OBV_DOWN','DMI_DOWN']) sell.add(key);
for (const key of divergenceKeys) (key.endsWith('BULL') ? buy : sell).add(key);
const signalSide = key => buy.has(key) ? 'buy' : sell.has(key) ? 'sell' : '';
const sideLabel = side => side === 'buy' ? '매수 관심' : '매도 관심';
const sideBadge = side => `<span class="holding-signal-badge signal-${side}">${sideLabel(side)}</span>`;
const sideBadges = events => ['buy','sell'].filter(side => events.some(key => signalSide(key) === side)).map(sideBadge).join(' ');
function scoreText(scores, side, detailed = false) {
  const score = scores?.[side];
  if (!score || !Number.isFinite(score.total)) return detailed ? '점수 자료 부족' : '';
  return detailed
    ? `${score.total}/100점 · 신호 ${score.trigger} + 추세 ${score.trend} + 거래량 ${score.volume} (직전 20일 평균 대비 ${score.volume_ratio}배)${score.volume_note ? ' · ' + score.volume_note : ''}`
    : `${score.total}점`;
}
function divergenceEvidence(key, item) {
  if (!item || ![item.price1,item.price2,item.indicator1,item.indicator2].every(Number.isFinite)) return '';
  const indicator = key.split('_')[0];
  const line = (path,a,b) => {
    const values = Array.isArray(path) && path.length > 1 && path.every(Number.isFinite) ? path : [a,b];
    const low = Math.min(...values), high = Math.max(...values);
    return values.map((v,i) => `${(12+120*i/(values.length-1)).toFixed(1)},${(high === low ? 20 : 32-24*(v-low)/(high-low)).toFixed(1)}`).join(' ');
  };
  const vol = n => Number.isFinite(n) ? n + '배' : '자료 부족';
  return `<div class="divergence-evidence">
    <strong>${html(item.first_date)} → ${html(item.second_date)} · 고저점 비교</strong>
    <div class="divergence-pair"><span>가격 ${number(item.price1,4)} → ${number(item.price2,4)}</span>
      <svg viewBox="0 0 144 40" aria-hidden="true"><polyline points="${line(item.price_path,item.price1,item.price2)}"/></svg></div>
    <div class="divergence-pair"><span>${indicator} ${number(item.indicator1,4)} → ${number(item.indicator2,4)}</span>
      <svg viewBox="0 0 144 40" aria-hidden="true"><polyline points="${line(item.indicator_path,item.indicator1,item.indicator2)}"/></svg></div>
    <small>거래량 비율 ${vol(item.volume1)} → ${vol(item.volume2)} · 상대 거래량 ${({lower:'감소',higher:'증가',similar:'비슷',unknown:'자료 부족'})[item.volume_change] || '자료 부족'} · 각 지점 3일 평균 / 직전 20일 평균</small>
  </div>`;
}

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
    const patterns = visibleEvents(Object.keys(trend.patterns || {})).map(code => holdingSignalLabels[code]).filter(Boolean);
    const patternText = !trend.pattern_status ? '패턴 확인 중' : trend.pattern_status === 'insufficient_data' ? '패턴 자료 부족' :
      patterns.length ? '패턴 ' + patterns.join(', ') : '확정 패턴 없음';
    return [label, trend.date, ...values, patternText].join(' · ');
  }).join(' / ');
}
function renderDiagnostics(rows) {
  const host = $('#holdingSignalDiagnostics');
  if (!host) return;
  const states = {mixed:'매수·매도 충돌', buy:'매수 관심', sell:'매도 관심', neutral:'방향 신호 없음'};
  const riskLevels = {high:'높음', medium:'보통', low:'낮음'};
  const outcomes = {maintained:'방향 유지', failed:'방향 실패', flat:'보합'};
  host.innerHTML = rows.filter(row => row.diagnostics && (!$('#technicalMarket').value || $('#technicalMarket').value === row.currency)).map(row => {
    const d = row.diagnostics, r = d.risk || {}, rel = d.relative || {};
    const buyCodes = visibleEvents(d.conflict?.buy || []), sellCodes = visibleEvents(d.conflict?.sell || []);
    const state = buyCodes.length && sellCodes.length ? 'mixed' : buyCodes.length ? 'buy' : sellCodes.length ? 'sell' : 'neutral';
    const relative = rel.status === 'ok' ? Object.entries(rel.values).map(([n,v]) =>
      n + '거래일 ' + (v.difference_pp > 0 ? '+' : '') + v.difference_pp + '%p').join(' · ') : '자료 없음';
    const history = (d.history || []).map(h => {
      const shown = visibleEvents(h.events);
      if (!shown.length) return '';
      const results = Object.entries(h.outcomes || {}).map(([n,v]) => {
        const opposite = v.opposite_signal_date && d.history.some(item =>
          item.date === v.opposite_signal_date && item.side !== h.side && visibleEvents(item.events).length);
        return
        n + '일 ' + outcomes[v.state] + ' (' + v.change_pct + '%)' +
        (opposite ? ' · 반대 신호 ' + v.opposite_signal_date : '');
      }).join(' / ');
      return '<li>' + html(h.date + ' · ' + sideLabel(h.side) + ' · ' +
        shown.map(k => holdingSignalLabels[k] || k).join(', ') + ' · ' + (results || '후속 관찰 중')) + '</li>';
    }).join('');
    return '<details class="holding-signals"><summary>' + html(row.name + ' · ' + (states[state] || '자료 없음')) +
      '</summary><p>' + html('매수 ' + buyCodes.map(k => holdingSignalLabels[k] || k).join(', ') +
      ' / 매도 ' + sellCodes.map(k => holdingSignalLabels[k] || k).join(', ')) + '</p><p>' +
      html(r.status === 'ok' ? 'ATR 14일 · 가격 대비 ' + r.atr_pct + '% · 변동성 ' + riskLevels[r.level] : 'ATR 자료 없음') +
      '</p><p>' + html('시장 대비 ' + (rel.label || '') + ' · ' + relative + (rel.status === 'ok' ? ' · 조정종가/가격지수 기준' : '')) +
      '</p><p>최근 31거래일 내 신호 이력 · 이후 종가 기준</p><ul>' + history + '</ul></details>';
  }).join('');
}
function renderSignalDetails(rows, phase) {
  renderDiagnostics(rows);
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
    const matchedEvents = [];
    const latestScores = {};
    const entries = history.slice(0, Number(period.value)).map(day => {
      const events = visibleEvents(day.events).filter(key => holdingSignalLabels[key] &&
        (!type.value || type.value === key) && (!direction.value || direction.value === signalSide(key)));
      if (!events.length) return '';
      matchedEvents.push(...events);
      for (const side of ['buy','sell']) {
        if (!latestScores[side] && events.some(key => signalSide(key) === side)) {
          latestScores[side] = {score:day.scores?.[side], date:day.date};
        }
      }
      const evidence = [['종가',day.close],['20일선',day.sma20],['50일선',day.sma50],['20일 고점',day.high20],
        ['20일 저점',day.low20],['직전 RSI',day.previous_rsi],['RSI',day.rsi],['MACD',day.macd],['신호선',day.signal],
        ['거래량 배수',day.volume_ratio]].filter(([,n]) => Number.isFinite(n)).map(([label,n]) => label + ' ' + number(n,4));
      for (const key of events) {
        const boundary = day.patterns?.[key]?.boundary;
        if (Number.isFinite(boundary)) evidence.push(holdingSignalLabels[key] + ' 기준선 ' + number(boundary,4));
      }
      for (const [key, label] of [['boll_upper','볼린저 상단'],['boll_lower','볼린저 하단'],
        ['stoch_k','%K'],['stoch_d','%D'],['obv','OBV'],['adx14','ADX'],
        ['plus_di','+DI'],['minus_di','-DI'],['atr14','ATR']]) {
        const value = day.indicators?.[key];
        if (Number.isFinite(value)) evidence.push(label + ' ' + number(value,4));
      }
      return `<div class="holding-signal-row"><strong>${html(day.date || '')}</strong>
        ${['buy','sell'].map(side => {
          const labels = events.filter(key => signalSide(key) === side).map(key => holdingSignalLabels[key]);
          return labels.length ? `<span>${sideBadge(side)} · ${labels.join(' · ')}</span><small>${html(scoreText(day.scores, side, true))}</small>` : '';
        }).join('')}${events.map(key => divergenceEvidence(key, day.divergences?.[key])).join('')}
        <small>${html(evidence.join(' · '))}</small></div>`;
    }).filter(Boolean);
    if (entries.length) cards.push(`<details class="holding-signals" data-code="${html(row.code)}">
      <summary>${html(row.name)} · ${html(row.code)} · ${html(row.currency || '')} · ${entries.length}일 ${['buy','sell'].filter(side => latestScores[side]).map(side => {
        const item = latestScores[side];
        const label = scoreText({[side]:item.score}, side);
        return `<span class="holding-signal-badge signal-${side}">${sideLabel(side)}${label ? ' · ' + html(label) : ''}${Number(period.value) > 1 ? ' · ' + html(item.date || '') : ''}</span>`;
      }).join(' ')}</summary>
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
  if ($('#signalBacktestSymbol')) {
    backtest ||= window.WealthHoldingBacktest.create({$, api, html, number, labels:holdingSignalLabels, getOwner:getCurrentOwner});
    backtest.update(rows);
  }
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
    const scores = row.signal_history?.[0]?.scores;
    button.textContent = [row.name, row.as_of, ...['buy','sell'].filter(side => events.some(key => signalSide(key) === side))
      .map(side => [sideLabel(side), scoreText(scores, side)].filter(Boolean).join(' ')),
      ...events.map(key => holdingSignalLabels[key])].filter(Boolean).join(' · ');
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
    const items = holdingSignalState.rows.map(({code, name, currency, status, events, as_of, close, signal_history, trends, source, diagnostics}) =>
      ({code, name, currency, status, events, as_of, close, signal_history, trends, source, diagnostics}));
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

  const groups = Object.freeze({
    indicators: ['BOLL_UP','BOLL_DOWN','STOCH_UP','STOCH_DOWN','OBV_UP','OBV_DOWN','DMI_UP','DMI_DOWN'],
    divergences: divergenceKeys,
    patterns: ['DOUBLE_BOTTOM','DOUBLE_TOP','TRIPLE_BOTTOM','TRIPLE_TOP','INVERSE_HEAD_SHOULDERS','HEAD_SHOULDERS',
      'ASCENDING_TRIANGLE','DESCENDING_TRIANGLE','SYMMETRIC_TRIANGLE_UP','SYMMETRIC_TRIANGLE_DOWN',
      'FALLING_WEDGE','RISING_WEDGE','BULL_FLAG','BEAR_FLAG','ROUNDING_BOTTOM','ROUNDING_TOP']
  });
  window.WealthHoldingSignals = Object.freeze({ create, labels: Object.freeze(holdingSignalLabels), groups });
})();
