(() => {
  'use strict';
  function render(node,data) {
    const esc=window.WealthFormat.escapeHtml;
    const won=value=>esc(window.WealthFormat.formatWon(Number(value)));
    node.innerHTML=`<div class="panel-head"><h3>${data.mode==='buy_only'?'매수 수량':'매도·매수 조정 수량'}</h3><span class="wealth-rb-result-badge">${data.target_reached?'목표 비중 달성 가능':'목표 편차 있음'}</span></div>
      <div class="wealth-rb-result-list">${data.rows.map(row=>`<div class="wealth-rb-result-row"><span class="wealth-rb-${row.sell_quantity?'sell':row.buy_quantity?'buy':'keep'}">${row.sell_quantity?'매도':row.buy_quantity?'매수':'유지'}</span><div><strong>${esc(row.name)}</strong><small>${row.before_quantity}주 → ${row.after_quantity}주 · 목표 ${Number(row.target_weight).toFixed(2)}%</small><small>현재 ${Number(row.before_weight).toFixed(2)}% → 계산 후 ${Number(row.after_weight).toFixed(2)}% · 편차 ${(Number(row.after_weight)-Number(row.target_weight)).toFixed(2)}%p</small></div><strong>${row.sell_quantity||row.buy_quantity}주</strong><strong>${won(row.trade_amount)}</strong></div>`).join('')}</div>
      ${window.WealthRebalancingAllocation.render(data)}
      <div class="wealth-rb-totals"><span>매도 <strong>${won(data.sell_amount)}</strong></span><span>매수 <strong>${won(data.buy_amount)}</strong></span><span>추정 비용 <strong>${won(data.estimated_cost)}</strong></span><span>잔여 현금 <strong>${won(data.remaining_cash)}</strong></span></div>
`;
    window.WealthRebalancingAllocation.bind(node);
  }
  window.WealthRebalancingResultView=Object.freeze({render});
})();
