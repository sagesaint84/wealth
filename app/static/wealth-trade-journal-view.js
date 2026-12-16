(() => {
  'use strict';
  const esc = value => window.WealthFormat.escapeHtml(String(value ?? ''));
  const methods = { unknown: '미지정', general: '일반', recurring: '자동 모으기' };
  const states = { new: '미저장', saved: '이미 저장됨', update: '부분 체결 갱신 필요', review: '확인 필요' };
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
  const stock = r => '<span class="journal-stock"><strong>' + esc(r.name || '종목명 미확인') +
    '</strong><small>' + esc(r.code) + ' · ' + (r.market === 'kr' ? '국내' : '미국') + '</small></span>';
  const detailFields = (r, plan) => [
    ['주문 접수(KST)',r.order_day + ' ' + (r.order_time || '미확인')],
    ['최종 체결(KST)',r.filled_at || '미확인'], ['결제 예정일',r.settlement_day || '미확인'],
    ['평균 체결단가',money(r.average_price,r.currency)], ['수수료',money(r.commission,r.currency)],
    ['세금',money(r.tax,r.currency)], ['상태',r.status_label || '미확인'],
    ['가족',r.owner || '귀속 미확인'], ['투자 방식',methods[r.method] || '미지정'],
    ['연결 계획',plan ? plan.name + ' · ' + plan.created_at.slice(0,10) : '없음'],
    ['목표가',plan ? money(plan.target_price,plan.currency) : '—'],
    ['손절가',plan ? money(plan.stop_loss_price,plan.currency) : '—']
  ];
  function cardDetailText(fields) {
    const [order,fill,settlement,price,fee,tax,status,owner,method,plan,target,stop] = fields;
    const linked = plan[1] === '없음' ? '연결된 계획 없음' :
      plan.join(' ') + ' · 목표 ' + target[1] + ' · 손절 ' + stop[1];
    return esc([order[0].replace('(KST)','') + ' ' + order[1] + ' KST',
      ...[fill,settlement,price,fee,tax].map(pair => pair.join(' ')),
      status[1], owner[1] === '귀속 미확인' ? '가족 귀속 미확인' : owner[1], method.join(' '), linked].join('\n'));
  }
  function tableRows({cells,fields,id,open,label}) {
    const toggle = '<button type="button" class="button text compact journal-toggle" data-journal-detail ' +
      'aria-expanded="' + open + '" aria-controls="' + id + '" aria-label="상세 정보 · ' + label + '">상세 정보</button>';
    const grid = fields.map(([key,value]) => '<div><dt>' + esc(key) + '</dt><dd>' + esc(value) + '</dd></div>').join('');
    return '<tr>' + cells.map((v,i) => '<td>' + v + (i === columns.length-1 ? toggle : '') + '</td>').join('') +
      '</tr><tr class="journal-detail" id="' + id + '"' + (open ? '' : ' hidden') + '><td colspan="' + columns.length +
      '"><dl aria-label="' + label + ' 상세">' + grid + '</dl></td></tr>';
  }
  const edit = (r, label) => '<button type="button" class="button text compact" data-edit="' + esc(r.id) + '">' + label + '</button>';

  function compatible(plan, row) {
    return ['owner','market','currency','code'].every(k => plan[k] === row[k]) &&
      (plan.account_id === null || plan.account_id === row.account_id);
  }

  function recordActions(row, plan) {
    const label = plan ? plan.name + ' · ' + plan.created_at.slice(0,10) + ' · ' + plan.id.slice(0,6) : '';
    return '<span class="journal-memo">' + esc(row.memo || '—') + '</span>' +
      (plan ? '<small>연결됨 · ' + esc(label) + '</small>' : '') +
      '<div class="journal-actions"><small>투자 방식</small><select class="wealth-ui-select" data-ui="select" data-method="' +
      esc(row.id) + '" aria-label="' + esc(row.order_day + ' ' + row.code + ' ' + row.account + ' 투자 방식') + '"></select>' +
      (!row.plan_id ? '<button type="button" class="button text compact wealth-ui-button" data-ui="button" data-plan-for="' +
        esc(row.id) + '">투자계획 작성</button>' : '') +
      edit(row, row.plan_id ? '메모·계획 변경' : '메모·기존 계획 연결') + '</div>';
  }

  function render(output, rows, plans, importing, selected, sort, direction) {
    const bulk = importing ? '<input type="checkbox" id="tradeSelectAll" aria-label="조회된 저장 가능 거래 전체 선택" aria-describedby="tradeSelectHint"> ' : '';
    const heading = window.WealthSortableTableView.createHeadingRenderer('data-trade-sort', sort, direction);
    const expanded = new Set(Array.from(output.querySelectorAll('.journal-detail:not([hidden])'), el => el.id));
    const entries = rows.map(r => {
      const plan = plans.find(p => p.id === r.plan_id);
      const display = plan ? {...r, name:r.name || plan.name, sector:r.sector || (plan.sector && plan.sector + ' (계획)')} : r;
      const select = importing ? '<input type="checkbox" data-trade-fill="' + esc(r.selection_key) +
        '" aria-label="' + esc(r.code + ' ' + r.order_day + ' ' + r.order_time + ' 주문 선택') + '"' +
        (selected.has(r.selection_key) ? ' checked' : '') + '> ' : '';
      const badge = r.side === 'buy' ? '매수' : r.side === 'sell' ? '매도' : '미확인';
      const memo = importing ? states[r.import_status] || states.review :
        recordActions(r,plan);
      const sector = esc(display.sector || '미확인');
      const cells = [select + esc(r.order_day), esc(r.account || '계좌 미확인'), stock(display),
        '<span class="sector-badge" title="' + sector + '">' + sector + '</span>',
        '<span class="trade-side" data-side="' + esc(r.side) + '">' + badge + '</span> ' + esc(r.quantity ?? '미확인') + '주',
        esc(money(r.amount,r.currency)), memo];
      const id = 'journal-detail-' + (importing ? 'order-' + esc(r.selection_key) : 'record-' + esc(r.id));
      return {cells,fields:[...detailFields(r,plan),['섹터',display.sector || '미확인']],id,open:expanded.has(id),label:esc(r.code + ' ' + r.order_day + ' ' + (r.order_time || ''))};
    });
    output.innerHTML = '<div class="trade-journal-table"><table class="detail-table toss-wts-table" aria-label="주문별 체결 집계"><thead><tr>' +
      columns.map(([k,t]) => heading(k,(k === 'order_day' ? bulk : '') + '<button type="button" class="button text compact" data-sort-trade="' + k + '">' + t + '</button>')).join('') +
      '</tr></thead><tbody>' + entries.map(tableRows).join('') +
      '</tbody></table></div><div class="trade-journal-cards">' + entries.map(({cells:c,fields}) =>
        '<article class="trade-fill-card"><header>' + c[0] + ' · ' + c[1] + '</header><header><div>' + c[2] + '</div>' + c[3] +
        '</header><dl><div><dt>체결수량</dt><dd>' + c[4] + '</dd></div><div><dt>체결금액</dt><dd>' + c[5] +
        '</dd></div></dl><footer>' + c[6] + '<details><summary>상세 정보</summary><p>' +
        cardDetailText(fields) + '</p></details></footer></article>').join('') + '</div>';
    if (!importing) {
      const values = new Map(rows.map(row => [row.id,row.method]));
      output.querySelectorAll('select[data-method]').forEach(select => {
        if (select.closest('table')) select.dataset.selectVariant = 'compact';
        options(select,Object.entries(methods),undefined,values.get(select.dataset.method));
      });
    }
  }

  function renderPlans(output, rows) {
    output.innerHTML = '<div class="journal-plans">' + rows.map(r =>
      '<article class="trade-fill-card"><header><div>' + stock(r) + '</div>' + esc(r.status) + ' · ' + esc(methods[r.method]) +
      '</header><small>' + esc([r.owner,r.account,r.sector || '섹터 미확인'].join(' · ')) + '</small><dl>' +
      '<div><dt>목표가</dt><dd>' + esc(money(r.target_price,r.currency)) + '</dd></div><div><dt>손절가</dt><dd>' +
      esc(money(r.stop_loss_price,r.currency)) + '</dd></div></dl><p>' + esc(r.reason) + '</p><p>' + esc(r.memo) +
      '</p><footer>' + esc(r.created_at.slice(0,10)) + edit(r, '계획 수정') + '</footer></article>').join('') + '</div>';
  }

  function editor({plan, row, linked = false, owners, preselected, accounts, plans, previewOnly, save}) {
    const shell = window.WealthDialogShell;
    const dialog = shell.ensure({id:'journalEditor', labelledBy:'journalEditorTitle'});
    dialog.classList.add('journal-editor');
    const fixed = !!row.id;
    const field = (label, name, attrs = '') => '<label>' + label + '<input class="wealth-ui-input" data-ui="input" name="' + name + '" ' + attrs + '></label>';
    const select = (label,name) => '<label>' + label + '<select class="wealth-ui-select" data-ui="select" name="' + name + '"></select></label>';
    const area = (label,name) => '<label>' + label + '<textarea name="' + name + '" maxlength="2000" rows="3"></textarea></label>';
    dialog.innerHTML = '<form><h2 id="journalEditorTitle">' + (plan ? fixed ? '투자계획 수정' : '투자계획 작성' : '메모·투자계획 연결') + '</h2>' +
      (plan ? select('가족','owner') + select(linked ? '거래 계좌' : '계좌 (선택)','account_id') : '') +
      (fixed ? stock(row) + (plan ? '' : '<small>' + esc(row.owner + ' · ' + row.account) + '</small>') :
        select('시장','market') +
        field('종목코드 · 티커','code','required maxlength="20" placeholder="005930 / AAPL"') + field('종목명','name','required maxlength="120"') + field('섹터','sector','maxlength="120"')) +
      (plan ? '<div class="journal-prices">' + field('목표가','target_price','inputmode="decimal" maxlength="25"') +
        field('손절가','stop_loss_price','inputmode="decimal" maxlength="25"') + '</div><small data-hint></small>' +
        select('계획 상태','status') + area('매수 근거','reason') : select('연결할 투자계획','plan_id')) +
      select('투자 방식','method') + area('메모','memo') + '<p role="alert"></p><div class="trade-date-bar">' +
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
        for (const k of ['owner','account_id','market']) el(k).disabled = true;
        for (const k of ['code','name','sector']) el(k).value = row[k] || '';
        el('code').readOnly = true;
        form.querySelector('[type=submit]').textContent = '저장 후 연결';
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
    } else {
      options(el('plan_id'),plans.filter(p => compatible(p,row)).map(p => [p.id,p.name + ' · ' + p.created_at.slice(0,10) +
          ' · ' + p.status + ' · ' + p.id.slice(0,6)]), row.plan_id ? '연결 해제' : '연결 안 함', row.plan_id);
    }
    options(el('method'),Object.entries(methods),undefined,row.method);
    el('memo').value = row.memo || '';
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
      if (linked) Object.assign(data,{owner:row.owner,account_id:row.account_id,market:row.market});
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
  window.WealthTradeJournalView = Object.freeze({render,renderPlans,editor,compatible,options,states,money});
})();
