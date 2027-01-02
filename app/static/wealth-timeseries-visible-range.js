/* Visible-range scaling for unified Wealth financial time-series charts. */
(() => {
  'use strict';

  const observers = window.WealthTimeseriesAxisObservers;
  if (!observers || window.WealthTimeseriesVisibleRange) return;

  const { observeShells, installViewportWatcher, bucketCenterPx, boundsForWidth } = observers;
  const STYLE_ID = 'wealthTimeseriesVisibleRangeStyles';
  const VIEWBOX_WIDTH = 1000;
  const PLOT_LEFT = 20;
  const PLOT_RIGHT = 980;

  const finite = value => Number.isFinite(Number(value)) ? Number(value) : 0;

  const { compactWon } = window.WealthFormat;

  function paddedRange(values, includeZero = false) {
    const source = values.map(finite).filter(Number.isFinite);
    if (!source.length) return { min: 0, max: 1 };
    let min = Math.min(...source);
    let max = Math.max(...source);
    if (includeZero) {
      min = Math.min(min, 0);
      max = Math.max(max, 0);
    }
    if (min === max) {
      const pad = Math.max(Math.abs(max) * 0.08, 1);
      return { min: min - pad, max: max + pad };
    }
    const pad = Math.max((max - min) * 0.08, 1);
    min -= pad;
    max += pad;
    if (includeZero) {
      min = Math.min(min, 0);
      max = Math.max(max, 0);
    }
    return { min, max };
  }

  // Use zero-aligned, readable won intervals for stacked net-worth values.
  function netWorthRange(values) {
    const min = Math.min(0, ...values);
    const max = Math.max(0, ...values);
    if (min === max) return { range: paddedRange(values, true), count: 5 };
    const rawStep = (max - min) / 7;
    const magnitude = 10 ** Math.floor(Math.log10(rawStep));
    const step = ([1, 2, 2.5, 5, 10].find(n => n * magnitude >= rawStep) || 10) * magnitude;
    const low = Math.floor(min / step) * step;
    const high = Math.ceil(max / step) * step;
    return { range: { min: low, max: high }, count: Math.round((high - low) / step) + 1 };
  }

  function ticks(range, count = 5) {
    return Array.from({ length: count }, (_, index) => {
      const ratio = count <= 1 ? 0 : index / (count - 1);
      return range.max - ((range.max - range.min) * ratio);
    });
  }

  function axisHtml(range, { top, height, count = 5, proportional = false, exact = false } = {}) {
    const labels = ticks(range, count)
      .map((value, index) => {
        const position = exact ? ` style="position:absolute;top:${index / Math.max(1, count - 1) * 100}%;right:7px;transform:translateY(-50%)"` : '';
        return `<span class="wealth-unified-axis-label"${position}>${exact && Math.abs(value) < 1e-8 ? '0원' : compactWon(value)}</span>`;
      })
      .join('');
    const position = proportional ? `top:${top / 292 * 100}%;height:${height / 292 * 100}%` : `top:${top}px;height:${height}px`;
    return `<div class="wealth-unified-axis-section" style="${position}">${labels}</div>`;
  }

  function injectStyles() {
    window.WealthOperationFeedback.installStyleOnce(document, STYLE_ID, `
      .wealth-unified-chart-shell.wealth-visible-state {
        grid-template-columns: 74px minmax(0, 1fr) 74px;
      }
      .wealth-unified-chart-shell.wealth-visible-state .wealth-unified-axis-label {
        transform: none;
      }
      .wealth-unified-chart-shell.wealth-visible-state .wealth-unified-axis-label:first-child {
        transform: translateY(-50%);
      }
      .wealth-unified-chart-shell.wealth-visible-state .wealth-unified-axis-label:last-child {
        transform: translateY(50%);
      }
      .wealth-unified-axis-right .wealth-unified-axis-section {
        align-items: flex-start;
        padding-left: 7px;
        padding-right: 0;
      }
      .wealth-unified-axis-right .wealth-unified-axis-section::after {
        left: 0;
        right: auto;
        border-left: 1px solid rgba(130,145,180,.28);
        border-right: 0;
      }
      .wealth-unified-axis-right .wealth-unified-axis-label::after {
        left: -8px;
        right: auto;
      }
      @media (max-width: 720px) {
        .wealth-unified-chart-shell.wealth-visible-state {
          grid-template-columns: 62px minmax(0, 1fr) 62px;
        }
      }
    `);
  }

  function visibleBounds(viewport, count, dailyFlow = false) {
    if (!count) return { start: 0, end: -1 };
    const width = Math.max(viewport.scrollWidth, viewport.clientWidth, 1);
    return dailyFlow ? boundsForWidth(viewport, count, width, 0, VIEWBOX_WIDTH) : boundsForWidth(viewport, count, width);
  }

  function thinXAxisLabels(shell, viewport, count, mode, bounds) {
    const contentWidth = Math.max(viewport.scrollWidth, viewport.clientWidth, 1);
    const slotPx = contentWidth * (PLOT_RIGHT - PLOT_LEFT) / VIEWBOX_WIDTH / Math.max(1, count);
    const minimum = mode === '1W' ? 54 : mode === '1M' ? 42 : mode === '1Y' ? 46 : 44;
    const step = Math.max(1, Math.ceil(minimum / Math.max(slotPx, 1)));
    const labels = [...shell.querySelectorAll('svg text[y="262"]')];
    const sampled = labels.some(label => label.hasAttribute('data-label-index'));
    const selectedLabels = new Set();
    if (sampled) {
      let previousPixel = Infinity;
      for (const label of [...labels].reverse()) {
        const index = Number(label.dataset.labelIndex);
        const pixel = contentWidth * Number(label.getAttribute('x')) / VIEWBOX_WIDTH;
        if (index >= bounds.start && index <= bounds.end && previousPixel - pixel >= minimum) {
          selectedLabels.add(label);
          previousPixel = pixel;
        }
      }
    }
    labels.forEach((label, index) => {
      const slotIndex = Number(label.dataset.labelIndex ?? index);
      const selected = sampled ? selectedLabels.has(label) : ((slotIndex - bounds.start) % step === 0) || slotIndex === bounds.end;
      label.style.visibility = slotIndex >= bounds.start && slotIndex <= bounds.end && selected ? 'visible' : 'hidden';
    });
    shell.querySelectorAll('svg text[y="280"]').forEach(label => {
      const x = Number(label.getAttribute('x')) || 0;
      const pixel = contentWidth * x / VIEWBOX_WIDTH;
      label.style.visibility = pixel >= viewport.scrollLeft && pixel <= viewport.scrollLeft + viewport.clientWidth
        ? 'visible' : 'hidden';
    });
  }

  function clampY(value) {
    return Math.max(-500, Math.min(800, value));
  }

  function installState(shell, kind, aggregated) {
    const buckets = aggregated?.buckets || [];
    if (!buckets.length) return;
    const viewport = shell.querySelector('.wealth-unified-viewport');
    const content = shell.querySelector('.wealth-unified-content');
    const svg = shell.querySelector('svg');
    const leftAxis = shell.querySelector('.wealth-unified-axis');
    if (!viewport || !content || !svg || !leftAxis) return;

    const previousViewportWidth = Math.max(viewport.clientWidth, 1);
    const existingScale = Math.max(1, content.getBoundingClientRect().width / previousViewportWidth);
    shell.classList.add('wealth-visible-state');
    let rightAxis = shell.querySelector('.wealth-unified-axis-right');
    if (!rightAxis) {
      rightAxis = document.createElement('div');
      rightAxis.className = 'wealth-unified-axis wealth-unified-axis-right';
      shell.appendChild(rightAxis);
    }
    requestAnimationFrame(() => {
      content.style.width = `${Math.max(1, viewport.clientWidth) * existingScale}px`;
    });

    const lineTop = 18;
    const lineBottom = 160;
    const barTop = 190;
    const barBottom = 244;
    const zeroY = (barTop + barBottom) / 2;
    const barMaxH = (barBottom - barTop) / 2 - 3;
    const polyline = svg.querySelector('polyline');
    const polygon = svg.querySelector('polygon');
    const circles = [...svg.querySelectorAll('circle')];
    const bars = [...svg.querySelectorAll('rect')];

    const update = () => {
      const bounds = visibleBounds(viewport, buckets.length);
      const visible = buckets.slice(bounds.start, bounds.end + 1).filter(bucket => bucket.close != null);
      const scaleRows = visible.length ? visible : buckets.filter(bucket => bucket.close != null);
      const lineRange = paddedRange(scaleRows.map(bucket => bucket.close), false);
      const changeAbs = Math.max(1, ...visible.map(bucket => Math.abs(finite(bucket.change)))) * 1.08;
      const changeRange = { min: -changeAbs, max: changeAbs };
      const lineY = value => clampY(lineBottom - ((finite(value) - lineRange.min) / (lineRange.max - lineRange.min)) * (lineBottom - lineTop));
      const x = index => PLOT_LEFT + ((PLOT_RIGHT - PLOT_LEFT) * (index + 0.5)) / Math.max(1, buckets.length);

      const observations = buckets.map((bucket,index) => ({bucket,index})).filter(({bucket}) => bucket.close != null);
      const points = observations.map(({bucket,index}) => `${x(index)},${lineY(bucket.close)}`).join(' ');
      if (polyline) polyline.setAttribute('points', points);
      if (polygon && observations.length) polygon.setAttribute('points', `${x(observations[0].index)},${lineBottom} ${points} ${x(observations.at(-1).index)},${lineBottom}`);
      circles.forEach(circle => {
        const bucket = buckets[Number(circle.dataset.bucketIndex)];
        if (bucket) circle.setAttribute('cy', String(lineY(bucket.close)));
      });
      bars.forEach(bar => {
        const bucket = buckets[Number(bar.dataset.bucketIndex)];
        if (!bucket) return;
        const value = finite(bucket.change);
        const h = Math.max(value === 0 ? 1 : 2, Math.min(barMaxH * 6, (Math.abs(value) / changeAbs) * barMaxH));
        bar.setAttribute('y', String(value >= 0 ? zeroY - h : zeroY));
        bar.setAttribute('height', String(h));
      });

      leftAxis.innerHTML = axisHtml(lineRange, {
        top: lineTop,
        height: lineBottom - lineTop,
        count: 4,
        proportional: true,
      });
      rightAxis.innerHTML = axisHtml(changeRange, {
        top: barTop,
        height: barBottom - barTop,
        count: 3,
        proportional: true,
      });
      thinXAxisLabels(shell, viewport, buckets.length, aggregated.mode, bounds);
    };

    return installViewportWatcher(viewport, content, update);
  }

  function installFlow(shell, aggregated) {
    // A completely zero-valued chart has a single fixed baseline and no range to rescale.
    if (shell.parentElement?.dataset.chartZero === 'true') return;
    const buckets = aggregated?.buckets || [];
    if (!buckets.length) return;
    const viewport = shell.querySelector('.wealth-unified-viewport');
    const content = shell.querySelector('.wealth-unified-content');
    const svg = shell.querySelector('svg');
    const axis = shell.querySelector('.wealth-unified-axis');
    if (!viewport || !content || !svg || !axis) return;

    const top = 18;
    const bottom = 244;
    const bars = [...svg.querySelectorAll('.wealth-unified-flow-bar')];
    const zeroLine = svg.querySelector('line');
    const valueKeys = Object.keys(buckets.find(bucket => bucket?.values)?.values || {});
    const stacked = shell.dataset.flowStacked === 'true';
    const dailyFlow = aggregated.mode === '1D' && ['pnl', 'dividend'].includes(shell.dataset.unifiedKind);

    const update = () => {
      const bounds = visibleBounds(viewport, buckets.length, dailyFlow);
      const visible = buckets.slice(bounds.start, bounds.end + 1);
      const visibleValues = [];
      // Keep net-worth stacks on one scale across zoom and viewport changes.
      const rangeBuckets = stacked && shell.dataset.unifiedKind === 'networth' ? buckets : visible;
      rangeBuckets.forEach(bucket => {
        const values = valueKeys.map(key => finite(bucket.values?.[key]));
        if (stacked) visibleValues.push(values.reduce((sum, value) => sum + Math.max(0, value), 0), values.reduce((sum, value) => sum + Math.min(0, value), 0));
        else valueKeys.forEach(key => visibleValues.push(finite(bucket.values?.[key])));
      });
      const scale = shell.dataset.unifiedKind === 'networth'
        ? netWorthRange(visibleValues)
        : { range: paddedRange([0, ...visibleValues], true), count: 5 };
      const { range } = scale;
      const y = value => clampY(bottom - ((finite(value) - range.min) / (range.max - range.min)) * (bottom - top));
      const zeroY = y(0);

      bars.forEach((bar, flatIndex) => {
        const bucketIndex = Number(bar.dataset.bucketIndex);
        const bucket = buckets[bucketIndex];
        if (!bucket) return;
        if (stacked) {
          const startY = y(bar.dataset.stackStart), endY = y(bar.dataset.stackEnd);
          bar.setAttribute('y', String(Math.min(startY, endY)));
          bar.setAttribute('height', String(bar.dataset.stackZero === 'true' ? 1 : Math.abs(startY - endY)));
          return;
        }
        const seriesIndex = flatIndex % Math.max(1, valueKeys.length);
        const key = valueKeys[seriesIndex];
        const value = finite(bucket.values?.[key]);
        const py = y(value);
        bar.setAttribute('y', String(Math.min(py, zeroY)));
        bar.setAttribute('height', String(Math.max(value === 0 ? 1 : 2, Math.abs(zeroY - py))));
      });
      if (zeroLine) {
        zeroLine.setAttribute('y1', String(zeroY));
        zeroLine.setAttribute('y2', String(zeroY));
      }
      axis.innerHTML = axisHtml(range, { top, height: bottom - top, count: scale.count,
        proportional: shell.dataset.unifiedKind === 'networth', exact: shell.dataset.unifiedKind === 'networth' });
      thinXAxisLabels(shell, viewport, buckets.length, aggregated.mode, bounds);
    };

    return installViewportWatcher(viewport, content, update);
  }

  injectStyles();
  const scan = observeShells((shell, aggregated, kind) => {
    if (shell.dataset.flowStacked === 'true') return installFlow(shell, aggregated);
    if (kind === 'stock' || kind === 'networth') return installState(shell, kind, aggregated);
    return installFlow(shell, aggregated);
  });
  window.WealthTimeseriesVisibleRange = { scan, netWorthRange };
})();
