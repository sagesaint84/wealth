(() => {
  'use strict';

  // Sizes are caller-defined: no filtering, coercion, normalization or clamping here.
  const segments = (items, sizeOf) => {
    let cursor = 0;
    return items.map((item, index) => {
      const start = cursor;
      cursor += sizeOf(item, index);
      return { ...item, start, end: cursor };
    });
  };

  const hitTest = (items, { x, y, innerRadius, outerRadius,
    includeInner = true, includeOuter = true }) => {
    const distance = Math.hypot(x, y);
    if (!Number.isFinite(distance)
      || (includeInner ? distance < innerRadius : distance <= innerRadius)
      || (includeOuter ? distance > outerRadius : distance >= outerRadius)) return null;
    // CSS conic-gradient starts at twelve o'clock and proceeds clockwise.
    const percent = ((Math.atan2(y, x) * 180 / Math.PI + 450) % 360) / 3.6;
    return items.find(item => percent >= item.start && percent < item.end)?.key || null;
  };

  const conicGradient = (items, { activeKey = null, emptyBackground,
    maxEnd = null, inactiveAlpha = '80' }) => {
    const stops = items.map(item => `${item.color}${activeKey && activeKey !== item.key ? inactiveAlpha : ''} ${item.start}% ${maxEnd === null ? item.end : Math.min(item.end, maxEnd)}%`);
    return stops.length ? `conic-gradient(${stops.join(',')})` : emptyBackground;
  };

  // Element-local listeners only. Read geometry on each hit, including after resize.
  const bindings = new WeakMap();
  function dispose(root) {
    bindings.get(root)?.();
    root.querySelectorAll('[data-bound-donut]').forEach(node => bindings.get(node)?.());
  }
  const bind = (donut, items, { legend, root = donut, onSelect, pin = false, bucket = false } = {}) => {
    bindings.get(donut)?.();
    donut.dataset.boundDonut = '';
    const rows = [...(legend?.querySelectorAll('[data-donut-key]') || [])];
    bindings.set(donut, () => {
      donut.onpointermove = donut.onpointerleave = donut.onclick = null;
      rows.forEach(row => {
        row.onpointerenter = row.onpointerleave = null;
        if (bucket) row.onfocusin = row.onfocusout = null;
        else row.onfocus = row.onblur = row.onfocusin = row.onfocusout = row.onkeydown = null;
        if (pin) row.onclick = null;
      });
      delete donut.dataset.boundDonut;
      bindings.delete(donut);
    });
    let selected = null;
    const activate = key => {
      if (!key) key = selected;
      const item = items.find(item => item.key === key);
      if (item?.colorKey) donut.dataset.colorKey = item.colorKey;
      else delete donut.dataset.colorKey;
      donut.style.background = conicGradient(items, { activeKey: key, maxEnd: bucket ? 100 : null, emptyBackground: bucket ? 'var(--surface-2)' : 'var(--line)' });
      donut.classList.toggle('has-donut-hover', Boolean(key));
      root.classList.toggle('has-donut-hover', Boolean(key));
      rows.forEach(row => row.classList.toggle('is-donut-active', row.dataset.donutKey === key));
    };
    const keyAt = event => {
      const rect = donut.getBoundingClientRect(), outer = Math.min(rect.width, rect.height) / 2;
      const inset = parseFloat(getComputedStyle(donut, '::after').top);
      return hitTest(items, { x: event.clientX - rect.left - rect.width / 2,
        y: event.clientY - rect.top - rect.height / 2,
        includeInner: !bucket, outerRadius: outer,
        innerRadius: bucket ? (Number.isFinite(inset) && donut.clientWidth ?
          Math.max(0, outer - inset * rect.width / donut.clientWidth) : outer) :
          Math.max(0, outer - (Number.isFinite(inset) ? inset : 24)) });
    };
    const select = key => {
      if (pin) {
        selected = selected === key ? null : key;
        rows.forEach(row => (row.querySelector('[data-donut-select]') || row).setAttribute('aria-pressed',String(row.dataset.donutKey === selected)));
        activate(selected);
      }
      const item = items.find(item => item.key === key);
      if (item) onSelect?.(item);
    };
    donut.onpointermove = event => activate(keyAt(event));
    donut.onpointerleave = () => activate(null);
    donut.onclick = event => select(keyAt(event));
    rows.forEach(row => {
      if (bucket) {
        row.onpointerenter = row.onfocusin = () => activate(row.dataset.donutKey);
        row.onpointerleave = row.onfocusout = () => activate(null);
        return;
      }
      if (pin) row.onclick = () => select(row.dataset.donutKey);
      row.onpointerenter = row.onfocus = () => activate(row.dataset.donutKey);
      row.onpointerleave = row.onblur = () => activate(null);
      if (row.querySelector('[data-donut-select]')) {
        row.onfocusin = () => activate(row.dataset.donutKey);
        row.onfocusout = event => { if (!row.contains(event.relatedTarget)) activate(null); };
      }
      row.onkeydown = event => {
        if (event.target !== row) return;
        if (onSelect && (event.key === 'Enter' || event.key === ' ')) {
          event.preventDefault(); select(row.dataset.donutKey);
        }
      };
    });
    activate(null);
  };

  // Shared allocation presentation. Callers retain their own financial data,
  // color preferences and selection actions.
  function renderPortfolio(root, { title, caption, totalText, totalLabel = '평가금액 합계', centerText, centerLabel, items, colorGroup, onSelect }) {
    dispose(root);
    root.replaceChildren();
    const element = (tag, className, text) => {
      const node = document.createElement(tag);
      if (className) node.className = className;
      if (text != null) node.textContent = text;
      return node;
    };
    const head = element('div', 'wealth-portfolio-chart-head');
    const heading = element('div');
    heading.append(element('h4', '', title));
    if (caption) heading.append(element('small', '', caption));
    const totalHeading = element('div', 'wealth-portfolio-total');
    totalHeading.append(element('small', '', totalLabel), element('strong', '', totalText));
    head.append(heading, totalHeading);
    root.append(head);
    if (!items.length) {
      root.append(element('p', 'wealth-portfolio-chart-empty', '표시할 자산이 없습니다.'));
      return;
    }
    const total = items.reduce((sum, item) => sum + item.value, 0);
    const parts = segments(items, item => total > 0 ? item.value / total * 100 : 0);
    const content = element('div', 'wealth-portfolio-chart-content');
    const donut = element('div', 'wealth-asset-donut wealth-portfolio-donut');
    donut.setAttribute('role', 'img');
    donut.setAttribute('aria-label', title + ' · ' + totalText);
    donut.append(element('span', '', centerLabel), element('strong', '', centerText));
    const legend = element('div', 'wealth-portfolio-legend');
    for (const item of parts) {
      const row = element('div', 'wealth-portfolio-legend-row');
      row.dataset.donutKey = item.key;
      row.style.setProperty('--portfolio-color', item.color);
      const line = element('div', 'wealth-portfolio-legend-line');
      const color = element('button', 'wealth-inline-color-control');
      color.type = 'button';
      Object.assign(color.dataset, { journalColor:'', inlineColor:'', colorGroup, colorKey:item.colorKey, colorLabel:item.name });
      color.style.setProperty('--chosen-color', item.color);
      color.setAttribute('aria-label', (item.displayName ?? item.name) + ' 색상 변경');
      color.setAttribute('aria-haspopup', 'dialog');
      const name = element(onSelect ? 'button' : 'strong', 'wealth-portfolio-name', item.displayName ?? item.name);
      if (onSelect) {
        name.type = 'button';
        name.addEventListener('click', () => onSelect(item));
        name.addEventListener('keydown', event => {
          if (event.key !== 'Enter' && event.key !== ' ') return;
          event.preventDefault();
          name.click();
        });
        row.addEventListener('click', event => { if (!event.target.closest('button')) onSelect(item); });
      }
      const metric = element('small', 'wealth-portfolio-metric ' + (item.metricClass || ''), item.metricText || '—');
      if (item.metricTitle) metric.title = item.metricTitle;
      line.append(color, name, metric);
      const amount = element('div', 'wealth-portfolio-legend-amount');
      if (item.detail) amount.title = item.detail;
      amount.append(element('strong', '', item.amountText),
        element('strong', 'wealth-portfolio-percent', (item.end-item.start).toFixed(1) + '%'));
      const bar = element('div', 'wealth-portfolio-bar');
      const fill = element('i');
      fill.style.width = Math.min(100, Math.max(0, item.end-item.start)) + '%';
      bar.append(fill);
      row.append(line, amount, bar);
      legend.append(row);
    }
    content.append(donut, legend);
    root.append(content);
    bind(donut, parts, { root:content, legend, onSelect });
  }
  window.WealthDonutChart = Object.freeze({ palette: Object.freeze(['#5FC5D9','#A8C95B','#7F78E8','#A886DB','#CF788B','#D19A66','#82966A','#5A9FE8']), segments, hitTest, conicGradient, bind, dispose, renderPortfolio });
  // Retain the hit-test compatibility entry point used by existing callers.
  window.WealthDonutHitTest = hitTest;
})();
