(() => {
  'use strict';
  function start() {
    const header = document.getElementById('wealthPeriodHeader');
    if (!header) return;
    let source = null, signature = '', scheduled = false, sharedMode = null;
    const modeOf = button => button.dataset.mode || button.dataset.period || button.dataset.unifiedPeriod;
    const selector = '[data-scope-modes], #recordPeriodTabs, #heatmapPeriodTabs, .wealth-history .wealth-periods, .wealth-unified-periods';
    function visibleParent(element) {
      if (element.hidden || element.style.display === 'none') return false;
      if (element.id === 'recordPeriodTabs' && element.closest('.is-tax-view')) return false;
      for (let p = element.parentElement; p; p = p.parentElement) {
        const style = getComputedStyle(p);
        if (p.hidden || style.display === 'none' || style.visibility === 'hidden') return false;
      }
      return true;
    }
    function refresh() {
      scheduled = false;
      const next = [...document.querySelectorAll(selector)].find(visibleParent) || null;
      if (source !== next) {
        source?.classList.remove('wealth-period-source');
        source = next;
        source?.classList.add('wealth-period-source');
        signature = '';
        if (source && sharedMode) {
          const matching = [...source.querySelectorAll('button')].find(b => modeOf(b) === sharedMode);
          if (matching && !matching.classList.contains('active')) matching.click();
        }
      }
      header.hidden = !source;
      if (!source) { header.replaceChildren(); return; }
      const buttons = [...source.querySelectorAll('button')];
      const nextSignature = JSON.stringify(buttons.map(b => [
        modeOf(b), b.textContent.trim(), b.classList.contains('active')
      ]));
      if (signature === nextSignature) return;
      signature = nextSignature;
      const label = document.createElement('span');
      label.className = 'wealth-period-header-label'; label.textContent = '조회 기간';
      const group = document.createElement('div');
      group.className = 'heatmap-period-tabs';
      group.setAttribute('role','group'); group.setAttribute('aria-label','조회 기간');
      buttons.forEach(original => {
        const button = document.createElement('button');
        button.type = 'button'; button.className = 'heatmap-tab';
        button.textContent = original.textContent.trim();
        const active = original.classList.contains('active');
        button.classList.toggle('active', active);
        button.setAttribute('aria-pressed', String(active));
        button.addEventListener('click', () => {
          const mode = modeOf(original);
          if (['1D','1W','1M','1Y','ALL'].includes(mode)) sharedMode = mode;
          original.click(); schedule();
        });
        group.append(button);
      });
      header.replaceChildren(label, group);
    }
    function schedule() {
      if (!scheduled) { scheduled = true; requestAnimationFrame(refresh); }
    }
    for (const event of ['wealth:view','wealth:date-scope','click','hashchange'])
      window.addEventListener(event, schedule);
    const observer = new MutationObserver(records => {
      if (records.some(r => !header.contains(r.target) &&
        (r.type === 'childList' || r.attributeName === 'hidden' ||
         r.target.matches?.(selector + ', ' + selector + ' button') ||
         [...document.querySelectorAll(selector)].some(s => r.target.contains(s))))) schedule();
    });
    observer.observe(document.body, {subtree:true,childList:true,attributes:true,attributeFilter:['hidden','class']});
    refresh();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',start,{once:true});
  else start();
})();
