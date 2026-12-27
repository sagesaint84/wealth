(() => {
  'use strict';
  const esc = value => window.WealthFormat.escapeHtml(String(value ?? ''));
  const methods = { unknown: '미지정', general: '일반', recurring: '자동 모으기' };
  const columns = [['order_day','거래일(KST)'],['account','계좌'],['name','종목명 · 코드'],
    ['sector','섹터'],['quantity','체결수량'],['amount','체결금액'],['memo','메모']];
  const money = (value, currency) => {
    if (value == null) return '미확인';
    const [whole, fraction] = String(value).split('.');
    return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (fraction ? '.' + fraction : '') + ' ' + currency;
  };
  function options(el, entries, placeholder, selected) {
    window.WealthSelectOptionsView.replace(el, entries.map(([value,label]) => ({ value, label })), placeholder);
    if (selected != null) window.WealthSelectOptionsView.restoreExistingValue(el, String(selected));
  }
  const stock = r => '<span class="journal-stock"><strong>' + esc(r.name || (r.market === 'us' ? r.code : '') || '종목명 미확인') +
    '</strong><small>' + esc(r.code) + ' · ' + (r.market === 'kr' ? '국내' : '미국') + '</small></span>';
  const detailFields = (r, plan) => [
    ['주문 접수(KST)',r.order_day + ' ' + (r.order_time || '미확인')],
    ['최종 체결(KST)',r.filled_at || '미확인'], ['결제 예정일',r.settlement_day || '미확인'],
    ['평균 체결단가',money(r.average_price,r.currency)], ['수수료',money(r.commission,r.currency)],
    ['세금',money(r.tax,r.currency)], ['상태',r.status_label || '미확인'],
    ['가족',r.owner || '귀속 미확인'], ['투자 방식',methods[r.method] || '미지정'],
    ['연결 계획',plan ? plan.name + ' · ' + plan.created_at.slice(0,10) : '없음'],
    ['목표가',plan ? money(plan.target_price,plan.currency) : '—'],
    ['손절가',plan ? money(plan.stop_loss_price,plan.currency) : '—'],
    ...(r.currency === 'USD' ? [['원화 환산 환율',r.display_fx_rate && r.display_fx_date ?
      '1 USD = ' + Number(r.display_fx_rate).toLocaleString('ko-KR',{maximumFractionDigits:4}) +
      '원 · ' + (r.display_fx_source === 'TOSS' ? '토스 기준 ' : 'Yahoo 일별 ') +
      String(r.display_fx_date).replace('T',' ').replace('+09:00','') : '미확인']] : [])
  ];
  function cardDetailText(fields) {
    const [order,fill,settlement,price,fee,tax,status,owner,method,plan,target,stop] = fields;
    const linked = plan[1] === '없음' ? '연결된 계획 없음' :
      plan.join(' ') + ' · 목표 ' + target[1] + ' · 손절 ' + stop[1];
    return esc([order[0].replace('(KST)','') + ' ' + order[1] + ' KST',
      ...[fill,settlement,price,fee,tax].map(pair => pair.join(' ')),
      status[1], owner[1] === '귀속 미확인' ? '가족 귀속 미확인' : owner[1], method.join(' '), linked,
      ...fields.slice(11).map(pair => pair.join(' '))].join('\n'));
  }
  function tableRows({cells,fields,id,open,label}) {
    const toggle = '<button type="button" class="button text compact journal-toggle" data-journal-detail ' +
      'aria-expanded="' + open + '" aria-controls="' + id + '" aria-label="상세 정보 · ' + label + '">상세 정보</button>';
    const grid = fields.map(([key,value]) => '<div><dt>' + esc(key) + '</dt><dd>' + esc(value) + '</dd></div>').join('');
    return '<tr>' + cells.map((v,i) => '<td>' + v + (i === cells.length-1 ? toggle : '') + '</td>').join('') +
      '</tr><tr class="journal-detail" id="' + id + '"' + (open ? '' : ' hidden') + '><td colspan="' + cells.length +
      '"><dl aria-label="' + label + ' 상세">' + grid + '</dl></td></tr>';
  }
  const edit = (r, label) => '<button type="button" class="button text compact" data-edit="' + esc(r.id) + '">' + label + '</button>';

  function compatible(plan, row) {
    return ['owner','market','currency','code'].every(k => plan[k] === row[k]) &&
      (plan.account_id === null || plan.account_id === row.account_id);
  }

  function buyChart(root,currency,items,total,mode = 'stock',side = '매수') {
    const chart = window.WealthDonutChart;
    const colors = window.WealthColorPreferences;
    const colorGroup = mode === 'sector' ? 'stock_category_colors' : 'journal_stock_colors';
    const segments = chart.segments(items.map((item,i) => {
      const registered = mode === 'sector' ? colors.findStockCategory(item.name) : null;
      const category = mode === 'sector' ? {name:item.name, ...(registered?.key.startsWith('id:') ? {key:decodeURIComponent(registered.key.slice(3))} : {})} : {key:'journal-stock:' + item.key,name:item.name};
      return {...item,key:String(i+1),colorKey:colors.keyFor(colorGroup,category),
        color:colors.register(colorGroup,category,chart.palette[i % chart.palette.length])};
    }),item => item.percent);
    const group = document.createElement('div');
    group.className = 'wealth-bucket-chart-row';
    const totalLabel = document.createElement('strong');
    totalLabel.className = 'trade-chart-total';
    totalLabel.textContent = total;
    root.append(totalLabel);
    group.innerHTML = '<div class="wealth-bucket-donut" role="img" aria-label="' + currency +
      ' ' + side + ' 비중"><span>' + side + ' 합계</span><strong>' + currency + '</strong></div>' +
      '<div class="wealth-bucket-legend">' + segments.map(item =>
        '<div class="wealth-bucket-legend-row has-color-control" data-donut-key="' + item.key +
        '" style="--bucket-color:' + item.color + '"><button type="button" class="wealth-inline-color-control" data-journal-color data-inline-color' +
        ' data-color-group="' + colorGroup + '" data-color-key="' + esc(item.colorKey) +
        '" data-color-label="' + esc(item.name) + '" aria-label="' + esc(item.name + ' 색상 변경') +
        '" aria-haspopup="dialog" style="--chosen-color:' + item.color + '"></button>' +
        '<button type="button" class="button text compact" data-donut-select aria-pressed="false" title="' +
        esc(item.name + (item.code ? ' · ' + item.code : '')) + '">' +
        esc(item.name) +
        '</button><strong>' + item.percent.toFixed(1) + '%</strong><small>' + esc(item.amount) +
        '</small><span class="journal-share-track" aria-hidden="true"><span style="width:' +
        Math.max(0,Math.min(100,item.percent)) + '%"></span></span></div>'
      ).join('') + '</div>';
    root.append(group);
    chart.bind(group.firstElementChild,segments,{root:group,legend:group.lastElementChild,pin:true});
  }

  function recordActions(row, plan) {
    const label = plan ? plan.name + ' · ' + plan.created_at.slice(0,10) + ' · ' + plan.id.slice(0,6) : '';
    const action = (key,text) => '<button type="button" class="button text compact wealth-ui-button" data-ui="button" data-' +
      key + '="' + esc(row.id) + '">' + text + '</button>';
    return [
      '<div class="journal-actions"><select class="wealth-ui-select" data-ui="select" data-method="' +
        esc(row.id) + '" aria-label="' + esc(row.order_day + ' ' + row.code + ' ' + row.account + ' 투자 방식') + '"></select></div>',
      '<div class="journal-actions">' + (row.plan_id ? '<small>' + esc(label || '연결된 계획') + '</small>' +
        action('open-plan','계획 확인·수정') + action('link','변경 · 연결 해제') : action('plan-for','계획 작성') + action('link','기존 계획 연결')) + '</div>',
      '<span class="journal-memo">' + esc(row.memo || '—') + '</span>' + edit(row,'메모 수정') + action('remove-trade','삭제')
    ];
  }

  function createTableMonitor(output, hint) {
    const update = () => {
      const table = output.querySelector('.journal-record-table');
      hint.hidden = !table || !table.clientWidth || table.scrollWidth - table.clientWidth - table.scrollLeft <= 1;
    };
    const observer = window.ResizeObserver ? new ResizeObserver(update) : null;
    function reconnect() {
      observer?.disconnect();
      const table = output.querySelector('.journal-record-table');
      if (table) {
        table.onscroll = update;
        observer?.observe(table);
        if (table.firstElementChild) observer?.observe(table.firstElementChild);
      }
      update();
    }
    return {disconnect:() => observer?.disconnect(), reconnect};
  }
  function page(rows, index, size) {
    const pages = Math.max(1, Math.ceil(rows.length / size));
    const current = Math.max(0, Math.min(index, pages - 1));
    const first = current * size;
    return {pages,current,first,rows:rows.slice(first, first + size)};
  }

  function render(output, rows, plans, sort, direction) {
    const oldTable = output.querySelector('.journal-record-table');
    const scrollLeft = oldTable?.scrollLeft || 0;
    const heading = window.WealthSortableTableView.createHeadingRenderer('data-trade-sort', sort, direction);
    const expanded = new Set(Array.from(output.querySelectorAll('.journal-detail:not([hidden])'), el => el.id));
    const planById = new Map(plans.map(plan => [plan.id, plan]));
    const entries = rows.map(r => {
      const plan = planById.get(r.plan_id);
      const display = plan ? {...r, name:r.name || plan.name, sector:r.sector || (plan.sector && plan.sector + ' (계획)')} : r;
      const badge = r.side === 'buy' ? '매수' : r.side === 'sell' ? '매도' : '미확인';
      const actions = recordActions(r,plan);
      const sector = esc(display.sector || '미확인');
      const cells = ['<label class="journal-check"><input type="checkbox" data-pick-trade="' + esc(r.id) +
        '" aria-label="' + esc([r.order_day,r.account,r.code,r.order_time,'선택'].join(' ')) + '">' + esc(r.order_day) + '</label>' , esc(r.account || '계좌 미확인'), stock(display) + window.WealthHoldingsRowView.chartButton(display,esc),
        '<span class="sector-badge" title="' + sector + '">' + sector + '</span>',
        '<span class="trade-side" data-side="' + esc(r.side) + '">' + badge + '</span> ' + esc(r.quantity ?? '미확인') + '주',
        esc(money(r.amount,r.currency)), ...actions];
      const id = 'journal-detail-' + 'record-' + esc(r.id);
      return {cells,fields:[...detailFields(r,plan),['섹터',display.sector || '미확인']],id,open:expanded.has(id),label:esc(r.code + ' ' + r.order_day + ' ' + (r.order_time || ''))};
    });
    const headings = [...columns.slice(0,6),['method','투자 방식'],['plan_id','투자계획'],columns[6]];
    output.innerHTML = '<div class="trade-journal-table journal-record-table"><table class="detail-table toss-wts-table" aria-label="주문별 체결 집계"><thead><tr>' +
      headings.map(([k,t]) => heading(k, k === 'plan_id' ? t : '<button type="button" class="button text compact" data-sort-trade="' + k + '">' + t + '</button>')).join('') +
      '</tr></thead><tbody>' + entries.map(tableRows).join('') +
      '</tbody></table></div><div class="trade-journal-cards">' + entries.map(({cells:c,fields}) =>
        '<article class="trade-fill-card"><header>' + c[0] + ' · ' + c[1] + '</header><header><div>' + c[2] + '</div>' + c[3] +
        '</header><dl><div><dt>체결수량</dt><dd>' + c[4] + '</dd></div><div><dt>체결금액</dt><dd>' + c[5] +
        '</dd></div></dl><footer>' + c.slice(6).map((cell,i) =>
          '<section><small>' + headings[i+6][1] + '</small><div>' + cell + '</div></section>').join('') + '<details><summary>상세 정보</summary><p>' +
        cardDetailText(fields) + '</p></details></footer></article>').join('') + '</div>';
    const newTable = output.querySelector('.journal-record-table');
    if (newTable) newTable.scrollLeft = scrollLeft;
    const values = new Map(rows.map(row => [row.id,row.method]));
    output.querySelectorAll('select[data-method]').forEach(select => {
      if (select.closest('table')) select.dataset.selectVariant = 'compact';
      options(select,Object.entries(methods),undefined,values.get(select.dataset.method));
    });
  }

  const reviewLabels = {
    OWNER_UNASSIGNED:'가족 소유자가 지정되지 않았습니다.',
    ORDER_STATUS_UNVERIFIED:'매수·매도 구분 또는 주문 상태를 확인할 수 없습니다.',
    STORED_IDENTITY_CHANGED:'저장된 거래와 주문 식별 정보가 일치하지 않습니다.',
    SETTLEMENT_CHANGED:'저장된 결제예정일과 현재 주문의 결제예정일이 다릅니다.',
    STORED_EXECUTION_CHANGED:'저장된 체결 정보와 현재 체결 정보가 안전한 추가 체결 조건을 충족하지 않습니다.',
    ORDER_ID_UNVERIFIED:'주문 또는 계좌의 원본 식별자가 저장 조건을 충족하지 않습니다.',
    ORDER_ID_COLLISION:'원본 주문 식별자가 다른 주문 또는 기존 기록과 충돌합니다.',
    ACCOUNT_SCOPE_CHANGED:'계좌 연결 또는 가족 귀속이 일치하지 않습니다.',
    RECEIPT_COLLISION:'동일 접수 정보의 주문이 여러 건이거나 기존 기록과 충돌합니다.',
    INVALID_EXECUTION_FIELDS:'체결금액 또는 종목·수량 등의 필드가 저장 조건을 충족하지 않습니다.',
    EXCLUSION_CONFLICT:'가져오기 제외 기록과 주문 식별 정보가 충돌합니다.',
    ORDER_DETAIL_CHANGED:'주문 목록과 개별 주문 상세가 다릅니다.',
    ORDER_FORMAT_INVALID:'주문 상세 응답 형식을 확인할 수 없습니다.',
    READY_TO_SYNC:'현재 재검증을 통과했습니다. 동기화하면 저장 전에 다시 확인합니다.'
  };
  const reviewFields = {orderedAt:'주문 접수시각',status:'주문 상태',canceledAt:'취소시각',
    filledAt:'체결시각',symbol:'종목코드',side:'매수·매도',currency:'통화',filledQuantity:'체결수량',
    averageFilledPrice:'평균 체결단가',filledAmount:'체결금액',commission:'수수료',tax:'세금',
    settlementDate:'결제예정일',orderId_mismatch:'주문번호 불일치',
    orderId_missing_or_invalid:'주문번호 누락 또는 오류',detail_not_object:'상세 응답 형식',
    filledQuantity_zero:'상세 체결수량 0',market_mismatch:'시장 불일치',projection_mismatch:'정규화된 주문 정보 불일치',
    comparison_unavailable:'비교 자료 미확인'};
  function reviewReason(code) {
    if (Object.hasOwn(reviewLabels,code)) return reviewLabels[code];
    const match = /^(.*)_(list|detail)_absent$/.exec(code);
    if (match && Object.hasOwn(reviewFields,match[1])) return reviewFields[match[1]] + ' (' + (match[2] === 'list' ? '목록' : '상세') + ' 누락)';
    return Object.hasOwn(reviewFields,code) ? reviewFields[code] : '추가 확인 필요';
  }
  function reviewDialog(title, {load,retry,saveValues,preview}) {
    const shell = window.WealthDialogShell;
    const dialog = shell.ensure({id:'journalReview',labelledBy:'journalReviewTitle'});
    dialog.classList.add('journal-editor');
    dialog.innerHTML = '<form><h2 id="journalReviewTitle">' + esc(title) + ' 확인 필요 거래</h2>' +
      '<p>현재 주문을 다시 조회하여 보류 사유를 확인합니다. 이전 실행의 건수와 다를 수 있습니다.</p>' +
      '<p role="status" class="wealth-help"></p><div class="journal-remove-list"></div>' +
      '<p class="wealth-help">원본 주문·체결 정보는 토스증권에서 확인하세요. 계좌 정보는 기존 계좌 수정 화면에서 변경할 수 있습니다.</p>' +
      '<div class="trade-date-bar"><button type="button" data-review-accounts class="button text compact">증권계좌 관리</button><button type="button" data-review-exclusions class="button text compact">제외 거래 관리</button></div>' +
      '<div class="trade-date-bar" data-value-tools hidden><button type="button" class="button wealth-ui-button" data-ui="button">수락하고 저장 (0)</button></div>' +
      '<div class="trade-date-bar"><button type="button" class="button secondary wealth-ui-button" data-ui="button">닫기</button>' +
      '<button type="button" class="button secondary wealth-ui-button" data-ui="button">재검증</button>' +
      '<button type="button" class="button wealth-ui-button" data-ui="button">다시 동기화</button></div></form>';
    const status = dialog.querySelector('[role=status]');
    const list = dialog.querySelector('.journal-remove-list');
    const [close,check,sync] = dialog.querySelectorAll('form > .trade-date-bar:last-child button');
    const valueTools = dialog.querySelector('[data-value-tools]');
    const saveButton = valueTools.querySelector('button');
    let valueTickets = new Map();
    const selected = new Set();
    function updateValueSelection(active = false) {
      valueTools.hidden = !valueTickets.size;
      saveButton.textContent = '수락하고 저장 (' + selected.size + ')';
      saveButton.disabled = active || preview || !selected.size;
      list.querySelectorAll('[data-review-value]').forEach(el => { el.disabled = active; });
    }
    const accountLink = dialog.querySelector('[data-review-accounts]');
    const exclusionLink = dialog.querySelector('[data-review-exclusions]');
    accountLink.disabled = exclusionLink.disabled = preview;
    accountLink.onclick = () => { shell.close(dialog); document.querySelector('[data-wealth-view=assets]')?.click(); };
    exclusionLink.onclick = () => { shell.close(dialog); document.getElementById('tradeExcluded')?.click(); };
    close.onclick = () => shell.close(dialog);
    function pending(active) {
      check.disabled = active || preview;
      sync.disabled = active || preview;
      accountLink.disabled = exclusionLink.disabled = active || preview;
      list.querySelectorAll('button').forEach(el => { el.disabled = active || preview; });
      updateValueSelection(active);
    }
    async function refresh() {
      pending(true);
      list.replaceChildren();
      valueTickets = new Map(); selected.clear(); updateValueSelection(true);
      status.textContent = '주문 조회 및 상세 검증 중…';
      try {
        const result = await load();
        if (!dialog.open || !result) return;
        status.textContent = result.from_date + ' ~ ' + result.to_date + ' · 현재 확인 대상 ' + result.items.length + '건' +
          (result.hidden ? ' · 접근 범위 미확인 ' + result.hidden + '건' : '') +
          (result.missing_partial ? ' · 기존 일부 체결 주문 미수신 ' + result.missing_partial + '건' : '');
        for (const row of result.items) {
          const item = document.createElement('div');
          item.innerHTML = stock(row) + '<p>' + esc([row.order_day,row.owner,row.account,row.side === 'buy' ? '매수' : row.side === 'sell' ? '매도' : '방향 미확인',row.quantity,money(row.amount,row.currency)].join(' · ')) + '</p>' +
            '<ul>' + row.reasons.map(reason => '<li>' + esc(reviewReason(reason)) + '</li>').join('') + '</ul>';
          if (row.execution_values) {
            const table = document.createElement('table');
            table.className = 'detail-table journal-value-comparison';
            table.innerHTML = '<thead><tr><th scope="col">목록</th><th scope="col">상세</th><th scope="col">상세−목록</th></tr></thead>' +
              [['average_price','평균 체결단가'],['amount','체결금액'],['commission','수수료'],['tax','세금']]
                .filter(([field]) => row.execution_values[field] && (['average_price','amount'].includes(field) ||
                  row.execution_values[field].list !== row.execution_values[field].detail)).map(([field,name]) => {
                const values = row.execution_values[field];
                return '<tbody><tr><th colspan="3" scope="rowgroup">' + name + '</th></tr><tr>' +
                  ['list','detail','difference'].map(key => '<td>' + esc(money(values[key],row.currency)) + '</td>').join('') + '</tr></tbody>';
              }).join('');
            item.append(table);
          }
          if (row.value_ticket) {
            const id = String(valueTickets.size);
            valueTickets.set(id,row.value_ticket);
            const label = document.createElement('label');
            label.className = 'journal-check journal-value-choice';
            const box = document.createElement('input');
            box.type = 'checkbox'; box.dataset.reviewValue = id;
            box.onchange = () => {
              if (box.checked) selected.add(id); else selected.delete(id);
              updateValueSelection();
            };
            label.append(box,document.createTextNode('차이를 확인하고 이 주문의 상세값으로 저장합니다.'));
            item.append(label);
          }
          if (row.reasons.includes('ACCOUNT_SCOPE_CHANGED') || row.reasons.includes('OWNER_UNASSIGNED')) {
            const edit = document.createElement('button');
            edit.type = 'button'; edit.className = 'button compact secondary wealth-ui-button';
            edit.dataset.accountEditId = row.account_id; edit.textContent = '계좌 정보 확인·수정';
            edit.disabled = preview; edit.onclick = () => shell.close(dialog);
            item.append(edit);
          }
          list.append(item);
        }
        if (!result.items.length) list.textContent = result.hidden ? '계좌·가족 연결을 확인하세요.' : result.missing_partial ? '토스증권에서 기존 일부 체결 주문을 확인하세요.' : '현재 조회에서 확인할 거래가 없습니다.';
      } catch (error) {
        if (dialog.open) status.textContent = error.message;
      } finally { if (dialog.open) pending(false); }
    }
    saveButton.onclick = async () => {
      const tickets = [...selected].map(id => valueTickets.get(id));
      if (preview || !tickets.length || !window.confirm('선택한 ' + tickets.length + '건을 토스 주문 상세값으로 저장할까요? 서버가 동일 주문과 상세값을 다시 확인한 후 저장합니다.')) return;
      pending(true);
      status.textContent = '선택 거래 재검증 및 저장 중…';
      try {
        if (await saveValues(tickets)) shell.close(dialog);
      } catch (error) {
        if (dialog.open) status.textContent = error.message + ' 재검증 후 다시 선택하세요.';
        valueTickets.clear(); selected.clear();
        list.querySelectorAll('[data-review-value]').forEach(el => { el.checked = false; el.closest('label').hidden = true; });
      } finally { if (dialog.open) pending(false); }
    };
    check.onclick = refresh;
    sync.onclick = async () => {
      if (!window.confirm('기존 자동 기록과 동일하게 국내·해외 미수집 주문을 다시 동기화할까요? 원본과 계좌 검증을 통과한 거래만 저장됩니다.')) return;
      pending(true);
      status.textContent = '재수집 중…';
      try { await retry(); if (dialog.open) shell.close(dialog); }
      finally { if (dialog.open) pending(false); }
    };
    shell.openForm(dialog,()=>{});
    dialog.scrollTop = 0;
    void refresh();
  }

  function removalDialog(rows, manage, submit, preview) {
    const shell = window.WealthDialogShell;
    const dialog = shell.ensure({id:'journalRemoval',labelledBy:'journalRemovalTitle'});
    dialog.classList.add('journal-editor');
    dialog.innerHTML = '<form><h2 id="journalRemovalTitle">' + (manage ? '제외 거래 관리' : '매매일지 거래 삭제') +
      '</h2><p>' + (manage ? '해제하면 다음 동기화부터 다시 가져올 수 있습니다. 삭제한 메모·투자 방식·계획 연결은 복원되지 않습니다.' :
      rows.length + '건을 삭제하고 이후 가져오기에서 제외합니다. 실제 증권사 거래, 보유종목, 투자계획은 유지됩니다. 거래 메모와 연결 정보는 삭제됩니다.') +
      (preview ? ' 합성 예시로 변경은 저장되지 않습니다.' : '') + '</p><div class="journal-remove-list"></div>' +
      '<div class="trade-date-bar"><button type="button" class="button secondary wealth-ui-button" data-ui="button">' +
      (manage ? '닫기' : '취소') + '</button>' + (manage ? '' :
      '<button type="button" class="button danger wealth-ui-button" data-ui="button">삭제 및 가져오기 제외</button>') + '</div></form>';
    const list = dialog.querySelector('.journal-remove-list');
    const buttons = dialog.querySelectorAll('button');
    buttons[0].onclick = () => shell.close(dialog);
    const apply = items => { shell.close(dialog); submit(items); };
    if (!manage) buttons[1].onclick = () => apply(rows);
    if (!rows.length) window.WealthOperationFeedback.renderEmpty(list,'제외된 거래가 없습니다.');
    for (const row of rows) {
      const line = document.createElement('div');
      line.textContent = [row.owner,row.account,row.market === 'kr' ? '국내' : '미국',row.name,row.code,
        row.side === 'buy' ? '매수' : '매도',manage ? row.order_day+' '+row.order_time+' 주문 · 제외 '+ new Date(row.excluded_at).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})+' KST' :
        [row.order_day,row.order_time,row.quantity+'주',money(row.amount,row.currency)].join(' ')].filter(Boolean).join(' · ');
      if (manage) {
        const release = document.createElement('button');
        release.type = 'button';
        release.className = 'button secondary compact wealth-ui-button';
        release.dataset.ui = 'button';
        release.textContent = '제외 해제';
        release.onclick = () => apply([row]);
        line.append(release);
      }
      list.append(line);
    }
    shell.openForm(dialog,()=>{});
    buttons[0].focus({preventScroll:true});
    dialog.scrollTop = 0;
  }

  function planPicker(targets, plans, records, open) {
    const shell = window.WealthDialogShell;
    const dialog = shell.ensure({id:'journalPicker',labelledBy:'journalPickerTitle'});
    dialog.classList.add('journal-editor');
    dialog.innerHTML = '<form><h2 id="journalPickerTitle">투자계획 관리</h2>' +
      (targets ? '<label>가족 · 보유 계좌<select name="scope" class="wealth-ui-select" data-ui="select"></select></label>' : '') +
      '<label>기존 투자계획<select name="plan" class="wealth-ui-select" data-ui="select"></select></label>' +
      '<p role="status"></p><label>연결할 거래<select name="trade" class="wealth-ui-select" data-ui="select"></select></label>' +
      '<div class="trade-date-bar">' + ['닫기','계획 작성','확인·수정','거래 연결·변경'].map((label,i) =>
        '<button type="button" class="button ' + (i ? 'secondary' : 'text') + '">' + label + '</button>').join('') + '</div></form>';
    const {scope,plan,trade} = dialog.querySelector('form').elements;
    const [close,create,editPlan,link] = dialog.querySelectorAll('form button');
    const target = () => targets?.find(t => t.account_id === scope.value);
    const selected = () => plans.find(p => p.id === plan.value);
    const updateTrade = () => {
      const p = selected(), t = target();
      const rows = p ? records.filter(r => compatible(p,r) && (!t || r.account_id === t.account_id)) : [];
      editPlan.disabled = !p;
      dialog.querySelector('p').textContent = p ? [p.name,p.code,p.account,'연결 거래 ' +
        rows.filter(r => r.plan_id === p.id).length + '건',p.memo].filter(Boolean).join(' · ') : '';
      options(trade,rows.map(r => [r.id,[r.order_day,r.order_time,r.account,r.side === 'buy' ? '매수' : '매도',
        r.quantity+'주',r.plan_id === p.id ? '연결됨' : r.plan_id ? '다른 계획 연결됨' : '미연결',r.id.slice(0,6)].join(' · ')]),
        rows.length ? '거래 선택' : '호환되는 거래 없음','');
      trade.disabled = !rows.length;
      link.disabled = true;
    };
    const updatePlans = () => {
      const t = target();
      const choices = targets ? (t ? plans.filter(p => compatible(p,t)) : []) : plans;
      create.disabled = !!targets && !t;
      options(plan,choices.map(p => [p.id,[p.owner,p.account,p.name,p.code,p.created_at.slice(0,10),p.id.slice(0,6)].join(' · ')]),
        choices.length ? '계획 선택' : '호환되는 계획 없음','');
      updateTrade();
    };
    if (targets) {
      options(scope,targets.map(t => [t.account_id,t.owner+' · '+t.account+' · '+t.code]),'가족과 계좌 선택',
        targets.length === 1 ? targets[0].account_id : '');
      scope.onchange = updatePlans;
    }
    plan.onchange = updateTrade;
    trade.onchange = () => { link.disabled = !trade.value; };
    close.onclick = () => shell.close(dialog);
    const choose = (p,r) => { shell.close(dialog); open(target(),p,r); };
    create.onclick = () => choose();
    editPlan.onclick = () => choose(selected());
    link.onclick = () => choose(selected(),records.find(r => r.id === trade.value));
    updatePlans();
    shell.openForm(dialog,()=>{});
  }

  function editor({plan, row, linkOnly, chosen, linked = false, owners, preselected, accounts, plans, previewOnly, save}) {
    const shell = window.WealthDialogShell;
    const dialog = shell.ensure({id:'journalEditor', labelledBy:'journalEditorTitle'});
    dialog.classList.add('journal-editor');
    const fixed = !!row.id;
    const field = (label, name, attrs = '') => '<label>' + label + '<input class="wealth-ui-input" data-ui="input" name="' + name + '" ' + attrs + '></label>';
    const select = (label,name) => '<label>' + label + '<select class="wealth-ui-select" data-ui="select" name="' + name + '"></select></label>';
    const area = (label,name) => '<label>' + label + '<textarea name="' + name + '" maxlength="2000" rows="3"></textarea></label>';
    dialog.innerHTML = '<form><h2 id="journalEditorTitle">' + (plan ? fixed ? '투자계획 수정' : '투자계획 작성' : linkOnly ? '투자계획 연결' : '메모 수정') + '</h2>' +
      (plan ? select('가족','owner') + select(linked ? '지정 계좌' : '계좌 (선택)','account_id') : '') +
      (fixed ? stock(row) + (plan ? '' : '<small>' + esc(row.owner + ' · ' + row.account) + '</small>') :
        select('시장','market') +
        field('종목코드 · 티커','code','required maxlength="20" placeholder="005930 / AAPL"') + field('종목명','name','required maxlength="120"') + field('섹터','sector','maxlength="120"')) +
      (plan ? '<div class="journal-prices">' + field('목표가','target_price','inputmode="decimal" maxlength="25"') +
        field('손절가','stop_loss_price','inputmode="decimal" maxlength="25"') + '</div><small data-hint></small>' +
        select('계획 상태','status') + area('매수 근거','reason') : linkOnly ? select('연결할 투자계획','plan_id') : '') +
      (plan ? select('투자 방식','method') : '') + (linkOnly ? '' : area('메모','memo')) + '<p role="alert"></p><div class="trade-date-bar">' +
      '<button type="button" class="button secondary">취소</button><button class="button primary" type="submit">저장</button></div></form>';
    const form = dialog.querySelector('form');
    const el = key => form.elements.namedItem(key);
    if (plan) {
      options(el('owner'),owners.map(v => [v,v]),'가족 선택',row.owner || preselected);
      el('owner').required = true;
      const sync = selected => options(el('account_id'),accounts.filter(a => a.owner === el('owner').value)
        .map(a => [a.id,a.label]), '계좌 미지정',selected);
      el('owner').onchange = () => sync(null);
      sync(row.account_id);
      if (!fixed) options(el('market'),[['kr','국내 · KRW'],['us','미국 · USD']],undefined,row.market);
      if (linked) {
        for (const k of ['owner','account_id','market']) if (el(k)) el(k).disabled = true;
      }
      if (linked && !fixed) {
        for (const k of ['code','name','sector']) el(k).value = row[k] || '';
        el('code').readOnly = true;
        if (linked === 'trade') form.querySelector('[type=submit]').textContent = '저장 후 연결';
      }
      options(el('status'),['관심','계획','보유','종료','보관'].map(v => [v,v]),undefined,row.status);
      const hints = () => {
        const kr = (row.market || el('market').value) === 'kr';
        form.querySelector('[data-hint]').textContent = kr ? '원 단위 정수 · ' +
          ['target_price','stop_loss_price'].map(k => /^\d{1,15}$/.test(el(k).value) ?
            window.WealthMoneyInput.formatKoreanMoneyFriendly(el(k).value) : '—').join(' / ') : 'USD · 소수점 최대 4자리';
      };
      form.addEventListener('input',hints);
      for (const k of ['target_price','stop_loss_price','reason']) el(k).value = row[k] ?? '';
      hints();
    } else if (linkOnly) {
      options(el('plan_id'),plans.filter(p => compatible(p,row)).map(p => [p.id,p.name + ' · ' + p.created_at.slice(0,10) +
          ' · ' + p.status + ' · ' + p.id.slice(0,6)]), row.plan_id ? '연결 해제' : '연결 안 함', chosen || row.plan_id);
    }
    if (plan) options(el('method'),Object.entries(methods),undefined,row.method);
    if (!linkOnly) el('memo').value = row.memo || '';
    const cancel = form.querySelector('[type=button]');
    const submit = form.querySelector('[type=submit]');
    if (previewOnly) {
      submit.disabled = true;
      submit.textContent = '미리보기 · 저장 불가';
    }
    let dirty = false;
    form.oninput = () => { dirty = true; };
    dialog.oncancel = event => {
      if ((!previewOnly && submit.disabled) || (dirty && !window.confirm('작성 중인 내용을 취소할까요?'))) event.preventDefault();
    };
    cancel.onclick = () => { if (!dirty || window.confirm('작성 중인 내용을 취소할까요?')) shell.close(dialog); };
    form.onsubmit = async event => {
      event.preventDefault();
      if (previewOnly || submit.disabled) return;
      const data = Object.fromEntries(new FormData(form));
      for (const k of ['target_price','stop_loss_price','account_id','plan_id']) if (data[k] === '') data[k] = null;
      if (linked) Object.assign(data,{owner:row.owner,account_id:row.account_id});
      if (linked && !fixed) data.market = row.market;
      if (!fixed) {
        data.code = data.code.trim().toUpperCase();
        data.currency = data.market === 'kr' ? 'KRW' : 'USD';
      }
      const controls = Array.from(form.elements).filter(c => !c.disabled);
      controls.forEach(c => { c.disabled = true; });
      try {
        if (await save(data)) shell.close(dialog);
      } catch (error) {
        form.querySelector('[role=alert]').textContent = error.message;
      } finally {
        controls.forEach(c => { c.disabled = false; });
      }
    };
    shell.openForm(dialog, () => {});
  }
  window.WealthTradeJournalView = Object.freeze({render,createTableMonitor,page,removalDialog,reviewDialog,planPicker,buyChart,editor,compatible,options,money});
})();
