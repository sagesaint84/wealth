(() => {
  'use strict';
  function start() {
    const header=document.getElementById('wealthPeriodHeader');
    if (!header) return;
    const {modes,sourceMode,sharedMode:normalizeMode}=window.WealthPeriodSelection;
    const selector='[data-scope-modes], #recordPeriodTabs, #heatmapPeriodTabs, .wealth-history .wealth-periods, .wealth-unified-periods';
    const modeOf=b=>b.dataset.mode || b.dataset.period || b.dataset.unifiedPeriod;
    let source=null, sharedMode='1D', scheduled=false, rangeOpen=false, signature='', chartRange=null;
    function visible(element) {
      if (element.hidden || element.style.display==='none' ||
          (element.id==='recordPeriodTabs' && element.closest('.is-tax-view'))) return false;
      const kind=element.dataset.kind;
      if (element.classList.contains('wealth-unified-periods') && ['pnl','dividend'].includes(kind)
          && document.querySelector(`[data-date-scope="${kind}"]`)) return false;
      for(let p=element.parentElement;p;p=p.parentElement) {
        const style=getComputedStyle(p);
        if(p.hidden || style.display==='none' || style.visibility==='hidden') return false;
      }
      return true;
    }
    const scopeKind=()=>source?.closest('[data-date-scope]')?.dataset.dateScope;
    const chartKind=()=>source?.id==='recordPeriodTabs'?'stock':source?.closest('.wealth-history')?'networth':null;
    function publishChartRange(kind,range) {
      window.dispatchEvent(new CustomEvent('wealth:chart-range',{detail:{kind,range}}));
    }
    const originalFor=mode=>[...(source?.querySelectorAll('button') || [])].find(b=>modeOf(b)===sourceMode(source,mode));
    function select(mode) {
      if(mode==='RANGE') { rangeOpen=!rangeOpen; signature=''; schedule(); return; }
      const original=originalFor(mode);
      if(source && !original) return;
      if(chartRange && chartKind()) { chartRange=null; publishChartRange(chartKind(),null); }
      sharedMode=mode; rangeOpen=false;
      original?.click(); signature=''; schedule();
    }
    function refresh() {
      scheduled=false;
      const next=[...document.querySelectorAll(selector)].find(visible) || null;
      if(source!==next) {
        if(chartRange && chartKind()) { const kind=chartKind(); chartRange=null; publishChartRange(kind,null); }
        source?.classList.remove('wealth-period-source');
        source=next; source?.classList.add('wealth-period-source'); rangeOpen=false; signature='';
        const matching=sharedMode==='RANGE' ? null : originalFor(sharedMode);
        if(matching && !matching.classList.contains('active')) matching.click();
      }
      const active=[...(source?.querySelectorAll('button') || [])].find(b=>b.classList.contains('active'));
      const selected=chartRange && chartKind() ? 'RANGE' : active ? normalizeMode(modeOf(active)) : sharedMode;
      if(!rangeOpen && selected && selected!=='RANGE') sharedMode=selected==='TOTAL'?'ALL':selected;
      const nextSignature=JSON.stringify([selected,rangeOpen,!!source,modes.map(([m])=>!!originalFor(m)),source?.id,scopeKind()]);
      header.hidden=false;
      if(signature===nextSignature) return;
      signature=nextSignature;
      const group=document.createElement('div');
      group.className='heatmap-period-tabs';group.setAttribute('role','group');group.setAttribute('aria-label','기간');
      const choices=modes;
      for(const [mode,label] of choices) {
        const button=document.createElement('button');
        button.type='button';button.className='heatmap-tab';button.textContent=label;
        const isActive=(rangeOpen?'RANGE':selected || sharedMode)===mode;
        button.classList.toggle('active',isActive);button.setAttribute('aria-pressed',String(isActive));
        // Arbitrary ranges require a date-scope reader on the current screen.
        if(source && mode!=='RANGE' && !originalFor(mode)) button.disabled=true;
        button.addEventListener('click',()=>select(mode));group.append(button);
      }
      header.replaceChildren(group);
      if(!rangeOpen) return;
      const today=window.WealthDateHelper.getKstIsoDate();
      const scope=(scopeKind()?window.WealthDateScope.get(scopeKind()):chartRange) || {from:today,to:today};
      const form=document.createElement('form');form.className='wealth-period-range';
      const dateInput=(label,value)=>{
        const wrapper=document.createElement('label');wrapper.textContent=label;
        const input=document.createElement('input');input.type='date';input.required=true;input.value=value;
        wrapper.append(input);form.append(wrapper);return input;
      };
      const from=dateInput('시작일',scope.from),to=dateInput('종료일',scope.to);
      const apply=document.createElement('button');apply.type='submit';apply.className='button secondary compact';apply.textContent='조회';form.append(apply);
      const error=document.createElement('small');error.setAttribute('role','status');form.append(error);
      form.addEventListener('submit',event=>{
        event.preventDefault();
        if(!from.value || !to.value || from.value>to.value) {error.textContent='시작일과 종료일을 확인하세요.';return;}
        if(scopeKind()) {
          if(!window.WealthDateScope.setRange(scopeKind(),from.value,to.value)) {error.textContent='시작일과 종료일을 확인하세요.';return;}
        } else if(chartKind()) {
          chartRange={from:from.value,to:to.value};publishChartRange(chartKind(),chartRange);
        } else {
          error.textContent='이 화면은 기간 선택 조회를 지원하지 않습니다.';return;
        }
        sharedMode='RANGE';rangeOpen=false;signature='';schedule();
      });
      header.append(form);
    }
    function schedule(){if(!scheduled){scheduled=true;requestAnimationFrame(refresh);}}
    for(const event of ['wealth:view','wealth:date-scope','click','hashchange']) window.addEventListener(event,schedule);
    new MutationObserver(records=>{
      if(records.some(r=>!header.contains(r.target) && (r.type==='childList' || r.attributeName==='hidden' ||
        r.target.matches?.(selector+', button[data-mode], button[data-period], button[data-unified-period]') ||
        [...document.querySelectorAll(selector)].some(s=>r.target.contains(s))))) schedule();
    }).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden','class']});
    refresh();
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();
