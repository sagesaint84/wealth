(() => {
  'use strict';
  function create() {
    let amountTooltip = null;
    const amountTooltipBindings = new WeakMap();
    function hideAmountTooltip() { if (amountTooltip) amountTooltip.hidden = true; }
    function installAmountTooltip(host, buckets, lines, {state = false, daily = false, highlightSeries = null} = {}) {
      const viewport = host.querySelector('.wealth-unified-viewport') || host;
      const svg = host.querySelector('svg');
      if (!viewport || !svg) return;
      amountTooltipBindings.get(viewport)?.abort();
      const controller = new AbortController();
      amountTooltipBindings.set(viewport, controller);
      const on = (target, type, listener, options = {}) => target.addEventListener(type, listener,
        {...(typeof options === 'boolean' ? {capture:options} : options), signal:controller.signal});
      const won = value => `${Number(value).toLocaleString('ko-KR', {maximumFractionDigits:0})}원`;
      const show = (index, x, y) => {
        const bucket = buckets[Number(index)];
        if (!bucket) return;
        if (!amountTooltip) {
          amountTooltip = document.createElement('div');
          amountTooltip.id = 'wealthChartAmountTooltip';
          amountTooltip.setAttribute('role', 'tooltip');
          Object.assign(amountTooltip.style, {position:'fixed', zIndex:'2147483647', pointerEvents:'none',
            padding:'10px', borderRadius:'8px', background:'#172033', color:'#fff', whiteSpace:'pre-line',
            overflowWrap:'anywhere', maxWidth:'calc(100vw - 16px)', boxSizing:'border-box', fontSize:'13px'});
          document.body.appendChild(amountTooltip);
          document.addEventListener('pointerdown', hideAmountTooltip, true);
          window.addEventListener('resize', hideAmountTooltip, {passive:true});
        }
        const entries = lines(bucket);
        if (highlightSeries) {
          const target = document.elementFromPoint(x, y)?.closest('.wealth-unified-flow-bar');
          const selected = target && svg.contains(target) && target.dataset.bucketIndex === String(index) ? target.dataset.seriesKey : null;
          amountTooltip.replaceChildren(document.createTextNode(bucket.last?.date || bucket.key));
          entries.forEach(([label, value], i) => {
            const row = document.createElement('div');
            row.textContent = `${label} ${won(value)}`;
            row.style.cssText = 'padding:2px 6px;border-radius:4px';
            if (highlightSeries[i] === selected) {
              row.className = 'is-highlighted';
              Object.assign(row.style, {background:'#344563', fontWeight:'700', boxShadow:'inset 3px 0 #a99aff'});
            }
            amountTooltip.appendChild(row);
          });
        } else {
          amountTooltip.textContent = [bucket.last?.date || bucket.key,
            ...entries.map(([label, value]) => `${label} ${won(value)}`)].join('\n');
        }
        amountTooltip.hidden = false;
        const box = amountTooltip.getBoundingClientRect();
        amountTooltip.style.left = `${Math.max(8, Math.min(x + 12, innerWidth - box.width - 8))}px`;
        amountTooltip.style.top = `${Math.max(8, Math.min(y + 12, innerHeight - box.height - 8))}px`;
      };
      const hit = (x, y, touch) => {
        const bounds = viewport.getBoundingClientRect();
        if (x < bounds.left || x > bounds.right || y < bounds.top || y > bounds.bottom) return null;
        if (state) {
          let found = null, distance = Infinity;
          svg.querySelectorAll('circle[data-bucket-index],rect[data-state-change]').forEach(node => {
            const r = node.getBoundingClientRect();
            const dx = Math.abs(x - (r.left + r.width / 2));
            const dy = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0;
            if (dx <= (touch ? 20 : 12) && dy <= (touch ? 20 : 10) && dx < distance) {found = node.dataset.bucketIndex; distance = dx;}
          });
          return found;
        }
        if (touch && daily) {
          for (const node of svg.querySelectorAll('.wealth-unified-bucket-target')) {
            const r = node.getBoundingClientRect(), middle = r.left + r.width / 2;
            if (Math.abs(x - middle) <= r.width * .325 && y >= r.top && y <= r.bottom) return node.dataset.bucketIndex;
          }
          return null;
        }
        const node = document.elementFromPoint(x, y)?.closest('[data-bucket-index]');
        return node && svg.contains(node) ? node.dataset.bucketIndex : null;
      };
      let gesture = null;
      on(viewport, 'pointerdown', event => {
        if (gesture) { gesture.cancelled = true; return; }
        gesture = {id:event.pointerId, x:event.clientX, y:event.clientY, scroll:viewport.scrollLeft, cancelled:false};
        hideAmountTooltip();
      }, true);
      on(viewport, 'pointermove', event => {
        if (gesture && Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) > 8) {gesture.cancelled = true; hideAmountTooltip();}
        if (event.pointerType !== 'touch' && !gesture) {
          const index = hit(event.clientX, event.clientY, false);
          if (index == null) hideAmountTooltip(); else show(index, event.clientX, event.clientY);
        }
      }, {passive:true});
      on(viewport, 'pointerup', event => {
        const start = gesture; gesture = null;
        if (!start || start.id !== event.pointerId || start.cancelled || Math.abs(viewport.scrollLeft - start.scroll) > 3) return;
        const index = hit(event.clientX, event.clientY, event.pointerType === 'touch');
        if (index != null) show(index, event.clientX, event.clientY);
      }, true);
      on(viewport, 'touchstart', event => {if (event.touches.length > 1 && gesture) gesture.cancelled = true;}, {passive:true});
      on(viewport, 'pointercancel', () => {gesture = null; hideAmountTooltip();});
      on(viewport, 'pointerleave', event => {if (event.pointerType !== 'touch') hideAmountTooltip();});
      on(viewport, 'scroll', hideAmountTooltip, {passive:true});
      on(svg, 'focusin', event => {
        const node = event.target.closest('[data-bucket-index]');
        if (!node) return;
        node.setAttribute('aria-describedby', 'wealthChartAmountTooltip');
        const r = node.getBoundingClientRect(); show(node.dataset.bucketIndex, r.left, r.top);
      });
      on(svg, 'focusout', hideAmountTooltip);
      on(svg, 'keydown', event => {if (event.key === 'Escape') hideAmountTooltip();});
      svg.querySelectorAll('circle[data-bucket-index]').forEach(node => {
        node.setAttribute('tabindex', '0');
        node.setAttribute('aria-label', [buckets[Number(node.dataset.bucketIndex)].last?.date,
          ...lines(buckets[Number(node.dataset.bucketIndex)]).map(([label, value]) => `${label} ${won(value)}`)].join(' · '));
      });
    }

    return Object.freeze({installAmountTooltip,hideAmountTooltip});
  }
  window.WealthTimeseriesTooltip = Object.freeze({create});
})();
