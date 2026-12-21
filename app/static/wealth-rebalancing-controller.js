(() => {
  'use strict';
  function create({invest,session,getPortfolio}) {
    const view = window.WealthRebalancingView.create(invest);
    let active=false, generation=0, snapshot=null, dirty=false, fingerprint='';
    const selected = () => view.node('account').value;
    const current = (owner, version) => session.isCurrent(owner) && version === generation;
    const setBusy = busy => { view.form.querySelector('fieldset').disabled=busy; view.node('reload').disabled=busy; };
    async function request(path, owner, body) {
      const response = await fetch('/api/rebalancing/' + path, {credentials:'same-origin',cache:'no-store',signal:owner.signal,
        ...(body ? {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)} : {})});
      if (!session.isCurrent(owner)) throw Error('로그인 상태가 변경되었습니다.');
      const data = await response.json();
      if (!response.ok) throw Error(typeof data.detail === 'string' ? data.detail : '계좌 정보를 확인할 수 없습니다.');
      return data;
    }
    function invalidate() { view.clearResult(); }
    async function load() {
      const owner=session.capture(), account=selected(), version=++generation;
      snapshot=null;invalidate();
      if (!owner || !account || !active) return;
      setBusy(true);view.message('계좌와 목표를 불러오는 중…');
      try {
        const data=await request(encodeURIComponent(account),owner);
        if (!current(owner,version) || selected()!==account) return;
        snapshot=data;dirty=false;view.targets(data);view.message('');
      } catch(error) {
        if (current(owner,version)) { view.node('targets').replaceChildren();view.message(error.message); }
      } finally { if (current(owner,version)) setBusy(false); }
    }
    function accountOptions() {
      const portfolio=getPortfolio(), old=selected();
      const rows=portfolio?.accounts || [];
      window.WealthSelectOptionsView.replace(view.node('account'),rows.map(a=>({value:String(a.id),label:`${a.owner || '모두'} · ${a.broker || ''} · ${a.name || '계좌'}`})),'계좌 선택');
      if (rows.some(a=>String(a.id)===old)) view.node('account').value=old;
      else if (rows.length) view.node('account').value=String(rows[0].id);
      if (!rows.length) view.message('조회 범위에 계좌가 없습니다. 계좌 동기화를 확인하세요.');
    }
    async function execute(save) {
      if (!snapshot || !session.capture()) { view.message('계좌를 다시 불러오세요.');return; }
      if (!save && !view.form.reportValidity()) return;
      const owner=session.capture(), version=++generation, account=selected();
      const payload={account_id:account,targets:view.targetValues()};
      if (save) payload.revision=snapshot.config.revision;
      else {
        payload.snapshot_token=snapshot.snapshot_token;
        for (const key of ['deposit','available_cash','minimum_cash','buy_cost_percent','sell_cost_percent']) payload[key]=view.form.elements[key].value;
        for (const key of ['cash_confirmed','sale_proceeds_confirmed']) payload[key]=view.form.elements[key].checked;
      }
      invalidate();setBusy(true);view.message(save?'목표 저장 중…':'계산 중…');
      try {
        const data=await request(save?'targets':'calculate',owner,payload);
        if (!current(owner,version) || selected()!==account) return;
        if (save) { snapshot.config=data;dirty=false;view.message('목표 비중을 저장했습니다.'); }
        else {
          // Calculate uses a fresh authoritative server snapshot, not DOM amounts.
          view.result(data);view.message('서버의 최신 잔고·가격으로 계산했습니다. 실제 주문 전 다시 확인하세요.');
        }
      } catch(error) { if (current(owner,version)) view.message(error.message); }
      finally { if (current(owner,version)) setBusy(false); }
    }
    view.form.addEventListener('submit',event=>{event.preventDefault();void execute(false);});
    view.node('save').addEventListener('click',()=>void execute(true));
    view.node('reload').addEventListener('click',()=>{
      if (!dirty || confirm('저장하지 않은 목표를 버리고 다시 불러올까요?')) void load();
    });
    view.node('account').addEventListener('change',()=>{
      if (dirty && !confirm('저장하지 않은 목표를 버리고 계좌를 바꿀까요?')) { view.node('account').value=String(snapshot?.account?.id || '');return; }
      dirty=false;void load();
    });
    view.form.addEventListener('input',event=>{
      invalidate();view.mode();view.updateTotal();
      if (event.target.matches('[data-weight]')) dirty=true;
    });
    function reset() {
      ++generation;snapshot=null;dirty=false;fingerprint='';setBusy(false);invalidate();
      view.node('targets').replaceChildren();view.node('snapshot').textContent='';view.node('total').textContent='';view.message('');
      window.WealthSelectOptionsView.replace(view.node('account'),[],'계좌 선택');
      view.form.reset();view.mode();
    }
    function onPortfolio() {
      const portfolio=getPortfolio();
      const next=JSON.stringify({owner:portfolio?.owner,accounts:(portfolio?.accounts || []).map(a=>[a.id,a.cash_krw,a.cash_usd]),holdings:(portfolio?.holdings || []).map(h=>[h.id,h.account_id,h.quantity,h.current_price,h.price_updated_at])});
      if (next===fingerprint) return;
      fingerprint=next;++generation;snapshot=null;dirty=false;invalidate();setBusy(false);
      accountOptions();
      if (active) void load();
    }
    function onTab(show) {
      active=show;view.panel.classList.toggle('wealth-invest-hidden',!show);
      if (show) { accountOptions();if (!snapshot) void load(); }
    }
    return {onPortfolio,onTab,reset,hasDraft:()=>dirty};
  }
  window.WealthRebalancingController=Object.freeze({create});
})();
