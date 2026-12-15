/* Read-only journal. Only the isolated preview server supplies mock entries. */
(() => {
  'use strict';

  const panel = document.getElementById('tradeJournalPanel');
  if (!panel) return;
  const $ = id => panel.querySelector('#' + id);
  const { escapeHtml, createTextMatcher, formatRecordCount } = window.WealthFormat;
  const today = window.WealthDateHelper.getKstIsoDate();
  const shiftDay = (date, days) => {
    const utc = new Date(date + 'T00:00:00Z');
    utc.setUTCDate(utc.getUTCDate() + days);
    return utc.toISOString().slice(0, 10);
  };
  // Prices and amounts are integer minor units, including USD cents.
  const fixture = JSON.parse(document.head.querySelector('script#tradePreviewData[type="application/json"]')?.textContent || 'null');
  const previewOnly = Boolean(fixture?.fills);
  let entries = (fixture?.fills || []).map(([offset, time, owner, broker, account, market, currency, side, name, code, quantity, price, order, fill]) => ({
    day: shiftDay(today, offset), time, owner, broker, account, market, currency, side, name, code, quantity, price, order, fill,
    amount: quantity * price,
    marketDay: market === '국내' ? shiftDay(today, offset) : null,
  }));
  const currencyFormat = Object.fromEntries(['KRW', 'USD'].map(currency => [currency,
    new Intl.NumberFormat('ko-KR', { maximumFractionDigits: currency === 'USD' ? 2 : 0, minimumFractionDigits: currency === 'USD' ? 2 : 0 }),
  ]));
  function money(value, currency) {
    return currencyFormat[currency].format(value / (currency === 'USD' ? 100 : 1)) + ' ' + currency;
  }

  const ui = window.WealthBrokerUI.create({ document, html: escapeHtml });
  const feed = window.WealthBrokerRealizedFeedController.create();
  const selected = new Set();
  if (previewOnly) {
    $('tradeHint').textContent = '예시 계좌와 가상 체결로 날짜별 거래를 살펴볼 수 있습니다.';
    $('tradeSource').textContent = '합성 데이터 미리보기';
  }
  const keyOf = row => row.localKey ?? row.order + '-' + row.fill;
  function checkbox(row) {
    return '<input type="checkbox" data-trade-fill="' + keyOf(row) + '" aria-label="' +
      escapeHtml(row.name + ' ' + row.time + ' 체결 선택') + '"' + (selected.has(row) ? ' checked' : '') + '>';
  }
  function syncSelection() {
    $('tradeReview').hidden = true;
    $('tradeReviewRows').replaceChildren();
    ui.renderSelectionState({ badgeId: 'tradeSelection', count: selected.size, buttonId: 'tradePreview', disabled: !selected.size || Boolean(activeRead) });
  }
  $('tradeClose').onclick = () => {
    $('tradeReview').hidden = true;
    $('tradePreview').focus();
  };
  $('tradePreview').onclick = () => {
    if (!selected.size || activeRead) return;
    const selection = { selectedIndices: new Set(Array.from(selected, row => entries.indexOf(row))) };
    const chosen = feed.selectedImportItems(selection, (_, index) => entries[index]);
    const occurrences = new Map();
    if (!previewOnly) for (const row of entries) {
      occurrences.set(row.comparison, (occurrences.get(row.comparison) || 0) + 1);
    }
    const counts = { new: 0, already_imported: 0, possible_duplicate: 0, invalid: 0 };
    const labels = { new: '신규', already_imported: '이미 저장됨', possible_duplicate: previewOnly ? '확인 필요' : '중복 후보', invalid: '판정 보류' };
    $('tradeReviewRows').replaceChildren(...chosen.map(row => {
      const status = previewOnly ? fixture.statuses[keyOf(row)] || 'new'
        : occurrences.get(row.comparison) > 1 ? 'possible_duplicate' : 'invalid';
      counts[status]++;
      const item = document.createElement('li');
      item.textContent = [row.name, row.side + ' ' + quantityText(row), row.time, labels[status]].join(' · ');
      return item;
    }));
    ui.renderPreviewCounts(counts, previewOnly
      ? { new: 'tradeNew', already_imported: 'tradeKnown', possible_duplicate: 'tradeCheck' }
      : { possible_duplicate: 'tradeSimilar', invalid: 'tradeUnverified' }, formatRecordCount);
    $('tradeReview').hidden = false;
    $('tradeReview').focus();
  };

  const quantityText = row => row.quantity == null ? '미확인' : row.quantity + '주';
  const columns = [
    ['side', '구분'], ['time', '체결 시각 (KST)'], ['name', '종목'], ['quantity', '수량'],
    ['price', '체결단가'], ['amount', '거래금액'], ['broker', '증권사 · 계좌'], ['order', '체결 정보'],
  ];
  let sortKey = 'time';
  let sortOrder = 'asc';
  function populate(select, values, label, previous = '') {
    window.WealthSelectOptionsView.replace(select, [...new Set(values)].map(value => ({ value, label: value })), label);
    window.WealthSelectOptionsView.restoreExistingValue(select, previous);
  }
  for (const [id, key, label] of [
    ['tradeOwner', 'owner', '가족 모두'], ['tradeBroker', 'broker', '전체 증권사'],
    ['tradeMarket', 'market', '국내·해외'], ['tradeSide', 'side', '매수·매도 전체'],
  ]) populate($(id), entries.map(row => row[key]), label);

  function syncAccounts() {
    const account = $('tradeAccount');
    populate(account, entries.filter(row => (!$('tradeBroker').value || row.broker === $('tradeBroker').value)
      && (!$('tradeOwner').value || row.owner === $('tradeOwner').value)).map(row => row.account), '전체 계좌', account.value);
  }

  const date = $('tradeDate');
  const range = $('tradeRange');
  const start = $('tradeStart');
  const end = $('tradeEnd');
  date.value = start.value = end.value = today;
  function totals(rows, side) {
    return ['KRW', 'USD'].filter(currency => rows.some(row => row.currency === currency && row.side === side))
      .map(currency => money(rows.reduce((sum, row) => row.currency === currency && row.side === side ? sum + row.amount : sum, 0), currency));
  }
  function stock(row) {
    return '<strong>' + escapeHtml(row.name) + '</strong><small>' + escapeHtml(row.code) + ' · ' + row.market + '</small>';
  }
  function badge(row) {
    if (row.side === '확인 필요') return '<span>확인 필요</span>';
    return '<span class="trade-side" data-side="' + (row.side === '매수' ? 'buy' : 'sell') + '">' + row.side + '</span>';
  }
  function fillInfo(row) {
    if (!previewOnly) return '<span>거래내역 · 체결 시각 미확인</span><small>주문일 ' +
      row.orderDay + ' · 결제일 ' + row.settlementDay + '</small><small>수수료 ' + row.fee + ' · 제세금 ' + row.tax + '</small>';
    return '<span>주문 ' + row.order + ' · 체결 ' + row.fill + '</span><small>시장 거래일 ' + (row.marketDay || '미확인') + '</small><small>수수료·제세금 제공되지 않음</small>';
  }
  let generation = 0;
  let activeRead;
  let confirmed = false;
  const allOwners = () => typeof currentOwner === 'string' && currentOwner === '모두';
  const feedback = window.WealthOperationFeedback;
  function buttons(busy = false) {
    feedback.setButtonPending($('tradeFetch'), busy || !confirmed || !allOwners(), busy ? '조회 중…' : '토스 거래 조회', { ariaBusy: busy });
    $('tradeConfirm').disabled = busy || !allOwners();
  }
  function invalidate(resetSession = false) {
    generation++;
    activeRead?.abort();
    activeRead = null;
    if (resetSession) confirmed = false;
    entries = [];
    selected.clear();
    fetched = false;
    $('tradeCoverage').hidden = true;
    $('tradeCoverage').open = false;
    $('tradeEvidence').textContent = '';
    $('tradeStatus').textContent = '조회 전';
    $('tradeNotice').textContent = allOwners() ? '' : '귀속 계좌 미확인 · 가족 모두에서만 조회할 수 있습니다.';
    buttons();
  }

  function transaction(row, index) {
    const currency = row.currency || '통화 미확인';
    const display = value => value == null ? '미확인' : escapeHtml(value + ' ' + currency);
    const dateText = row.transaction_day || '거래일 미확인';
    return {
      localKey: String(index), day: escapeHtml(dateText), orderDay: escapeHtml(row.order_day || '미확인'),
      settlementDay: escapeHtml(row.settlement_day || '미확인'),
      time: escapeHtml(row.transaction_datetime || '거래 시각 미확인'),
      owner: '귀속 미확인', account: '계좌 미확인', broker: '토스증권',
      market: row.market === 'kr' ? '국내' : '해외', currency,
      name: row.name || '종목명 미확인', code: row.code || '코드 미확인',
      side: row.side === 'buy' ? '매수' : row.side === 'sell' ? '매도' : '확인 필요',
      quantity: row.quantity == null ? null : escapeHtml(row.quantity),
      price: '', order: '', amount: row.amount || '', amountLabel: display(row.amount),
      fee: display(row.commission), tax: display(row.tax),
      // Display-only resemblance. No fill identity, no persisted duplicate decision.
      comparison: JSON.stringify([row.market, row.code, row.side, row.order_day, row.transaction_day,
        row.transaction_datetime, row.currency, row.quantity, row.amount]),
    };
  }

  function issueSummary(issues) {
    const labels = {
      response_not_list: '목록 형식 오류', adapter_schema: '조회 형식 오류', market_request: '요청 실패',
      row_not_object: '행 형식 오류', raw_not_object: '원본 형식 오류', composite_not_object: '복합키 형식 오류',
      market_mismatch: '시장 불일치', category_mismatch: '분류 불일치', type_mismatch: '유형 불일치',
      trade_unconfirmed: '매매 구분 불가', trade_fields_missing: '필수 정보 누락',
    };
    return ['kr', 'us'].flatMap(market => Object.entries(labels).flatMap(([key, label]) => {
      const count = issues?.[market]?.[key];
      return Number.isSafeInteger(count) && count > 0 ? [(market === 'kr' ? '국내 ' : '해외 ') + label + ' ' + count + '건'] : [];
    })).join(' · ');
  }

  function setupWts() {
    for (const [id, label] of [['tradeOwner', '귀속 미확인'], ['tradeAccount', '계좌 미확인'], ['tradeBroker', '토스증권']]) {
      populate($(id), [], label);
      $(id).disabled = true;
    }
    populate($('tradeMarket'), ['국내', '해외'], '국내·해외');
    populate($('tradeSide'), ['매수', '매도', '확인 필요'], '거래 전체');
    $('tradeGroupOrders').disabled = true;
    $('tradeGroupOrders').parentElement.hidden = true;
    $('tradeReviewTitle').textContent = '선택한 거래 · 읽기 전용';
    $('tradeReview').querySelector('p').innerHTML = '중복 후보 <strong id="tradeSimilar"></strong> · 판정 보류 <strong id="tradeUnverified"></strong>';
    $('tradeReview').querySelector('.wealth-help').textContent = '조회 내역 안에서만 비교합니다. 체결번호와 기존 저장 여부는 확인되지 않습니다.';
    for (const [id, label] of [['tradeCount', '전체 거래'], ['tradeBuyCount', '매수 거래'], ['tradeSellCount', '매도 거래']]) {
      $(id).previousElementSibling.textContent = label;
    }
    columns[1][1] = '거래일 · 원본 시각';
    columns[7][1] = '거래 정보';
    const reset = () => {
      invalidate(true);
      feedback.setButtonPending($('tradeConfirm'), !allOwners(), '상태 확인', { ariaBusy: false });
      $('tradeSearch').value = '';
      render();
    };
    window.addEventListener('wealth:auth-session', reset);
    window.addEventListener('wealth:journal-owner-change', reset);
    reset();
    if (fixture?.wts) {
      $('tradeConfirm').hidden = true;
      $('tradeFetch').hidden = true;
      $('tradeSource').textContent = '토스 WTS · 합성 예시';
      $('tradeHint').textContent = '가상 거래내역 · 실제 조회와 저장은 지원하지 않습니다.';
      return;
    }
    $('tradeConfirm').onclick = async () => {
      const session = window.WealthAuthSession.capture();
      if (!session || !allOwners() || window.tossWtsState.loading || window.tossWtsIncomeState.loading) return;
      const token = ++generation;
      confirmed = false;
      buttons();
      feedback.setButtonPending($('tradeConfirm'), true, '확인 중…', { ariaBusy: true });
      try {
        await window.checkTossWtsStatus();
        if (token !== generation || !window.WealthAuthSession.isCurrent(session)) return;
        confirmed = window.tossWtsState.confirmed === true;
        if (confirmed && !fetched) render();
        if (!confirmed) { invalidate(true); render(); }
        $('tradeNotice').textContent = confirmed ? '런타임 확인 완료' : 'WTS 세션과 권한을 확인하세요.';
      } finally {
        feedback.setButtonPending($('tradeConfirm'), !allOwners(), '상태 확인', { ariaBusy: false });
        buttons();
      }
    };
    $('tradeFetch').onclick = async () => {
      const session = window.WealthAuthSession.capture();
      if (!confirmed || !session || activeRead || !allOwners()) return;
      if (!window.tossWtsState.confirmed || window.tossWtsState.loading || window.tossWtsIncomeState.loading) {
        $('tradeNotice').textContent = '진행 중인 토스 조회가 끝난 뒤 상태를 다시 확인하세요.';
        return;
      }
      const from = range.checked ? start.value : date.value;
      const to = range.checked ? end.value : date.value;
      if (!from || !to || from > to || shiftDay(from, 199) < to) {
        $('tradeNotice').textContent = '조회 기간은 시작일부터 최대 200일입니다.';
        return;
      }
      const market = ({ 국내: 'kr', 해외: 'us' })[$('tradeMarket').value] || 'all';
      const token = ++generation;
      const current = () => generation === token && allOwners() && window.WealthAuthSession.isCurrent(session);
      activeRead = new AbortController();
      buttons(true);
      syncSelection();
      $('tradeStatus').textContent = '조회 중';
      $('tradeNotice').textContent = '';
      try {
        const response = await fetch('/api/toss-wts/trade-feed/fetch', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: activeRead.signal,
          body: JSON.stringify({ from_date: from, to_date: to, market }),
        });
        if (!current()) return;
        if ([401, 403, 409, 503].includes(response.status)) {
          reset();
          $('tradeStatus').textContent = '조회 실패';
          $('tradeNotice').textContent = 'WTS 상태를 다시 확인하세요.';
          return;
        }
        const result = await response.json();
        if (!current()) return;
        if (!response.ok) {
          const reason = issueSummary(result?.detail?.trade_issues);
          $('tradeStatus').textContent = '조회 실패';
          $('tradeNotice').textContent = (reason || '토스 거래 조회에 실패했습니다.') + (fetched ? ' · 이전 조회 결과 유지' : '');
          return;
        }
        if (result.kind !== 'transactions' || result.source !== 'toss_wts' || !Array.isArray(result.failed_markets)) throw new Error();
        const reason = issueSummary(result.trade_issues);
        const partial = result.failed_markets.length > 0 || Boolean(reason);
        if (partial && fetched && entries.length) {
          $('tradeStatus').textContent = '부분 조회';
          $('tradeNotice').textContent = (reason || '일부 시장 조회 실패') + ' · 이전 조회 결과 유지';
          return;
        }
        applyTransactions(result);
        $('tradeStatus').textContent = partial ? '부분 조회' : '범위 미확인';
        $('tradeNotice').textContent = (partial ? (reason || '일부 시장 조회 실패') + ' · 일부 내역 제외 · ' : '') +
          '전체 페이지 수신 여부 미확인 · 금액은 원본 거래금액이며 통화는 조회 시장 기준입니다.';
      } catch {
        if (!current()) return;
        $('tradeStatus').textContent = '조회 실패';
        $('tradeNotice').textContent = '토스 거래 조회에 실패했습니다.' + (fetched ? ' 이전 조회 결과를 유지합니다.' : '');
      } finally {
        if (token === generation) {
          activeRead = null;
          buttons();
          render();
        }
      }
    };
  }
  let fetched = false;
  function applyTransactions(result) {
    const c = result.coverage;
    const rows = result.rows.map(transaction);
    const evidence = [
      '필터 적용 전 ' + rows.length + '건', '수량 ' + c.quantity + '건', '금액 ' + c.amount + '건',
      '원본 거래 시각 ' + c.transaction_datetime + '건', 'summaryNo ' + c.has_summary_no + '건',
      'compositeKey.id ' + c.has_composite_id + '건', 'compositeKey.no ' + c.has_composite_no + '건',
    ];
    $('tradeEvidence').textContent = evidence.join(' · ') +
      '. 필드 존재만 확인합니다. 체결 고유성, 계좌 귀속, 전체 페이지 수신은 미확인입니다.';
    $('tradeCoverage').hidden = false;
    entries = rows;
    selected.clear();
    fetched = true;
  }
  function render() {
    const from = range.checked ? start.value : date.value;
    const to = range.checked ? end.value : date.value;
    const orderedRange = Boolean(from && to && from <= to);
    if (fixture?.wts && !fetched && orderedRange && allOwners()) {
      const market = ({ 국내: 'kr', 해외: 'us' })[$('tradeMarket').value];
      const demo = fixture.wts.filter(row => !market || market === row.market)
        .map(row => ({ ...row, order_day: to, transaction_day: to }));
      applyTransactions({ rows: demo, coverage: {
        quantity: demo.length, amount: demo.length, transaction_datetime: 0,
        has_summary_no: 0, has_composite_id: 0, has_composite_no: 0,
      } });
      $('tradeStatus').textContent = '범위 미확인';
      $('tradeNotice').textContent = '가상 거래내역 · 개별 체결과 전체 페이지 수신 여부 미확인';
    }
    const matches = createTextMatcher($('tradeSearch').value);
    const filters = [['tradeOwner', 'owner'], ['tradeBroker', 'broker'], ['tradeAccount', 'account'], ['tradeMarket', 'market'], ['tradeSide', 'side']];
    const rows = orderedRange ? entries.filter(row => (!previewOnly || (row.day >= from && row.day <= to))
      && filters.every(([id, key]) => !$(id).value || row[key] === $(id).value)
      && matches(row.name + ' ' + row.code)) : [];
    for (const row of selected) if (!rows.includes(row)) selected.delete(row);
    syncSelection();
    const groupOrders = previewOnly && $('tradeGroupOrders').checked;
    rows.sort((a, b) => {
      if (groupOrders && a.order !== b.order) return a.order.localeCompare(b.order);
      // Currency is the first sort key for price and amount. No FX conversion.
      const value = (sortKey === 'price' || sortKey === 'amount' ? a.currency.localeCompare(b.currency) : 0)
        || (sortKey === 'time' ? (a.day + a.time).localeCompare(b.day + b.time)
          : !previewOnly ? String(a[sortKey] ?? '').localeCompare(String(b[sortKey] ?? ''), 'ko', { numeric: true })
          : typeof a[sortKey] === 'number' ? a[sortKey] - b[sortKey] : a[sortKey].localeCompare(b[sortKey], 'ko'));
      return sortOrder === 'asc' ? value : -value;
    });
    const unavailable = !previewOnly && !fetched;
    $('tradeCount').textContent = unavailable ? '—' : formatRecordCount(rows.length);
    for (const [side, suffix] of [['매수', 'Buy'], ['매도', 'Sell']]) {
      $('trade' + suffix + 'Count').textContent = unavailable ? '—' : formatRecordCount(rows.filter(row => row.side === side).length);
      $('trade' + suffix + 'Amount').textContent = previewOnly ? totals(rows, side).join(' · ') || '—' : '체결 합계 미확인';
    }
    $('tradeScope').textContent = orderedRange ? from + (from === to ? '' : ' ~ ' + to) + (previewOnly ? ' KST' : ' · WTS 조회 범위') : '조회 날짜를 확인하세요.';
    const output = $('tradeResults');
    if (!previewOnly && !fetched) {
      window.WealthOperationFeedback.renderEmpty(output, confirmed ? '토스 거래 조회를 눌러 주세요.' : '상태 확인 후 토스 거래 조회를 눌러 주세요.');
      return;
    }
    if (!rows.length) {
      window.WealthOperationFeedback.renderEmpty(output, orderedRange ? '현재 조건에 표시할 거래가 없습니다.' : '시작일과 종료일을 올바른 순서로 선택하세요.');
      return;
    }
    const priceText = row => previewOnly ? money(row.price, row.currency) : '미확인';
    const amountText = row => previewOnly ? money(row.amount, row.currency) : row.amountLabel;
    const cells = row => [checkbox(row) + ' ' + badge(row), row.day + '<small>' + row.time + '</small>', stock(row), quantityText(row),
      priceText(row), amountText(row),
      row.broker + '<small>' + row.owner + ' · ' + row.account + '</small>', fillInfo(row)];
    const heading = window.WealthSortableTableView.createHeadingRenderer('data-trade-sort', sortKey, sortOrder);
    output.innerHTML = '<div class="trade-journal-table"><table class="detail-table" aria-label="매매 거래내역">' +
      '<thead><tr>' + columns.map(([key, label]) => heading(key,
        '<button type="button" class="button text compact" data-sort-trade="' + key + '">' + label + '</button>')).join('') +
      '</tr></thead><tbody>' + rows.map((row, index) => (groupOrders && row.order !== rows[index - 1]?.order
        ? '<tr><th colspan="8" scope="rowgroup">주문 ' + row.order + '</th></tr>' : '') +
        '<tr>' + cells(row).map(value => '<td>' + value + '</td>').join('') + '</tr>').join('') +
      '</tbody></table></div><div class="trade-journal-cards">' + rows.map((row, index) =>
        (groupOrders && row.order !== rows[index - 1]?.order ? '<h4 class="trade-order-heading">주문 ' + row.order + '</h4>' : '') +
        '<article class="trade-fill-card"><header>' + checkbox(row) + badge(row) + '<div>' + stock(row) + '</div><time>' + row.day + ' · ' + row.time + '</time></header>' +
        '<dl><div><dt>수량</dt><dd>' + quantityText(row) + '</dd></div><div><dt>체결단가</dt><dd>' + priceText(row) +
        '</dd></div><div><dt>거래금액</dt><dd>' + amountText(row) + '</dd></div></dl>' +
        '<footer>' + row.broker + ' · ' + row.owner + ' · ' + row.account + '<div class="trade-fill-source">' + fillInfo(row) + '</div></footer></article>'
    ).join('') + '</div>';
    output.querySelector('[data-trade-sort="' + sortKey + '"]').setAttribute('aria-sort', sortOrder === 'asc' ? 'ascending' : 'descending');
  }
  panel.addEventListener('click', event => {
    const offset = event.target.closest('[data-trade-day]')?.dataset.tradeDay;
    if (offset && date.value) {
      if (!previewOnly) invalidate();
      date.value = shiftDay(date.value, Number(offset));
      render();
    }
    const key = event.target.closest('[data-sort-trade]')?.dataset.sortTrade;
    if (key) {
      sortOrder = sortKey === key && sortOrder === 'asc' ? 'desc' : 'asc';
      sortKey = key;
      render();
      panel.querySelector('[data-sort-trade="' + key + '"]')?.focus();
    }
  });
  panel.addEventListener('change', event => {
    const key = event.target.dataset.tradeFill;
    if (key) {
      const row = entries.find(entry => keyOf(entry) === key);
      if (!row) return;
      if (event.target.checked) selected.add(row);
      else selected.delete(row);
      panel.querySelectorAll('[data-trade-fill="' + key + '"]').forEach(input => { input.checked = event.target.checked; });
      syncSelection();
      return;
    }
    if (['tradeOwner', 'tradeBroker', 'tradeAccount'].includes(event.target.id)) selected.clear();
    if (!previewOnly && [date, start, end, range, $('tradeMarket')].includes(event.target)) invalidate();
    if (event.target === range) {
      $('tradeRangeFields').hidden = !range.checked;
      $('tradeDayFields').hidden = range.checked;
      if (range.checked) start.value = end.value = date.value;
    }
    if (event.target === $('tradeBroker') || event.target === $('tradeOwner')) syncAccounts();
    render();
  });
  $('tradeSearch').addEventListener('input', render);
  syncAccounts();
  if (previewOnly) {
    $('tradeConfirm').hidden = true;
  } else {
    setupWts();
  }
  render();
})();
