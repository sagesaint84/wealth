(() => {
  'use strict';
  function create(app, getMode) {
    let tossRead = null;
    function tossIncomePanel(data) {
      const panel = document.getElementById('tossIncomeForecastDetail');
      if (!panel) return;
      panel.dataset.owner = app.currentOwner;
      panel.hidden = false;
      panel.replaceChildren();
      const add = (tag, text, parent = panel) => {
        const node = document.createElement(tag);
        node.textContent = text;
        parent.append(node);
        return node;
      };
      if (data.status !== 'ok') {
        add('p', ({config_required:'토스 OpenAPI 설정이 필요합니다.',
          account_mapping_required:'토스 API 계좌를 먼저 동기화하세요.'})[data.status] || '토스 입금 조회에 실패했습니다.');
        return;
      }
      if (currentDividendMode !== 'actual') {
        add('p', '기존 예상이 없는 종목·월에만 토스 입금 이력을 반영합니다.');
        return;
      }
      const c = data.live_wts_comparison;
      if (!c) {
        add('p', data.live_wts_status === 'runtime_confirmation_required'
          ? 'WTS 상태 확인 후 다시 조회하세요.' : 'WTS 실시간 조회에 실패했습니다.');
        return;
      }
      add('p', `${c.from_date} ~ ${c.to_date} · 일치 후보 ${c.candidate_matches}건 · API만 ${c.api_only}건 · WTS만 ${c.wts_only}건 · WTS 계좌 범위 미검증`);
      const wrap = add('div', '');
      wrap.className = 'toss-wts-table-wrap';
      const table = document.createElement('table');
      wrap.append(table);
      table.className = 'toss-wts-table';
      table.dataset.ui = 'table';
      const head = document.createElement('thead');
      const header = document.createElement('tr');
      for (const title of ['입금일','종목','유형','세후 금액','대조 상태']) add('th', title, header);
      head.append(header); table.append(head);
      const body = document.createElement('tbody'); table.append(body);
      for (const row of c.rows || []) {
        const tr = document.createElement('tr');
        const holding = (app.dashboard?.holdings || []).find(h =>
          window.WealthTossDividendReconciliation.code(h.code, row.currency) ===
          window.WealthTossDividendReconciliation.code(row.code, row.currency) && h.currency === row.currency);
        for (const value of [row.date, row.name || holding?.name || row.code || '계좌 이자',
          row.type === 'DIVIDEND' ? '배당' : '이자', row.currency + ' ' + row.amount,
          row.status + (row.count > 1 ? ' · ' + row.count + '건' : '')]) add('td', String(value), tr);
        body.append(tr);
      }
      if (!body.childElementCount) add('p', '최근 30일 대조 내역이 없습니다.');
      if (c.row_count > 100) add('p', '최근 100개 항목까지 표시합니다.');
    }

    async function loadTossIncome({show = false, force = false} = {}) {
      const owner = app.currentOwner;
      const panel = document.getElementById('tossIncomeForecastDetail');
      if (show && panel) {
        panel.dataset.owner = owner;
        panel.hidden = false;
        panel.textContent = '토스 API·WTS 대조 중…';
      }
      if (force || !tossRead || tossRead.owner !== owner || tossRead.epoch !== app.startupReadEpoch) {
        const promise = app.api(`/api/toss/income-forecast?owner=${encodeURIComponent(owner)}`, {cache:'no-store'});
        tossRead = {owner, epoch:app.startupReadEpoch, promise};
      }
      const read = tossRead;
      try {
        const data = await read.promise;
        if (owner !== app.currentOwner || read !== tossRead) return;
        if (panel && (getMode() === 'actual' || show)) tossIncomePanel(data);
      } catch {
        if (read === tossRead) tossRead = null;
        if ((show || getMode() === 'actual') && panel && owner === app.currentOwner) {
          panel.hidden = false;
          panel.textContent = '토스 API·WTS 대조에 실패했습니다.';
        }
      }
    }

    return {loadTossIncome};
  }
  window.WealthDividendApiComparison = Object.freeze({create});
})();
