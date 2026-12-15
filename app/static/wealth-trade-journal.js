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
      escapeHtml(row.code + ' ' + row.day + ' ' + row.time + (previewOnly ? ' 체결 선택' : ' 주문 선택')) + '"' + (selected.has(row) ? ' checked' : '') + '>';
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
      item.textContent = [row.name, row.side + ' ' + quantityText(row), row.day + ' ' + row.time, labels[status]].join(' · ');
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
    return '<strong>' + escapeHtml(row.name) + '</strong><small>' + (row.code === row.name ? '' : escapeHtml(row.code) + ' · ') + row.market + '</small>';
  }
  function badge(row) {
    if (row.side === '확인 필요') return '<span>확인 필요</span>';
    return '<span class="trade-side" data-side="' + (row.side === '매수' ? 'buy' : 'sell') + '">' + row.side + '</span>';
  }
  function fillInfo(row) {
    if (!previewOnly) return '<span>' + row.statusLabel + '</span><small>최종 체결(KST) ' +
      row.filledAt + ' · 결제 예정일 ' + row.settlementDay + '</small><small>수수료 ' + row.fee + ' · 제세금 ' + row.tax + '</small>';
    return '<span>주문 ' + row.order + ' · 체결 ' + row.fill + '</span><small>시장 거래일 ' + (row.marketDay || '미확인') + '</small><small>수수료·제세금 제공되지 않음</small>';
  }
  let generation = 0;
  let activeRead;
  const allOwners = () => typeof currentOwner === 'string' && currentOwner === '모두';
  const feedback = window.WealthOperationFeedback;
  function buttons(busy = false) {
    feedback.setButtonPending($('tradeFetch'), busy || !allOwners(), busy ? '조회 중…' : '토스 거래 조회', { ariaBusy: busy });
  }
  function invalidate() {
    generation++;
    activeRead?.abort();
    activeRead = null;
    entries = [];
    selected.clear();
    fetched = false;
    $('tradeCoverage').hidden = true;
    $('tradeCoverage').open = false;
    $('tradeEvidence').textContent = '';
    $('tradeStatus').textContent = '조회 전';
    $('tradeNotice').textContent = allOwners() ? '' : '가족 귀속 미확인 · 가족 모두에서만 조회할 수 있습니다.';
    buttons();
  }

  const accountLabel = alias => '토스 계좌 · ' + alias.slice(0, 6).toUpperCase();

  function transaction(row, index) {
    const currency = row.currency || '통화 미확인';
    const display = value => value == null ? '미확인' : escapeHtml(value + ' ' + currency);
    const dateText = row.order_day || '주문일 미확인';
    return {
      localKey: row.selection_key || String(index), day: escapeHtml(dateText), statusLabel: escapeHtml(row.status_label || '상태 미확인'),
      filledAt: escapeHtml(row.filled_at || '미확인'),
      settlementDay: escapeHtml(row.settlement_day || '미확인'),
      time: escapeHtml(row.order_time || '접수 시각 미확인'),
      owner: '가족 귀속 미확인', accountId: row.account_alias || '',
      account: row.account_alias ? accountLabel(row.account_alias) : '계좌 미확인', broker: '토스증권',
      market: row.market === 'kr' ? '국내' : '해외', currency,
      name: row.name || row.code || '종목명 미확인', code: row.code || '코드 미확인',
      side: row.side === 'buy' ? '매수' : row.side === 'sell' ? '매도' : '확인 필요',
      quantity: row.quantity == null ? null : escapeHtml(row.quantity),
      price: row.average_price || '', priceLabel: display(row.average_price), order: '', amount: row.amount || '', amountLabel: display(row.amount),
      fee: display(row.commission), tax: display(row.tax),
      // Display-only resemblance. No fill identity, no persisted duplicate decision.
      comparison: JSON.stringify([row.account_alias, row.market, row.code, row.side, row.order_day,
        row.order_time, row.currency, row.quantity, row.amount]),
    };
  }

  const orderIssues = new Map([
    ['OPENAPI_REQUIRED', '기존 토스증권 OpenAPI 연결을 확인하세요.'],
    ['ORDER_AUTH_CHANGED', '인증 설정이 변경되었습니다. 다시 조회하세요.'],
    ['ACCOUNT_SCOPE_CHANGED', '종합매매 계좌 연결을 확인하세요.'],
    ['ORDER_RATE_LIMITED', '토스 호출 한도에 도달했습니다. 잠시 후 다시 조회하세요.'],
    ['ORDER_READ_FAILED', '토스 주문 조회에 실패했습니다. 잠시 후 다시 조회하세요.'],
    ['ORDER_PAGE_INCOMPLETE', '주문 페이지 수신이 불완전합니다. 조회 기간을 줄여 보세요.'],
    ['ORDER_FORMAT_INVALID', '토스 응답에서 해석할 수 없는 항목이 있습니다.'],
  ]);

  function setupOrders() {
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
    for (const [id, label] of [['tradeCount', '체결 주문'], ['tradeBuyCount', '매수 주문'], ['tradeSellCount', '매도 주문']]) {
      $(id).previousElementSibling.textContent = label;
    }
    columns[1][1] = '주문 접수(KST)';
    columns[4][1] = '평균 체결단가';
    columns[5][1] = '체결금액';
    columns[7][1] = '거래 정보';
    const reset = () => {
      invalidate();
      populate($('tradeAccount'), [], '전체 연결 계좌');
      $('tradeAccount').disabled = true;
      $('tradeSearch').value = '';
      render();
    };
    window.addEventListener('wealth:auth-session', reset);
    window.addEventListener('wealth:journal-owner-change', reset);
    reset();
    if (fixture?.wts) {
      $('tradeFetch').hidden = true;
      $('tradeSource').textContent = '합성 예시 · 주문일 기준';
      $('tradeHint').textContent = '가상 거래내역 · 실제 조회와 저장은 지원하지 않습니다.';
      return;
    }
    $('tradeSearch').placeholder = '종목 코드';
    $('tradeFetch').onclick = async () => {
      const session = window.WealthAuthSession.capture();
      if (!session || activeRead || !allOwners()) return;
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
        const response = await fetch('/api/toss/order-history', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: activeRead.signal,
          body: JSON.stringify({ from_date: from, to_date: to, market }),
        });
        if (!current()) return;
        if ([401, 403].includes(response.status)) {
          reset();
          $('tradeStatus').textContent = '조회 실패';
          $('tradeNotice').textContent = '로그인과 계좌 권한을 확인하세요.';
          return;
        }
        const result = await response.json();
        if (!current()) return;
        if (!response.ok) {
          if (response.status === 409) reset();
          $('tradeStatus').textContent = '조회 실패';
          $('tradeNotice').textContent = (orderIssues.get(result.code) || '주문 조회에 실패했습니다.') +
            (fetched ? ' · 이전 조회 결과 유지' : '');
          return;
        }
        if (result.kind !== 'orders' || result.source !== 'toss_openapi' || !Array.isArray(result.rows) ||
            !Array.isArray(result.accounts) || !result.accounts.every(key => /^[a-f0-9]{64}$/.test(key)) ||
            !result.rows.every(row => result.accounts.includes(row.account_alias) && /^[a-f0-9]{64}$/.test(row.selection_key))) throw new Error();
        const partial = result.partial === true;
        const reason = (result.issues || []).map(code => orderIssues.get(code)).filter(Boolean).join(' ') ||
          '일부 계좌·페이지 또는 주문 확인 불가';
        if (partial && fetched && entries.length && entries.every(row => result.accounts.includes(row.accountId))) {
          $('tradeStatus').textContent = '부분 조회';
          $('tradeNotice').textContent = reason + ' · 이전 조회 결과 유지';
          return;
        }
        applyTransactions(result);
        $('tradeStatus').textContent = partial ? '부분 조회' : '범위 미확인';
        $('tradeNotice').textContent = (partial ? reason + ' · 일부 내역 제외 · ' : '') +
          '지원 주문만 표시 · 전체 이력과 가족 귀속 미확인 · 조회 기간 최대 200일';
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
    const rows = result.rows.map(transaction);
    $('tradeEvidence').textContent = '필터 적용 전 ' + rows.length +
      '건 · 주문별 체결 집계입니다. 개별 체결번호와 전체 수신 여부는 미확인입니다. 종료 주문은 계좌당 최대 10페이지입니다.';
    $('tradeCoverage').hidden = false;
    const previous = new Set(Array.from(selected, keyOf));
    if (result.accounts) {
      const account = $('tradeAccount');
      const value = account.value;
      const options = result.accounts.map(key => ({ value: key, label: accountLabel(key) }));
      if (value && !result.accounts.includes(value)) {
        options.push({ value, label: '이전 계좌 확인 필요', disabled: true });
      }
      window.WealthSelectOptionsView.replace(account, options, '전체 연결 계좌', { selectedValue: value });
      account.disabled = false;
    }
    entries = rows;
    selected.clear();
    for (const row of rows) if (previous.has(keyOf(row))) selected.add(row);
    fetched = true;
  }
  function render() {
    const from = range.checked ? start.value : date.value;
    const to = range.checked ? end.value : date.value;
    const orderedRange = Boolean(from && to && from <= to);
    if (fixture?.wts && !fetched && orderedRange && allOwners()) {
      const market = ({ 국내: 'kr', 해외: 'us' })[$('tradeMarket').value];
      const demo = fixture.wts.filter(row => !market || market === row.market)
        .map(row => ({ ...row, order_day: to }));
      applyTransactions({ rows: demo });
      $('tradeStatus').textContent = '범위 미확인';
      $('tradeNotice').textContent = '가상 거래내역 · 개별 체결과 전체 페이지 수신 여부 미확인';
    }
    const matches = createTextMatcher($('tradeSearch').value);
    const filters = [['tradeOwner', 'owner'], ['tradeBroker', 'broker'], ['tradeAccount', previewOnly ? 'account' : 'accountId'], ['tradeMarket', 'market'], ['tradeSide', 'side']];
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
    $('tradeScope').textContent = orderedRange ? from + (from === to ? '' : ' ~ ' + to) + (previewOnly ? ' KST' : ' · 주문일 KST') : '조회 날짜를 확인하세요.';
    const output = $('tradeResults');
    if (!previewOnly && !fetched) {
      window.WealthOperationFeedback.renderEmpty(output, '토스 거래 조회를 눌러 주세요.');
      return;
    }
    if (!rows.length) {
      window.WealthOperationFeedback.renderEmpty(output, orderedRange ? '현재 조건에 표시할 거래가 없습니다.' : '시작일과 종료일을 올바른 순서로 선택하세요.');
      return;
    }
    const priceText = row => previewOnly ? money(row.price, row.currency) : row.priceLabel;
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
        '<dl><div><dt>수량</dt><dd>' + quantityText(row) + '</dd></div><div><dt>' + columns[4][1] + '</dt><dd>' + priceText(row) +
        '</dd></div><div><dt>' + columns[5][1] + '</dt><dd>' + amountText(row) + '</dd></div></dl>' +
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
    if (previewOnly && (event.target === $('tradeBroker') || event.target === $('tradeOwner'))) syncAccounts();
    render();
  });
  $('tradeSearch').addEventListener('input', render);
  syncAccounts();
  if (!previewOnly) setupOrders();
  render();
})();
