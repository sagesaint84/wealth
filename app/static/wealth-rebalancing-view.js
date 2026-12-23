(() => {
  'use strict';
  function create(parent) {
    const esc = window.WealthFormat.escapeHtml;
    const won = value => window.WealthFormat.formatWon(Number(value));
    const panel = document.createElement('article');
    panel.id = 'rebalancingPanel';
    panel.className = 'panel wealth-rebalancing wealth-invest-hidden';
    panel.innerHTML = `<div class="panel-head wealth-ui-section-header" data-ui="section-header"><div class="wealth-rb-heading"><h2>계좌 리밸런싱</h2><span data-rb="account-label" class="wealth-rb-account-label" hidden></span></div><button type="button" class="button secondary" data-rb="reload">다시 불러오기</button></div>
      <form data-rb="form"><fieldset>
      <input type="hidden" data-rb="account">
      <div class="wealth-ui-summary-grid wealth-rb-summary" data-rb="summary">
      <div><span>현재 금액</span><strong data-rb="base">—</strong></div>
      <div><label for="rbDeposit">납입예정금액 (원)</label><input id="rbDeposit" class="wealth-ui-input" data-ui="input" data-korean-currency name="deposit" type="number" min="0" step="1" value="0" required></div>
      <div><span>총 금액</span><strong data-rb="grand">—</strong></div></div>
      <p data-rb="fx" class="wealth-help" hidden></p>
      <details class="wealth-ui-details" data-ui="details"><summary>수수료·세금</summary><div class="wealth-rb-fields">
      <label>매수 수수료율 (%)<input class="wealth-ui-input" data-ui="input" name="buy_cost_percent" type="number" min="0" max="20" step="0.001" value="0"></label>
      <label>매도 수수료율 (%)<input class="wealth-ui-input" data-ui="input" name="sell_cost_percent" type="number" min="0" max="20" step="0.001" value="0"></label>
      <label>매도세율 (%)<input class="wealth-ui-input" data-ui="input" name="sell_tax_percent" type="number" min="0" max="20" step="0.001" value="0"></label></div><small class="wealth-ex-cost-note">입력한 비율을 모든 종목에 적용합니다.</small></details>
      <div class="wealth-rb-table" data-rb="targets" role="region" aria-label="종목별 목표 비중 표" tabindex="0"></div><p data-rb="total" class="wealth-help" role="status"></p>
      <div class="wealth-editor-actions"><button type="button" class="button secondary" data-rb="save">목표 저장</button><button type="submit" class="button primary">리밸런싱 계산</button></div>
      </fieldset></form><p data-rb="status" class="wealth-help" role="status" aria-live="polite"></p><section data-rb="result" hidden></section>`;
    document.getElementById('holdingsPanel').after(panel);
    const node = key => panel.querySelector(`[data-rb="${key}"]`);
    const form = node('form');
    function message(text) { window.WealthOperationFeedback.renderMessage(node('status'), text); }
    function clearResult() { node('result').replaceChildren(); node('result').hidden = true; }
    let baseTotal = null;
    function clearSnapshot() { baseTotal=null;node('targets').replaceChildren();node('base').textContent='—';node('grand').textContent='—';node('total').textContent='';node('fx').hidden=true;node('fx').textContent=''; }
    function targets(snapshot) {
      const saved = new Map(snapshot.config.targets.map(row => [row.holding_id, row.weight]));
      const cash = snapshot.cash_krw;
      const market = snapshot.holdings.reduce((sum,h) => sum + Number(h.quantity) * Number(h.price_krw), 0);
      const total = market + Number(cash ?? 0);
      const complete=snapshot.holdings.every(h=>h.quantity!=null && h.price_krw!=null && Number.isFinite(Number(h.quantity)) && Number(h.quantity)>=0 && Number.isFinite(Number(h.price_krw)) && Number(h.price_krw)>0);
      baseTotal = cash == null || !complete ? null : total;
      node('targets').innerHTML = `<table><thead><tr><th>종목</th><th>보유수량</th><th>기준가격</th><th>평가금액</th><th>현재 비중</th><th>목표 비중 (%)</th><th>편차</th></tr></thead><tbody>${snapshot.holdings.map(h => {
        const price = Number(h.price_krw);
        const priceOkay = h.price_krw != null && Number.isFinite(price) && price > 0;
        const priceLabel = h.currency === 'USD' ? `$${Number(h.current_price).toLocaleString('en-US', {maximumFractionDigits:4})} · ${won(price)}` : won(price);
        return `<tr><td>${esc(h.name || h.code || '종목')}<small>${esc(h.code || '')}</small></td><td>${esc(String(h.quantity))}주</td><td>${priceOkay ? esc(priceLabel) : '가격 미확인'}</td><td>${priceOkay ? esc(won(Number(h.quantity)*price)) : '—'}</td><td>${priceOkay && total > 0 && cash != null ? (Number(h.quantity)*price/total*100).toFixed(2)+'%' : '—'}</td><td><input class="wealth-ui-input" data-ui="input" data-input-variant="compact" type="number" data-weight="${esc(h.id)}" aria-label="${esc(h.name || h.code || '종목')} 목표 비중" min="0" max="100" step="0.01" required value="${esc(String(saved.get(h.id) ?? ''))}"></td><td data-deviation="${esc(h.id)}" data-current-weight="${priceOkay && total > 0 && cash != null ? Number(h.quantity)*price/total*100 : ''}">—</td></tr>`;
      }).join('')}<tr><td>현금</td><td>—</td><td>—</td><td>${cash == null ? '미확인' : esc(won(cash))}</td><td>${total > 0 && cash != null ? (Number(cash)/total*100).toFixed(2)+'%' : '—'}</td><td><input class="wealth-ui-input" data-ui="input" data-input-variant="compact" type="number" data-cash-weight aria-label="현금 목표 비중" min="0" max="100" step="0.01" required value="${esc(String(snapshot.config.cash_weight ?? 0))}"></td><td data-cash-deviation data-current-weight="${total > 0 && cash != null ? Number(cash)/total*100 : ''}">—</td></tr></tbody></table>`;
      node('fx').hidden=!snapshot.usd_krw_rate;
      node('fx').textContent=snapshot.usd_krw_rate ? `적용 환율 1 USD = ${Number(snapshot.usd_krw_rate).toLocaleString('ko-KR')}원` : '';
      updateTotal();
    }
    function targetValues() {
      return [...panel.querySelectorAll('[data-weight]')].map(input => ({holding_id:input.dataset.weight,weight:input.value}));
    }
    function cashWeight() { return panel.querySelector('[data-cash-weight]')?.value ?? '0'; }
    function updateTotal() {
      const deposit = Number(form.elements.deposit.value);
      node('base').textContent = baseTotal == null ? '—' : won(baseTotal);
      node('grand').textContent = baseTotal == null || !Number.isFinite(deposit) || deposit<0 ? '—' : won(baseTotal+deposit);
      for (const cell of panel.querySelectorAll('[data-deviation]')) {
        const input=[...panel.querySelectorAll('[data-weight]')].find(item=>item.dataset.weight===cell.dataset.deviation);
        cell.textContent=cell.dataset.currentWeight!=='' && input?.value!=='' && input?.checkValidity() ? ((Number(cell.dataset.currentWeight)-Number(input.value))>=0?'+':'')+(Number(cell.dataset.currentWeight)-Number(input.value)).toFixed(2)+'%p' : '—';
      }
      const cashCell=panel.querySelector('[data-cash-deviation]');
      if (cashCell) {
        const diff=Number(cashCell.dataset.currentWeight)-Number(cashWeight());
        cashCell.textContent=cashCell.dataset.currentWeight!=='' && cashWeight()!=='' ? (diff>=0?'+':'')+diff.toFixed(2)+'%p' : '—';
      }
      const inputs = [...panel.querySelectorAll('[data-weight]')];
      const total = inputs.reduce((sum,input) => sum + Number(input.value), Number(cashWeight()));
      const complete = inputs.length && [...inputs,...panel.querySelectorAll('[data-cash-weight]')].every(input => input.value !== '' && input.checkValidity());
      const valid = complete && Math.abs(total-100)<0.000001;
      node('total').textContent = valid ? '' : '현금을 포함한 목표 비중 합계를 100%로 입력하세요.';
      node('total').hidden = valid;
    }
    function result(data) {
      node('result').hidden = false;
      window.WealthRebalancingResultView.render(node('result'),data);
    }
    return {panel,node,form,message,clearResult,clearSnapshot,targets,targetValues,cashWeight,updateTotal,result};
  }
  window.WealthRebalancingView = Object.freeze({create});
})();
