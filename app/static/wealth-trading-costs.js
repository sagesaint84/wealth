(() => {
  'use strict';
  function create({session,getPortfolio}) {
    const esc=window.WealthFormat.escapeHtml;
    let config=null, generation=0;
    const dialog=document.createElement('dialog');
    dialog.className='wealth-cost-dialog';
    dialog.innerHTML=`<form><h3>수수료·세금 설정</h3>
      <label>계좌 <select class="wealth-ui-select" data-ui="select" data-cost="account"></select></label>
      <div data-cost="fields"></div><p data-cost="status" role="status"></p>
      <div class="wealth-editor-actions"><button type="button" class="button secondary wealth-ui-button" data-ui="button" data-cost="close">닫기</button>
      <button type="submit" class="button primary wealth-ui-button" data-ui="button">저장</button></div></form>`;
    document.body.append(dialog);
    const node=k=>dialog.querySelector(`[data-cost="${k}"]`);
    const defaults=()=>({buy:'0',sell:'0',tax:'0'});
    function resolve(account,id) { return config?.holdings?.[String(id)] || config?.accounts?.[String(account)] || defaults(); }
    async function load() {
      const owner=session.capture(), version=++generation;
      if (!owner) return;
      const response=await fetch('/api/trading-costs',{signal:owner.signal,cache:'no-store'});
      if (!response.ok) throw Error('비용 설정을 불러오지 못했습니다.');
      const data=await response.json();
      if (session.isCurrent(owner) && version===generation) { config=data; window.dispatchEvent(new Event('wealth:trading-costs')); }
    }
    let draft=null;
    function fields() {
      const id=node('account').value;
      const holdings=(getPortfolio()?.holdings || []).filter(h=>String(h.account_id)===id);
      const inputs=(values)=>['buy','sell','tax'].map((key,i)=>`<label>${['매수 수수료율 (%)','매도 수수료율 (%)','매도세율 (%)'][i]}<input class="wealth-ui-input" data-ui="input" type="number" min="0" max="20" step="any" required data-rate="${key}" value="${esc(values[key])}"></label>`).join('');
      node('fields').innerHTML=`<h4>계좌 기본값</h4><div class="wealth-rb-fields" data-defaults>${inputs(draft.accounts[id] || defaults())}</div>
        <h4>종목별 예외</h4>${holdings.map(h=>{
          const key=String(h.id), exists=!!draft.holdings[key];
          return `<section data-holding="${esc(key)}"><label><input type="checkbox" data-enable ${exists?'checked':''}> ${esc(h.name || h.code || key)}</label><div class="wealth-rb-fields" ${exists?'':'hidden'}>${inputs(draft.holdings[key] || draft.accounts[id] || defaults())}</div></section>`;
        }).join('')}`;
      node('fields').querySelectorAll('[data-holding]').forEach(syncEnabled);
    }
    function collect() {
      const id=node('account').value;
      if (!id) return;
      const read=el=>Object.fromEntries([...el.querySelectorAll('[data-rate]')].map(i=>[i.dataset.rate,i.value]));
      draft.accounts[id]=read(node('fields').querySelector('[data-defaults]'));
      node('fields').querySelectorAll('[data-holding]').forEach(el=>{
        if (el.querySelector('[data-enable]').checked) draft.holdings[el.dataset.holding]=read(el);
        else delete draft.holdings[el.dataset.holding];
      });
    }
    async function open(account) {
      try {
        await load();
        if (!config) return;
        draft=JSON.parse(JSON.stringify(config));
        node('account').innerHTML=(getPortfolio()?.accounts || []).map(a=>`<option value="${esc(String(a.id))}">${esc([a.broker,a.name,a.owner].filter(Boolean).join(' · '))}</option>`).join('');
        if ([...node('account').options].some(o=>o.value===String(account))) node('account').value=String(account);
        previous=node('account').value; node('status').textContent=''; fields(); dialog.showModal();
      } catch(error) { window.alert(error.message); }
    }
    let previous='';
    node('account').addEventListener('focus',()=>{previous=node('account').value;});
    node('account').addEventListener('change',()=>{
      const next=node('account').value;
      node('account').value=previous;collect();node('account').value=next;previous=next;fields();
    });
    function syncEnabled(section) {
      const enabled=section.querySelector('[data-enable]').checked;
      const fields=section.querySelector('.wealth-rb-fields');
      fields.hidden=!enabled;
      fields.querySelectorAll('input').forEach(input=>input.disabled=!enabled);
    }
    node('fields').addEventListener('change',e=>{
      if (e.target.matches('[data-enable]')) syncEnabled(e.target.closest('section'));
    });
    node('close').onclick=()=>dialog.close();
    dialog.querySelector('form').onsubmit=async e=>{
      e.preventDefault();collect();
      const owner=session.capture();
      if (!owner) return;
      const button=dialog.querySelector('[type=submit]');button.disabled=true;
      try {
        const response=await fetch('/api/trading-costs',{method:'POST',signal:owner.signal,headers:{'Content-Type':'application/json'},body:JSON.stringify(draft)});
        const result=await response.json();
        if (!response.ok) throw Error(result.detail || '저장하지 못했습니다.');
        if (!session.isCurrent(owner)) return;
        config=result;dialog.close();window.dispatchEvent(new Event('wealth:trading-costs'));
      } catch(error) {node('status').textContent=error.message;} finally {button.disabled=false;}
    };
    function reset(){++generation;config=null;draft=null;if(dialog.open)dialog.close();}
    return {load,open,resolve,reset,ready:()=>!!config};
  }
  window.WealthTradingCosts=Object.freeze({create});
})();
