/* Shared KST date-range selection for financial record screens. */
(() => {
  'use strict';
  const states = new Map();
  const modes = [['1D','일간'],['1W','주간'],['1M','월간'],['RANGE','기간 선택']];
  const iso = date => date.toISOString().slice(0,10);
  const parse = value => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return null;
    const date = new Date(value + 'T00:00:00Z');
    return Number.isFinite(date.getTime()) && iso(date) === value ? date : null;
  };
  function bounds(anchor, mode) {
    const date = parse(anchor);
    if (!date) return null;
    const y=date.getUTCFullYear(), m=date.getUTCMonth();
    let first=new Date(date), last=new Date(date);
    if (mode === '1W') {
      first.setUTCDate(first.getUTCDate() - (first.getUTCDay()+6)%7);
      last=new Date(first); last.setUTCDate(last.getUTCDate()+6);
    } else if (mode === '1M') {
      first=new Date(Date.UTC(y,m,1)); last=new Date(Date.UTC(y,m+1,0));
    } else if (mode === '1Y') {
      first=new Date(Date.UTC(y,0,1)); last=new Date(Date.UTC(y,11,31));
    } else if (mode !== '1D') return null;
    return {from:iso(first),to:iso(last)};
  }
  function shift(anchor, mode, delta) {
    const date=parse(anchor);
    if (!date) return anchor;
    if (mode === '1M') {
      const next=new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+delta,1));
      return iso(next);
    }
    if (mode === '1Y') {
      return iso(new Date(Date.UTC(date.getUTCFullYear()+delta,0,1)));
    }
    date.setUTCDate(date.getUTCDate()+delta*(mode==='1W'?7:1));
    return iso(date);
  }
  function label(scope) {
    if (scope.mode === 'ALL') return '전체 기간';
    if (scope.mode === 'RANGE') return scope.from + ' ~ ' + scope.to;
    const date=parse(scope.from);
    if (!date) return '';
    const y=date.getUTCFullYear(), m=date.getUTCMonth()+1, d=date.getUTCDate();
    if (scope.mode === '1W') {
      const thursday=new Date(date); thursday.setUTCDate(thursday.getUTCDate()+3);
      return `${thursday.getUTCFullYear()}년 ${thursday.getUTCMonth()+1}월 ${Math.ceil(thursday.getUTCDate()/7)}주`;
    }
    if (scope.mode === '1M') return `${y}년 ${m}월`;
    if (scope.mode === '1Y') return `${y}년`;
    return scope.from;
  }
  function contains(scope, value) {
    const day=String(value || '').slice(0,10);
    return !!scope && !!parse(day) && day >= scope.from && day <= scope.to;
  }
  function months(scope) {
    const first=parse(scope.from), last=parse(scope.to);
    if (!first || !last || first>last) return [];
    const result=[];
    const date=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth(),1));
    while (date<=last) {
      result.push({year:date.getUTCFullYear(),month:date.getUTCMonth()+1});
      date.setUTCMonth(date.getUTCMonth()+1);
    }
    return result;
  }
  function mount(kind, legacy, onChange) {
    if (!legacy || states.has(kind)) return;
    const today=window.WealthDateHelper.getKstIsoDate();
    let state={mode:'1D',anchor:today,...bounds(today,'1D')};
    const root=document.createElement('div');
    root.className='wealth-date-scope';
    root.dataset.dateScope=kind;
    root.setAttribute('role','group'); root.setAttribute('aria-label','조회 날짜');
    root.innerHTML='<div class="heatmap-period-tabs" data-scope-modes></div>' +
      '<div class="money-month-nav" data-scope-nav><button type="button" class="button secondary compact" data-step="-1" aria-label="이전 기간">◀</button>' +
      '<button type="button" class="money-month-text" data-scope-label></button><input type="date" data-scope-picker aria-label="조회 날짜 선택">' +
      '<button type="button" class="button secondary compact" data-step="1" aria-label="다음 기간">▶</button>' +
      '<button type="button" class="button secondary compact" data-today>오늘</button></div>' +
      '<div data-scope-range hidden><label>시작일 <input type="date" class="wealth-ui-input" data-from></label>' +
      '<label>종료일 <input type="date" class="wealth-ui-input" data-to></label>' +
      '<button type="button" class="button secondary compact" data-apply>조회</button></div>' +
      '<small data-scope-error role="status"></small>';
    const q=selector=>root.querySelector(selector);
    const available=[...modes.slice(0,3),['1Y','연간'],['ALL','전체'],modes[3]];
    const sharedTabs=window.WealthPeriodFilter?.createPeriodTabs('mode');
    for (const [mode,name] of available) {
      const button=sharedTabs?.querySelector(`[data-mode="${mode}"]`) || document.createElement('button');
      button.type='button';button.className='heatmap-tab';button.dataset.mode=mode;button.textContent=name;
      q('[data-scope-modes]').append(button);
    }
    legacy.before(root); legacy.classList.add('wealth-date-scope-legacy');
    const render=()=>{
      root.querySelectorAll('[data-mode]').forEach(button=>{
        const active=button.dataset.mode===state.mode;
        button.classList.toggle('active',active);button.setAttribute('aria-pressed',String(active));
      });
      q('[data-scope-nav]').hidden=state.mode==='RANGE' || state.mode==='ALL' || kind==='market';
      q('[data-scope-range]').hidden=state.mode!=='RANGE';
      q('[data-scope-label]').textContent=label(state);
      q('[data-scope-picker]').value=state.anchor;
      q('[data-from]').value=state.from; q('[data-to]').value=state.to;
      q('[data-scope-error]').textContent='';
    };
    const set=(mode,anchor=state.anchor,range=null,notify=true)=>{
      const next=mode==='ALL' ? {from:'1900-01-01',to:window.WealthDateHelper.getKstIsoDate()} : mode==='RANGE' && range ? range : bounds(anchor,mode);
      if (!next || (mode!=='ALL' && (!parse(next.from) || !parse(next.to) || next.from>next.to))) return false;
      state={mode,anchor,...next}; states.set(kind,state);render();
      if (notify) {
        onChange?.({...state});
        window.dispatchEvent(new CustomEvent('wealth:date-scope',{detail:{kind,scope:{...state}}}));
      }
      return true;
    };
    root.addEventListener('click',event=>{
      const button=event.target.closest('button'); if (!button) return;
      if (button.dataset.mode) {
        const mode=button.dataset.mode;
        if (mode===state.mode) return;
        if (mode==='RANGE') {
          // Keep the current bounds editable until the user applies them.
          state={...state,mode};states.set(kind,state);render();
        } else set(mode,state.anchor);
      } else if (button.dataset.step) set(state.mode,shift(state.anchor,state.mode,Number(button.dataset.step)));
      else if (button.hasAttribute('data-today')) set(state.mode,window.WealthDateHelper.getKstIsoDate());
      else if (button.hasAttribute('data-scope-label')) {
        const picker=q('[data-scope-picker]');
        try { picker.showPicker(); } catch (_) { picker.focus(); }
      } else if (button.hasAttribute('data-apply')) {
        const from=q('[data-from]').value,to=q('[data-to]').value;
        if (!set('RANGE',to,{from,to})) q('[data-scope-error]').textContent='시작일과 종료일을 확인하세요.';
      }
    });
    q('[data-scope-picker]').addEventListener('change',event=>set(state.mode,event.target.value));
    states.set(kind,state);render();
    return {set};
  }
  const controls=new Map();
  function register(kind,legacy,onChange) {
    const control=mount(kind,legacy,onChange);
    if (control) controls.set(kind,control);
  }
  function selectBucket(kind,key,mode) {
    const control=controls.get(kind);
    if (!control) return false;
    if (mode==='1Y') {
      const anchor=key+'-01-01';
      const range=bounds(anchor,'1Y');
      return !!range && control.set('RANGE',anchor,range);
    }
    const anchor=mode==='1M'?key+'-01':key;
    return control.set(mode,anchor);
  }
  function setMode(kind,mode) {
    const state=states.get(kind);
    if (!state || !['1D','1W','1M','1Y','ALL'].includes(mode)) return false;
    if (state.mode===mode) return true;
    return controls.get(kind).set(mode,state.anchor);
  }
  function syncMode(kind,mode) {
    const state=states.get(kind);
    if (!state || state.mode===mode || !['1D','1W','1M','1Y','ALL'].includes(mode)) return;
    controls.get(kind).set(mode,state.anchor,null,false);
  }
  function setRange(kind,from,to) { return controls.get(kind)?.set('RANGE',to,{from,to}) || false; }
  window.WealthDateScope=Object.freeze({bounds,shift,label,contains,months,register,selectBucket,setMode,setRange,syncMode,get:kind=>states.get(kind) || null});
})();
