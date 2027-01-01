/* Non-scaled axis labels and caption spacing for unified Wealth time-series charts. */
(() => {
  'use strict';

  const observers = window.WealthTimeseriesAxisObservers;
  if (!observers || window.WealthTimeseriesLabelLayout) return;

  const { observeShells, installViewportWatcher, bucketCenterPx, boundsForWidth } = observers;
  const STYLE_ID = 'wealthTimeseriesLabelLayoutStyles';
  const VIEWBOX_WIDTH = 1000;
  const PLOT_LEFT = 20;
  const PLOT_RIGHT = 980;

  function injectStyles() {
    window.WealthOperationFeedback.installStyleOnce(document, STYLE_ID, `
      .wealth-unified-content { position: relative; }
      .wealth-unified-content svg text[y="262"],
      .wealth-unified-content svg text[y="280"] { display: none !important; }
      .wealth-timeseries-html-xaxis {
        position: absolute;
        inset: 0;
        pointer-events: none;
        overflow: hidden;
        z-index: 3;
        font-variant-numeric: tabular-nums;
      }
      .wealth-timeseries-html-xlabel,
      .wealth-timeseries-html-year {
        position: absolute;
        transform: translateX(-50%);
        white-space: nowrap;
        text-align: center;
        line-height: 1;
        user-select: none;
      }
      .wealth-timeseries-html-xlabel {
        top: calc(100% * 252 / 292);
        color: #9aacd2;
        font-size:calc(10px * var(--wealth-font-scale,1));
      }
      .wealth-timeseries-html-year {
        top: calc(100% * 271 / 292);
        color: #6f82ad;
        font-size:calc(9px * var(--wealth-font-scale,1));
        font-weight: 700;
      }
      .wealth-unified-chart-shell[data-unified-kind="networth"] .wealth-unified-axis-label {
        font-size: calc(11px * var(--wealth-font-scale,1));
      }
      .wealth-unified-chart-shell[data-unified-kind="networth"] .wealth-timeseries-html-year {
        font-size: calc(10px * var(--wealth-font-scale,1));
      }
      .wealth-unified-chart-shell.wealth-visible-state {
        grid-template-columns: 82px minmax(0, 1fr) 82px !important;
      }
      .wealth-unified-chart-shell.wealth-visible-state > .wealth-unified-axis {
        width: 82px !important;
        min-width: 82px !important;
      }
      @media (max-width: 720px) {
        .wealth-unified-chart-shell.wealth-visible-state {
          grid-template-columns: 68px minmax(0, 1fr) 68px !important;
        }
        .wealth-unified-chart-shell.wealth-visible-state > .wealth-unified-axis {
          width: 68px !important;
          min-width: 68px !important;
        }
        .wealth-timeseries-html-xlabel { font-size:calc(9px * var(--wealth-font-scale,1)); }
      }
    `);
  }

  function contentWidth(content, viewport) {
    // scrollWidth may include old overlay labels after the SVG shrinks.
    // Use the actual SVG container geometry, never the overlay's overflow.
    return Math.max(content.getBoundingClientRect().width, viewport.clientWidth, 1);
  }

  function visibleBounds(viewport, content, count) {
    if (!count) return { start: 0, end: -1 };
    return boundsForWidth(viewport, count, contentWidth(content, viewport));
  }

  function minimumSpacing(mode) {
    if (mode === '1W') return 76;
    if (mode === '1M') return 68;
    if (mode === '1Y') return 72;
    return 64;
  }

  function selectedIndices(viewport, content, buckets, mode) {
    const count = buckets.length;
    const width = contentWidth(content, viewport);
    const bounds = visibleBounds(viewport, content, count);
    const slot = width * (PLOT_RIGHT - PLOT_LEFT) / VIEWBOX_WIDTH / Math.max(1, count);
    const step = Math.max(1, Math.ceil(minimumSpacing(mode) / Math.max(slot, 1)));
    const selected = [];
    for (let index = bounds.start; index <= bounds.end; index += step) selected.push(index);
    if (selected.length && selected.at(-1) !== bounds.end) {
      const previous = selected.at(-1);
      const gap = bucketCenterPx(width, bounds.end, count) - bucketCenterPx(width, previous, count);
      if (gap >= minimumSpacing(mode) * 0.72) selected.push(bounds.end);
    }
    if (!selected.length && bounds.end >= bounds.start) selected.push(bounds.start);
    return { selected, bounds, width };
  }

  function ensureOverlay(content) {
    let overlay = content.querySelector(':scope > .wealth-timeseries-html-xaxis');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.className = 'wealth-timeseries-html-xaxis';
      overlay.setAttribute('aria-hidden', 'true');
      content.appendChild(overlay);
    }
    return overlay;
  }

  function visibleLabelCenter(center, width, viewport, halfWidth) {
    const left = Math.max(0, viewport.scrollLeft);
    const right = Math.min(width, left + viewport.clientWidth);
    const inset = Math.min(halfWidth, (right - left) / 2);
    return Math.max(left + inset, Math.min(right - inset, center));
  }

  function appendYearMarker(overlay, width, buckets, index, viewport) {
    const bucket = buckets[index];
    if (!bucket?.year) return;
    const year = document.createElement('span');
    year.className = 'wealth-timeseries-html-year';
    year.dataset.bucketIndex = index;
    year.dataset.bucketKey = bucket.key;
    const center = bucketCenterPx(width, index, buckets.length);
    // Keep the year readable at either edge of the scrollable chart.
    year.style.left = `${visibleLabelCenter(center, width, viewport, 24)}px`;
    year.textContent = `${bucket.year}년`;
    overlay.appendChild(year);
  }

  function renderLabels(shell, aggregated) {
    const buckets = aggregated?.buckets || [];
    if (!buckets.length) return;
    const viewport = shell.querySelector('.wealth-unified-viewport');
    const content = shell.querySelector('.wealth-unified-content');
    if (!viewport || !content) return;
    const overlay = ensureOverlay(content);

    const update = () => {
      const { selected, bounds, width } = selectedIndices(viewport, content, buckets, aggregated.mode);
      overlay.replaceChildren();

      selected.forEach(index => {
        const bucket = buckets[index];
        if (!bucket) return;
        const center = bucketCenterPx(width, index, buckets.length);
        const label = document.createElement('span');
        label.className = 'wealth-timeseries-html-xlabel';
        label.dataset.bucketIndex = index;
        label.dataset.bucketKey = bucket.key;
        label.style.left = `${visibleLabelCenter(center, width, viewport, 20)}px`;
        label.textContent = bucket.label || '';
        overlay.appendChild(label);
      });

      if (aggregated.mode !== '1Y' && bounds.end >= bounds.start) {
        const yearIndices = new Set([bounds.start]);
        for (let index = bounds.start + 1; index <= bounds.end; index += 1) {
          if (buckets[index]?.yearMarker) yearIndices.add(index);
        }
        let lastYearCenter = -Infinity;
        yearIndices.forEach(index => {
          const center = visibleLabelCenter(bucketCenterPx(width, index, buckets.length), width, viewport, 24);
          if (center - lastYearCenter < 52) return;
          appendYearMarker(overlay, width, buckets, index, viewport);
          lastYearCenter = center;
        });
      }
    };

    return installViewportWatcher(viewport, content, update, { syncGeometry: true });
  }

  injectStyles();
  const scan = observeShells(renderLabels);
  window.WealthTimeseriesLabelLayout = { scan };
})();
