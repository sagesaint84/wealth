(() => {
  'use strict';
  function create(parent) {
    const esc = window.WealthFormat.escapeHtml;
    const won = value => window.WealthFormat.formatWon(Number(value));
    const panel = document.createElement('article');
    panel.id = 'rebalancingPanel';
    panel.className = 'panel wealth-rebalancing wealth-invest-hidden';
    panel.innerHTML = `<div class="panel-head wealth-ui-section-header" data-ui="section-header"><h2>계좌 리밸런싱</h2><button type="button" class="button secondary" data-rb="reload">다시 불러오기</button></div>
      <form data-rb="form"><fieldset><div class="wealth-rb-fields">
      <label>계좌<select data-rb="account" class="wealth-ui-select" data-ui="select" aria-label="리밸런싱 계좌"></select></label>
      <label>추가 납입금 (원)<input name="deposit" type="number" min="0" step="1" value="0" required></label>
      <label>주문 가능 예수금 (원)<input name="available_cash" type="number" min="0" step="1" required></label>
      <label>최소 유지 현금 (원)<input name="minimum_cash" type="number" min="0" step="1" value="0" required></label></div>
      <p data-rb="mode" class="wealth-help" role="status">매수만으로 조정할 수 있으면 매도를 생략하고, 필요하면 매도·매수를 함께 계산합니다.</p>
      <p data-rb="snapshot" class="wealth-help"></p>
      <details><summary>수수료·세금 추정 설정</summary><div class="wealth-rb-fields">
      <label>매수 비용 (%)<input name="buy_cost_percent" type="number" min="0" max="20" step="0.001" value="0"></label>
      <label>매도 비용 (%)<input name="sell_cost_percent" type="number" min="0" max="20" step="0.001" value="0"></label></div></details>
      <div class="wealth-rb-table" data-rb="targets" role="region" aria-label="종목별 목표 비중 표" tabindex="0"></div><p data-rb="total" class="wealth-help" role="status"></p>
      <label class="wealth-rb-check"><input name="cash_confirmed" type="checkbox">예수금·기준가격·주문 가능 수량을 확인했습니다.</label>
      <label class="wealth-rb-check" data-rb="sale-check"><input name="sale_proceeds_confirmed" type="checkbox">매도 가능 수량과 매도대금으로 매수 가능한지 확인했습니다.</label>
      <div class="wealth-editor-actions"><button type="button" class="button secondary" data-rb="save">목표 저장</button><button type="submit" class="button primary">리밸런싱 계산</button></div>
      </fieldset></form><p data-rb="status" class="wealth-help" role="status" aria-live="polite"></p><section data-rb="result" hidden></section>`;
    parent.append(panel);
    const node = key => panel.querySelector(`[data-rb="${key}"]`);
    const form = node('form');
    function message(text) { window.WealthOperationFeedback.renderMessage(node('status'), text); }
    function clearResult() { node('result').replaceChildren(); node('result').hidden = true; }
    function mode() {
      node('sale-check').hidden = false;
    }
    function targets(snapshot) {
      const saved = new Map(snapshot.config.targets.map(row => [row.holding_id, row.weight]));
      const cash = snapshot.cash_krw;
      const market = snapshot.holdings.reduce((sum,h) => sum + Number(h.quantity) * Number(h.current_price), 0);
      const total = market + Number(cash ?? 0);
      node('targets').innerHTML = `<table><thead><tr><th>종목</th><th>보유수량</th><th>기준가격</th><th>현재 비중</th><th>목표 비중 (%)</th></tr></thead><tbody>${snapshot.holdings.map(h => {
        const price = Number(h.current_price);
        const priceOkay = h.current_price != null && Number.isFinite(price) && price > 0;
        return `<tr><td>${esc(h.name || h.code || '종목')}<small>${esc(h.code || '')}${h.price_updated_at ? ' · ' + esc(h.price_updated_at) : ' · 시세 시각 미확인'}</small></td><td>${esc(String(h.quantity))}주</td><td>${priceOkay ? esc(won(price)) : '가격 미확인'}</td><td>${priceOkay && total > 0 && cash != null ? (Number(h.quantity)*price/total*100).toFixed(2)+'%' : '—'}</td><td><input type="number" data-weight="${esc(h.id)}" aria-label="${esc(h.name || h.code || '종목')} 목표 비중" min="0" max="100" step="0.01" required value="${esc(String(saved.get(h.id) ?? ''))}"></td></tr>`;
      }).join('')}<tr><td>현금</td><td>—</td><td>${cash == null ? '미확인' : esc(won(cash))}</td><td>${total > 0 && cash != null ? (Number(cash)/total*100).toFixed(2)+'%' : '—'}</td><td>목표 0% · 잔여 현금 별도 표시</td></tr></tbody></table>`;
      form.elements.available_cash.value = cash == null ? '' : cash;
      form.elements.cash_confirmed.checked = false;
      form.elements.sale_proceeds_confirmed.checked = false;
      node('snapshot').textContent = '조회 시각 ' + new Date(snapshot.snapshot_at).toLocaleString('ko-KR') + ' · 추가 납입금은 현재 잔고에 포함되지 않은 예정 금액입니다.';
      updateTotal(); mode();
    }
    function targetValues() {
      return [...panel.querySelectorAll('[data-weight]')].map(input => ({holding_id:input.dataset.weight,weight:input.value}));
    }
    function updateTotal() {
      const inputs = [...panel.querySelectorAll('[data-weight]')];
      const total = inputs.reduce((sum,input) => sum + Number(input.value), 0);
      const complete = inputs.length && inputs.every(input => input.value !== '' && input.checkValidity());
      node('total').textContent = `목표 합계 ${total.toFixed(2)}%` + (complete && Math.abs(total-100)<0.000001 ? '' : ' · 모든 종목의 합계를 100%로 입력하세요.');
    }
    function result(data) {
      node('result').hidden = false;
      node('result').innerHTML = `<div class="panel-head"><h3>${data.mode === 'buy_only' ? '매수 수량' : '매도·매수 조정 수량'}</h3><span>${data.target_reached ? '목표 비중 달성 가능' : '목표 편차 있음'}</span></div><p class="wealth-help">${esc(data.selection_reason)}</p><p>현재 총자산 ${esc(won(data.before_total))} → 계산 후 ${esc(won(data.after_total))}</p>
        <div class="wealth-rb-table" role="region" aria-label="리밸런싱 주문 수량과 비중 비교 표" tabindex="0"><table><thead><tr><th>종목</th><th>구분</th><th>주문수량</th><th>예상금액</th><th>계산 후 수량</th><th>현재 → 계산 후</th></tr></thead><tbody>${data.rows.map(row => {
          const action = row.sell_quantity ? '매도' : row.buy_quantity ? '매수' : '유지';
          return `<tr><td>${esc(row.name)}</td><td><span class="wealth-rb-${row.sell_quantity ? 'sell' : row.buy_quantity ? 'buy' : 'keep'}">${action}</span></td><td>${row.sell_quantity || row.buy_quantity}주</td><td>${esc(won(row.trade_amount))}</td><td>${row.after_quantity}주</td><td>${Number(row.before_weight).toFixed(2)}% → ${Number(row.after_weight).toFixed(2)}%<small>목표 ${Number(row.target_weight).toFixed(2)}% · 편차 ${(Number(row.after_weight)-Number(row.target_weight)).toFixed(2)}%p</small><div class="wealth-rb-bar"><i style="width:${Math.max(0,Math.min(100,Number(row.after_weight)))}%"></i></div></td></tr>`;
        }).join('')}</tbody></table></div><div class="wealth-rb-totals"><span>매도 <strong>${esc(won(data.sell_amount))}</strong></span><span>매수 <strong>${esc(won(data.buy_amount))}</strong></span><span>추정 비용 <strong>${esc(won(data.estimated_cost))}</strong></span><span>잔여 현금 <strong>${esc(won(data.remaining_cash))}</strong></span></div>
        <p class="wealth-help">${data.warnings.map(esc).join(' ')}</p><p class="wealth-help">정수 주수 근사 계산 · 실제 주문은 실행하지 않습니다.</p>`;
    }
    return {panel,node,form,message,clearResult,mode,targets,targetValues,updateTotal,result};
  }
  window.WealthRebalancingView = Object.freeze({create});
})();
