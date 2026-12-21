(() => {
  'use strict';
  function create(parent) {
    const esc = window.WealthFormat.escapeHtml;
    const won = value => window.WealthFormat.formatWon(Number(value));
    const panel = document.createElement('article');
    panel.id = 'rebalancingPanel';
    panel.className = 'panel wealth-rebalancing wealth-invest-hidden';
    panel.innerHTML = `<div class="panel-head wealth-ui-section-header" data-ui="section-header"><h2>계좌 리밸런싱</h2><button type="button" class="button secondary" data-rb="reload">다시 불러오기</button></div>
      <form data-rb="form"><fieldset><div class="wealth-rb-fields wealth-ui-control-group">
      <label>계좌<select data-rb="account" class="wealth-ui-select" data-ui="select" aria-label="리밸런싱 계좌"></select></label>
      <label>추가 납입금 (원)<input class="wealth-ui-input" data-ui="input" name="deposit" type="number" min="0" step="1" value="0" required></label>
      <label>주문 가능 예수금 (원)<input class="wealth-ui-input" data-ui="input" name="available_cash" type="number" min="0" step="1" required></label>
      <label>최소 유지 현금 (원)<input class="wealth-ui-input" data-ui="input" name="minimum_cash" type="number" min="0" step="1" value="0" required></label></div>
      <div class="wealth-ui-summary-grid" data-rb="summary"></div>
      <details class="wealth-ui-details" data-ui="details"><summary>수수료·세금</summary><div class="wealth-rb-fields">
      <label>매수 비용 (%)<input class="wealth-ui-input" data-ui="input" name="buy_cost_percent" type="number" min="0" max="20" step="0.001" value="0"></label>
      <label>매도 비용 (%)<input class="wealth-ui-input" data-ui="input" name="sell_cost_percent" type="number" min="0" max="20" step="0.001" value="0"></label></div></details>
      <div class="wealth-rb-table" data-rb="targets" role="region" aria-label="종목별 목표 비중 표" tabindex="0"></div><p data-rb="total" class="wealth-help" role="status"></p>
      <div class="wealth-editor-actions"><button type="button" class="button secondary" data-rb="save">목표 저장</button><button type="submit" class="button primary">리밸런싱 계산</button></div>
      </fieldset></form><p data-rb="status" class="wealth-help" role="status" aria-live="polite"></p><section data-rb="result" hidden></section>`;
    document.getElementById('holdingsPanel').after(panel);
    const node = key => panel.querySelector(`[data-rb="${key}"]`);
    const form = node('form');
    function message(text) { window.WealthOperationFeedback.renderMessage(node('status'), text); }
    function clearResult() { node('result').replaceChildren(); node('result').hidden = true; }
    let baseTotal = null;
    function clearSnapshot() { baseTotal=null;node('targets').replaceChildren();node('summary').replaceChildren();node('total').textContent='';form.elements.available_cash.value=''; }
    function targets(snapshot) {
      const saved = new Map(snapshot.config.targets.map(row => [row.holding_id, row.weight]));
      const cash = snapshot.cash_krw;
      const market = snapshot.holdings.reduce((sum,h) => sum + Number(h.quantity) * Number(h.current_price), 0);
      const total = market + Number(cash ?? 0);
      const complete=snapshot.holdings.every(h=>h.quantity!=null && h.current_price!=null && Number.isFinite(Number(h.quantity)) && Number(h.quantity)>=0 && Number.isFinite(Number(h.current_price)) && Number(h.current_price)>0);
      baseTotal = cash == null || !complete ? null : total;
      node('targets').innerHTML = `<table><thead><tr><th>종목</th><th>보유수량</th><th>기준가격</th><th>평가금액</th><th>현재 비중</th><th>목표 비중 (%)</th><th>편차</th></tr></thead><tbody>${snapshot.holdings.map(h => {
        const price = Number(h.current_price);
        const priceOkay = h.current_price != null && Number.isFinite(price) && price > 0;
        return `<tr><td>${esc(h.name || h.code || '종목')}<small>${esc(h.code || '')}</small></td><td>${esc(String(h.quantity))}주</td><td>${priceOkay ? esc(won(price)) : '가격 미확인'}</td><td>${priceOkay ? esc(won(Number(h.quantity)*price)) : '—'}</td><td>${priceOkay && total > 0 && cash != null ? (Number(h.quantity)*price/total*100).toFixed(2)+'%' : '—'}</td><td><input class="wealth-ui-input" data-ui="input" data-input-variant="compact" type="number" data-weight="${esc(h.id)}" aria-label="${esc(h.name || h.code || '종목')} 목표 비중" min="0" max="100" step="0.01" required value="${esc(String(saved.get(h.id) ?? ''))}"></td><td data-deviation="${esc(h.id)}" data-current-weight="${priceOkay && total > 0 && cash != null ? Number(h.quantity)*price/total*100 : ''}">—</td></tr>`;
      }).join('')}<tr><td>현금</td><td>—</td><td>—</td><td>${cash == null ? '미확인' : esc(won(cash))}</td><td>${total > 0 && cash != null ? (Number(cash)/total*100).toFixed(2)+'%' : '—'}</td><td>0%</td><td>—</td></tr></tbody></table>`;
      form.elements.available_cash.value = cash == null ? '' : cash;
      updateTotal();
    }
    function targetValues() {
      return [...panel.querySelectorAll('[data-weight]')].map(input => ({holding_id:input.dataset.weight,weight:input.value}));
    }
    function updateTotal() {
      const deposit = Number(form.elements.deposit.value);
      node('summary').innerHTML = [['현재 평가금액',baseTotal],['추가 납입금',Number.isFinite(deposit) && deposit>=0 ? deposit : null],['계산 기준 총자산',baseTotal == null || !Number.isFinite(deposit) || deposit<0 ? null : baseTotal+deposit]].map(([title,value])=>`<div><span>${title}</span><strong>${value == null ? '—' : esc(won(value))}</strong></div>`).join('');
      for (const cell of panel.querySelectorAll('[data-deviation]')) {
        const input=[...panel.querySelectorAll('[data-weight]')].find(item=>item.dataset.weight===cell.dataset.deviation);
        cell.textContent=cell.dataset.currentWeight!=='' && input?.value!=='' && input?.checkValidity() ? ((Number(cell.dataset.currentWeight)-Number(input.value))>=0?'+':'')+(Number(cell.dataset.currentWeight)-Number(input.value)).toFixed(2)+'%p' : '—';
      }
      const inputs = [...panel.querySelectorAll('[data-weight]')];
      const total = inputs.reduce((sum,input) => sum + Number(input.value), 0);
      const complete = inputs.length && inputs.every(input => input.value !== '' && input.checkValidity());
      node('total').textContent = `목표 합계 ${total.toFixed(2)}%` + (complete && Math.abs(total-100)<0.000001 ? '' : ' · 모든 종목의 합계를 100%로 입력하세요.');
    }
    function result(data) {
      node('result').hidden = false;
      window.WealthRebalancingResultView.render(node('result'),data);
    }
    return {panel,node,form,message,clearResult,clearSnapshot,targets,targetValues,updateTotal,result};
  }
  window.WealthRebalancingView = Object.freeze({create});
})();
