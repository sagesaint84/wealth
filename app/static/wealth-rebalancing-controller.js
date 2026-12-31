(() => {
  'use strict';
  function create({invest,session,getPortfolio,costs}) {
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
      snapshot=null;invalidate();view.clearSnapshot();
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
      const select = document.getElementById('holdingAccount');
      const account = select.value;
      view.node('account').value = account;
      const label = view.node('account-label');
      label.textContent = account ? (select.selectedOptions[0]?.textContent.trim() || '') : '';
      label.hidden = !label.textContent;
      if (!account) view.message('보유종목에서 계좌를 선택하세요.');
    }
    async function execute(save) {
      if (!snapshot || !session.capture()) { view.message('계좌를 다시 불러오세요.');return; }
      if (save && !view.form.elements.deposit.reportValidity()) return;
      if (!save && !view.form.reportValidity()) return;
      const owner=session.capture(), version=++generation, account=selected();
      const payload={account_id:account,targets:view.targetValues(),cash_weight:view.cashWeight()};
      if (save) {
        payload.revision=snapshot.config.revision;
        Object.assign(payload,window.WealthFormValues.rawValues(view.form,['deposit']));
      }
      else {
        payload.snapshot_token=snapshot.snapshot_token;
        Object.assign(payload,window.WealthFormValues.rawValues(view.form,['deposit']));
        if (!costs.ready()) { view.message('수수료·세금 설정을 먼저 불러오세요.'); return; }
        payload.use_saved_costs=true;
      }
      invalidate();setBusy(true);view.message(save?'목표 저장 중…':'계산 중…');
      try {
        const data=await request(save?'targets':'calculate',owner,payload);
        if (!current(owner,version) || selected()!==account) return;
        if (save) { snapshot.config=data;dirty=false;view.message('목표 비중과 납입예정금액을 저장했습니다.'); }
        else {
          // Calculate uses a fresh authoritative server snapshot, not DOM amounts.
          view.result(data);view.message('');
        }
      } catch(error) { if (current(owner,version)) view.message(error.message); }
      finally { if (current(owner,version)) setBusy(false); }
    }
    view.node('costs').onclick=()=>void costs.open(selected());
    window.addEventListener('wealth:trading-costs',invalidate);
    view.form.addEventListener('submit',event=>{event.preventDefault();void execute(false);});
    view.node('save').addEventListener('click',()=>void execute(true));
    view.node('reload').addEventListener('click',()=>{
      if (!dirty || confirm('저장하지 않은 목표를 버리고 다시 불러올까요?')) void load();
    });
    document.getElementById('holdingAccount').addEventListener('change',event=>{
      const previous = selected();
      if (dirty && !confirm('저장하지 않은 목표를 버리고 계좌를 바꿀까요?')) {
        event.target.value=previous;
        return;
      }
      dirty=false;accountOptions();setBusy(false);
      if (active) void load();
    });
    // The holdings renderer may replace options after a portfolio refresh.
    const holdingAccount = document.getElementById('holdingAccount');
    new MutationObserver(()=>{
      if (holdingAccount.value === selected()) { accountOptions(); return; }
      accountOptions();dirty=false;setBusy(false);
      if (active) void load();
    }).observe(holdingAccount,{childList:true,subtree:true});
    view.form.addEventListener('input',event=>{
      invalidate();view.updateTotal();
      if (event.target.matches('[data-weight],[data-cash-weight],[name=deposit]')) dirty=true;
    });
    function reset() {
      ++generation;snapshot=null;dirty=false;fingerprint='';setBusy(false);invalidate();
      view.clearSnapshot();view.message('');
      view.node('account').value='';
      view.node('account-label').textContent='';view.node('account-label').hidden=true;
      view.form.reset();
    }
    function onPortfolio() {
      const portfolio=getPortfolio();
      const next=JSON.stringify({owner:portfolio?.owner,fx:portfolio?.fx_rates?.USD,accounts:(portfolio?.accounts || []).map(a=>[a.id,a.cash_krw,a.cash_usd]),holdings:(portfolio?.holdings || []).map(h=>[h.id,h.account_id,h.quantity,h.current_price,h.currency,h.price_updated_at])});
      if (next===fingerprint) return;
      fingerprint=next;++generation;snapshot=null;invalidate();setBusy(false);
      if (dirty) {
        view.message('계좌 정보가 변경되었습니다. 입력한 목표를 확인한 뒤 다시 불러오세요.');
        return;
      }
      view.clearSnapshot();
      accountOptions();
      if (active) void load();
    }
    function onTab(show) {
      active=show;view.panel.classList.toggle('wealth-invest-hidden',!show);
      if (show) { accountOptions();if (!snapshot && !dirty) void load(); }
    }
    return {onPortfolio,onTab,reset,hasDraft:()=>dirty};
  }
  window.WealthRebalancingController=Object.freeze({create});
})();
