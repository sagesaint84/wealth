(() => {
  'use strict';
  function render(node,data) {
    const esc=window.WealthFormat.escapeHtml;
    const won=value=>esc(window.WealthFormat.formatWon(Number(value)));
    const width=value=>Math.max(0,Math.min(100,Number(value)||0));
    const bar=key=>data.rows.map((row,i)=>`<i class="wealth-rb-segment" style="--segment-index:${i%6};width:${width(row[key])}%" title="${esc(row.name)} ${Number(row[key]).toFixed(2)}%"></i>`).join('') +
      (data[key==='before_weight'?'cash_before_weight':'cash_after_weight'] == null ? '' :
        `<i class="wealth-rb-cash-segment" style="width:${width(data[key==='before_weight'?'cash_before_weight':'cash_after_weight'])}%" title="현금 ${Number(data[key==='before_weight'?'cash_before_weight':'cash_after_weight']).toFixed(2)}%"></i>`);
    node.innerHTML=`<div class="panel-head"><h3>${data.mode==='buy_only'?'매수 수량':'매도·매수 조정 수량'}</h3><span class="wealth-rb-result-badge">${data.target_reached?'목표 비중 달성 가능':'목표 편차 있음'}</span></div>
      <div class="wealth-rb-result-list">${data.rows.map(row=>`<div class="wealth-rb-result-row"><span class="wealth-rb-${row.sell_quantity?'sell':row.buy_quantity?'buy':'keep'}">${row.sell_quantity?'매도':row.buy_quantity?'매수':'유지'}</span><div><strong>${esc(row.name)}</strong><small>${row.before_quantity}주 → ${row.after_quantity}주 · 목표 ${Number(row.target_weight).toFixed(2)}%</small><small>현재 ${Number(row.before_weight).toFixed(2)}% → 계산 후 ${Number(row.after_weight).toFixed(2)}% · 편차 ${(Number(row.after_weight)-Number(row.target_weight)).toFixed(2)}%p</small></div><strong>${row.sell_quantity||row.buy_quantity}주</strong><strong>${won(row.trade_amount)}</strong></div>`).join('')}</div>
      <div class="wealth-rb-comparison"><div><span>현재</span><div class="wealth-rb-stack" role="img" aria-label="현재 종목별 비중">${bar('before_weight')}</div></div><div><span>계산 후</span><div class="wealth-rb-stack" role="img" aria-label="계산 후 종목별 비중">${bar('after_weight')}</div></div></div>
      <div class="wealth-rb-totals"><span>매도 <strong>${won(data.sell_amount)}</strong></span><span>매수 <strong>${won(data.buy_amount)}</strong></span><span>추정 비용 <strong>${won(data.estimated_cost)}</strong></span><span>잔여 현금 <strong>${won(data.remaining_cash)}</strong></span></div>
      <p class="wealth-help">${(data.warnings||[]).map(esc).join(' ')}</p><small class="wealth-help">모의 계산 · 실제 주문은 실행하지 않습니다.</small>`;
  }
  window.WealthRebalancingResultView=Object.freeze({render});
})();
