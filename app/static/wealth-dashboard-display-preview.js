// Read-only display projections for dashboard-backed asset panels.
(() => {
  'use strict';
  const panels = {
    catPanelSecurities: [['accounts','증권계좌','market_value_krw']],
    catPanelBanking: [['bank_accounts','자유통장','balance'],['savings_accounts','예·적금','current_paid_amount'],['loan_accounts','대출','current_balance']],
    catPanelInsurance: [['insurance_accounts','연금·보험','total_paid_amount']],
    catPanelRealEstate: [['real_estates','부동산','current_price']],
    catPanelTax: [['accounts','증권계좌','market_value_krw']],
  };
  function project(data, owner, isTax) {
    const result = {};
    for (const [panel, groups] of Object.entries(panels)) {
      result[panel] = groups.flatMap(([key, label, amount]) => (data[key] || [])
        .filter(row => owner === '모두' || row.owner === owner || row.ownerships?.some(part => part.owner === owner))
        .filter(row => panel !== 'catPanelTax' || isTax(row))
        .map(row => ({label, name: row.name || row.product_name || row.bank_name || row.broker || label,
          owner: row.owner || '모두', amount: Number.isFinite(Number(row[amount])) ? Number(row[amount]) : null})));
    }
    return result;
  }
  function clear(panelId) {
    const panel = document.getElementById(panelId);
    if (!panel) return;
    panel.classList.remove('wealth-display-preview');
    panel.querySelector(':scope > .wealth-cached-panel')?.remove();
  }
  const independentPanels = ['realizedPnlPanel','dividendPanel','ledgerSectionPanel','ipoPanel','bucketPanel','tradeJournalPanel'];
  function projectRows(rows) {
    return (Array.isArray(rows) ? rows : []).map(row => ({
      date: row.subscription_start ? `${row.subscription_start} ~ ${row.subscription_end || '미정'}` : row.date || row.order_day || row.subscription_start_date || '',
      name: row.name || row.stock_name || row.company_name || row.product_name || row.category || row.title || row.code || '',
      code: row.code || row.stock_code || '', type: row.type || '',
      currency: row.pnl_krw != null || row.amount_krw != null || row.total_krw != null ? 'KRW' : row.currency || 'KRW',
      amount: row.pnl_krw ?? row.amount_krw ?? row.amount ?? row.net_amount ?? row.total_krw ?? null,
    }));
  }
  function showRows(panelId, rows, state = 'loading') {
    if (!independentPanels.includes(panelId)) return;
    clear(panelId);
    const panel = document.getElementById(panelId);
    if (!panel || !Array.isArray(rows?.data)) return;
    const box = document.createElement('div');
    box.className = 'wealth-cached-panel';
    const status = document.createElement('p');
    status.className = 'wealth-help';
    status.setAttribute('role', 'status');
    status.textContent = '저장된 자료 · ' + new Date(rows.at).toLocaleString('ko-KR') +
      (state === 'error' ? ' · 최신 조회 실패' : ' · 최신 자료 확인 중');
    box.append(status);
    for (const row of rows.data) {
      const item = document.createElement('p');
      item.textContent = [row.date,row.name,row.code,row.type,row.amount == null ? '' :
        Number(row.amount).toLocaleString('ko-KR') + ' ' + row.currency].filter(Boolean).join(' · ');
      box.append(item);
    }
    if (!rows.data.length) box.append(document.createTextNode('저장된 항목이 없습니다.'));
    if (state === 'error') {
      const retry = document.createElement('button');
      retry.type = 'button'; retry.className = 'button secondary'; retry.textContent = '다시 시도';
      retry.addEventListener('click', () => location.reload());
      box.append(retry);
    }
    panel.append(box);
    panel.classList.add('wealth-display-preview');
  }
  function show(snapshot, state = 'loading') {
    for (const panelId of Object.keys(panels)) {
      clear(panelId);
      const panel = document.getElementById(panelId);
      const rows = snapshot?.data?.[panelId];
      if (!panel || !Array.isArray(rows)) continue;
      const box = document.createElement('div');
      box.className = 'wealth-cached-panel';
      const status = document.createElement('p');
      status.className = 'wealth-help';
      status.setAttribute('role', 'status');
      status.textContent = '저장된 자료 · ' + new Date(snapshot.at).toLocaleString('ko-KR') +
        (state === 'error' ? ' · 최신 조회 실패' : ' · 최신 자료 확인 중');
      box.append(status);
      for (const row of rows) {
        const item = document.createElement('p');
        item.textContent = `${row.label} · ${row.name} (${row.owner}) · ${row.amount == null ? '—' : row.amount.toLocaleString('ko-KR') + '원'}`;
        box.append(item);
      }
      if (!rows.length) {
        const empty = document.createElement('p');
        empty.textContent = '저장된 항목이 없습니다.';
        box.append(empty);
      }
      panel.append(box);
      panel.classList.add('wealth-display-preview');
    }
  }
  window.WealthDashboardDisplayPreview = Object.freeze({project, show, clear, projectRows, showRows,
    clearAll: () => [...Object.keys(panels), ...independentPanels].forEach(clear)});
})();
