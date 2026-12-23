(() => {
  'use strict';
  function create({getPortfolio}) {
    const model=window.WealthExitSimulationModel, esc=window.WealthFormat.escapeHtml;
    const won=n=>n==null?'—':Math.round(n).toLocaleString('ko-KR')+'원';
    const signed=n=>n==null?'—':(n>0?'+':n<0?'−':'')+won(Math.abs(n));
    const panel=document.createElement('article');
    panel.id='exitSimulationPanel'; panel.className='panel wealth-exit-simulation wealth-invest-hidden';
    panel.innerHTML=`<div class="panel-head wealth-ui-section-header" data-ui="section-header"><div class="wealth-rb-heading"><h2>손절·익절 계산기</h2><span class="wealth-rb-account-label" data-ex="account"></span></div><button class="button secondary" type="button" data-ex="reset">수량 초기화</button></div>
      <div class="wealth-ui-summary-grid wealth-rb-summary"><div><span>현재 계좌 평가액</span><strong data-ex="equity">—</strong></div><div><span>보유 평가손익</span><strong data-ex="unreal">—</strong></div><div><span>현재 현금</span><strong data-ex="cash">—</strong></div></div>
      <div class="wealth-ex-table"><table><thead><tr><th>종목</th><th>보유수량</th><th>평균매입가</th><th>현재가</th><th>평가손익</th><th>매도 수량</th><th>예상 실현손익</th></tr></thead><tbody data-ex="rows"></tbody></table></div>
      <details class="wealth-ui-details"><summary>수수료·세금</summary><div class="wealth-rb-fields"><label>매도 수수료율 (%)<input class="wealth-ui-input" data-ui="input" data-ex="fee" type="number" min="0" max="100" step="any" value="0"></label><label>매도세율 (%)<input class="wealth-ui-input" data-ui="input" data-ex="tax" type="number" min="0" max="100" step="any" value="0"></label></div><small class="wealth-ex-cost-note">입력한 비율을 모든 종목에 적용합니다.</small></details>
      <section class="wealth-ex-result"><h3>계산 결과</h3><div class="wealth-ui-summary-grid wealth-rb-summary"><div><span>실현 이익</span><strong data-ex="gain"></strong></div><div><span>실현 손실</span><strong data-ex="loss"></strong></div><div><span>순 실현손익 · 비용 차감</span><strong data-ex="net"></strong></div></div>
      <div class="wealth-ex-pnl-chart" data-ex="comparison" hidden>
        <div class="wealth-ex-chart-heading"><strong>종목별 실현손익</strong><small>비용 차감 전</small></div>
        <div class="wealth-ex-chart-axis"><span>손절 손실</span><span>0</span><span>익절 이익</span></div>
        <div data-ex="pnlBars"></div>
      </div>
      <div class="wealth-ex-results"><div><span>매도 대금</span><b data-ex="proceeds"></b></div><div><span>예상 비용</span><b data-ex="cost"></b></div><div><span>매도 후 현금</span><b data-ex="afterCash"></b></div><div><span>매도 후 보유 평가손익</span><b data-ex="remaining"></b></div><div><span>매도 후 계좌 평가액</span><b data-ex="afterEquity"></b></div><div><span>계좌 평가액 변화</span><b data-ex="delta"></b></div></div></section>
      <p class="wealth-help">현재가 체결 기준입니다. 해외 종목은 현재 환율로 환산합니다. 평가손익은 이미 계좌 평가액에 반영되며 매도 시 비용만큼 평가액이 감소합니다.</p>
      <p data-ex="status" class="wealth-help" role="status"></p>`;
    document.getElementById('rebalancingPanel').after(panel);
    const node=k=>panel.querySelector(`[data-ex="${k}"]`);
    const select=document.getElementById('holdingAccount');
    let snapshot=null, quantities={}, account='', portfolioOwner=null;
    const fmtQty=n=>n==null?'—':Number(n).toLocaleString('ko-KR',{maximumFractionDigits:8})+'주';
    const native=(n,c)=>n==null?'—':c==='USD'?'$'+n.toLocaleString('en-US',{maximumFractionDigits:4}):won(n);
    function paint(el,n) { el.textContent=signed(n);el.classList.toggle('wealth-ex-positive',n>0);el.classList.toggle('wealth-ex-negative',n<0); }
    function rate(k) { const el=node(k);return el.checkValidity()?Number(el.value)||0:0; }
    function update() {
      if (!snapshot) return;
      const result=model.calculate(snapshot,quantities,rate('fee'),rate('tax'));
      node('equity').textContent=won(result.equity);paint(node('unreal'),result.unrealized);
      node('cash').textContent=won(snapshot.cash);
      ['gain','loss','net'].forEach(k=>paint(node(k),result.complete?result[k]:null));
      node('proceeds').textContent=won(result.complete?result.proceeds:null);node('cost').textContent=won(result.complete?result.costs:null);
      node('afterCash').textContent=won(result.complete?result.afterCash:null);
      node('afterEquity').textContent=won(result.afterEquity);paint(node('remaining'),result.remaining);
      paint(node('delta'),result.equity==null?null:-result.costs);
      const selected=result.complete ? result.rows.filter(r=>r.quantity>0) : [];
      node('comparison').hidden=!selected.length;
      if (selected.length) {
        const max=Math.max(1,...selected.map(r=>Math.abs(r.realized)));
        const names=new Map(snapshot.holdings.map(h=>[h.id,h.name]));
        node('pnlBars').innerHTML=selected.map(r=>{
          const pct=Math.min(50,Math.abs(r.realized)/max*50);
          const side=r.realized<0?'loss':r.realized>0?'gain':'flat';
          return `<div class="wealth-ex-pnl-row"><span>${esc(names.get(r.id)||'종목')}</span>
            <div class="wealth-ex-pnl-track" aria-hidden="true"><i class="wealth-ex-pnl-fill is-${side}" style="width:${pct}%"></i></div>
            <b class="${side==='gain'?'wealth-ex-positive':side==='loss'?'wealth-ex-negative':''}">${signed(r.realized)}</b></div>`;
        }).join('');
      } else node('pnlBars').replaceChildren();
      result.rows.forEach(r=>{ const el=[...panel.querySelectorAll('[data-ex-result]')].find(e=>e.dataset.exResult===r.id);if(el)paint(el,r.net??null); });
      node('status').textContent=!result.complete?'매입가·현재가·환율이 없는 종목은 계산에서 제외됩니다.':snapshot.cash==null?'예수금 미확인으로 계좌 평가액을 표시할 수 없습니다.':(!node('fee').checkValidity()||!node('tax').checkValidity())?'비용률을 0~100%로 입력하세요.':'';
    }
    function render() {
      const portfolio=getPortfolio();
      if (portfolio?.owner !== portfolioOwner) { quantities={}; portfolioOwner=portfolio?.owner; }
      if (account!==select.value) { account=select.value;quantities={}; }
      snapshot=model.prepare(portfolio,account);
      node('account').textContent=select.selectedOptions[0]?.textContent.trim()||'계좌 미선택';
      if (!snapshot) { node('comparison').hidden=true;node('rows').replaceChildren();node('status').textContent='보유종목에서 계좌를 선택하세요.';
        ['equity','unreal','cash','gain','loss','net','proceeds','cost','afterCash','remaining','afterEquity','delta'].forEach(k=>node(k).textContent='—');return; }
      node('rows').innerHTML=snapshot.holdings.map(h=>{
        quantities[h.id]=Math.min(h.limit??0,Math.max(0,quantities[h.id]||0));
        const pl=h.valid?h.quantity*(h.price-h.average)*h.rate:null;
        return `<tr><td>${esc(h.name)}<small>${esc(String(h.code))}</small></td><td>${fmtQty(h.quantity)}</td><td>${native(h.average,h.currency)}</td><td>${native(h.price,h.currency)}</td><td class="${pl>0?'wealth-ex-positive':pl<0?'wealth-ex-negative':''}">${signed(pl)}</td><td><input class="wealth-ui-input" data-ui="input" type="number" min="0" max="${h.limit??0}" step="any" data-ex-qty="${esc(h.id)}" aria-label="${esc(h.name)} 매도 수량" value="${quantities[h.id]}" ${h.valid?'':'disabled'}></td><td data-ex-result="${esc(h.id)}"></td></tr>`;
      }).join('');
      update();
    }
    panel.addEventListener('input',e=>{
      const input=e.target;
      if(input.matches('[data-ex-qty]')) {
        const h=snapshot?.holdings.find(x=>x.id===input.dataset.exQty);
        if(h) quantities[h.id]=Math.min(h.limit??0,Math.max(0,Number(input.value)||0));
      }
      update();
    });
    panel.addEventListener('change',e=>{if(e.target.matches('[data-ex-qty]'))e.target.value=quantities[e.target.dataset.exQty]||0;});
    node('reset').onclick=()=>{quantities={};render();};
    select.addEventListener('change',render);
    new MutationObserver(render).observe(select,{childList:true,subtree:true});
    function reset(){node('comparison').hidden=true;snapshot=null;account='';portfolioOwner=null;quantities={};node('fee').value=node('tax').value='0';node('rows').replaceChildren();node('account').textContent='';node('status').textContent='';['equity','unreal','cash','gain','loss','net','proceeds','cost','afterCash','remaining','afterEquity','delta'].forEach(k=>node(k).textContent='—');}
    return {onTab(show){panel.classList.toggle('wealth-invest-hidden',!show);if(show)render();},onPortfolio:render,reset};
  }
  window.WealthExitSimulationController=Object.freeze({create});
})();
