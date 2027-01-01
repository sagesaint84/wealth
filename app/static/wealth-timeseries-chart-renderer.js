/* DOM rendering and viewport interaction for Unified financial time-series charts. */
(() => {
  'use strict';

  function create({MODES, finite, supportsDetail, bucketHeading, getSelectedKey, bindShell, countRender}) {
    const DEFAULT_VISIBLE = {
      [MODES.DAY]: 30,
      [MODES.WEEK]: 20,
      [MODES.MONTH]: 18,
      [MODES.YEAR]: 8,
    };
    const MIN_VISIBLE = {
      [MODES.DAY]: 7,
      [MODES.WEEK]: 6,
      [MODES.MONTH]: 4,
      [MODES.YEAR]: 3,
    };

    const ZOOM_STEP = 1.16;
    const EPSILON = 0.002;

    const pendingVisiblePanZoom = new WeakMap();

    function alignLatestAfterLayout(viewport, align) {
      let userAdjusted = false;
      let firstFrame = 0;
      let secondFrame = 0;
      const stop = () => {
        userAdjusted = true;
        cancelAnimationFrame(firstFrame);
        cancelAnimationFrame(secondFrame);
      };
      viewport.addEventListener('pointerdown', stop, { once: true, passive: true });
      viewport.addEventListener('wheel', stop, { once: true, passive: true });
      viewport.addEventListener('touchstart', stop, { once: true, passive: true });
      firstFrame = requestAnimationFrame(() => {
        secondFrame = requestAnimationFrame(() => {
          if (!userAdjusted && viewport.isConnected && viewport.clientWidth) align();
        });
      });
    }

    const { compactWon, formatDecimalKoKr, escapeHtml: html } = window.WealthFormat;

    function niceRange(minValue, maxValue, includeZero = false) {
      let min = Number(minValue);
      let max = Number(maxValue);
      if (!Number.isFinite(min) || !Number.isFinite(max)) return { min: 0, max: 1 };
      if (includeZero) {
        min = Math.min(min, 0);
        max = Math.max(max, 0);
      }
      if (min === max) {
        const pad = Math.max(Math.abs(max) * 0.08, 1);
        min -= pad;
        max += pad;
      }
      return { min, max };
    }

    function ticks(range, count = 5) {
      return Array.from({ length: count }, (_, index) => {
        const ratio = count === 1 ? 0 : index / (count - 1);
        return range.max - ((range.max - range.min) * ratio);
      });
    }

    function axisHtml(sections) {
      return sections.map(section => {
        const labels = ticks(section.range, section.count || 5)
          .map(value => `<span class="wealth-unified-axis-label">${compactWon(value)}</span>`)
          .join('');
        return `<div class="wealth-unified-axis-section" style="top:${section.top}px;height:${section.height}px">${labels}</div>${section.caption ? `<span class="wealth-unified-axis-caption" style="top:${section.captionTop}px">${html(section.caption)}</span>` : ''}`;
      }).join('');
    }

    function initialScale(bucketCount, resolvedMode) {
      const visible = DEFAULT_VISIBLE[resolvedMode] || 16;
      return Math.max(1, bucketCount / Math.max(1, visible));
    }

    function maxScale(bucketCount, resolvedMode) {
      const visible = MIN_VISIBLE[resolvedMode] || 4;
      return Math.max(1, bucketCount / Math.max(1, visible));
    }

    function installPanZoom(viewport, content, state, onNeedOlder = null) {
      // A full daily SVG can exceed the browser's raster surface limit. Keep
      // its drawing surface in the viewport while the content still scrolls.
      const kind = viewport.closest('.wealth-unified-chart-shell')?.dataset.unifiedKind;
      const svg = state.mode === MODES.DAY && ['pnl', 'dividend'].includes(kind)
        ? content.querySelector('svg') : null;
      let labelScale = 0;
      const syncViewportSvg = () => {
        if (!svg || !viewport.clientWidth) return;
        const contentWidth = Math.max(viewport.clientWidth, parseFloat(content.style.width) || 0);
        const scaleX = contentWidth / 1000;
        svg.style.position = 'sticky';
        svg.style.left = '0';
        svg.style.width = `${viewport.clientWidth}px`;
        svg.style.overflow = 'hidden';
        svg.setAttribute('viewBox', `${viewport.scrollLeft / scaleX} 0 ${viewport.clientWidth / scaleX} 292`);
        if (scaleX !== labelScale) {
          labelScale = scaleX;
          svg.querySelectorAll('text').forEach(label => {
            const x = Number(label.getAttribute('x')) || 0;
            label.setAttribute('transform', `translate(${x} 0) scale(${1 / scaleX} 1) translate(${-x} 0)`);
          });
        }
      };
      const apply = () => {
        const width = Math.max(1, viewport.clientWidth) * state.scale;
        content.style.width = `${Math.max(1, width)}px`;
      };
      if (svg) {
        viewport.addEventListener('scroll', syncViewportSvg, { passive: true });
        const resize = new ResizeObserver(() => {
          if (!viewport.isConnected) { resize.disconnect(); return; }
          if (viewport.clientWidth) { apply(); syncViewportSvg(); }
        });
        resize.observe(viewport);
      }

      const setScale = (next, clientX = null) => {
        const previous = state.scale;
        const clamped = Math.max(1, Math.min(state.maxScale, next));
        if (Math.abs(clamped - previous) < EPSILON) return false;
        const rect = viewport.getBoundingClientRect();
        const anchor = clientX == null
          ? viewport.clientWidth / 2
          : Math.max(0, Math.min(viewport.clientWidth, clientX - rect.left));
        const oldWidth = Math.max(viewport.scrollWidth, viewport.clientWidth * previous);
        const ratio = oldWidth > 0
          ? Math.max(0, Math.min(1, (viewport.scrollLeft + anchor) / oldWidth))
          : 1;
        state.scale = clamped;
        apply();
        const newWidth = Math.max(viewport.clientWidth, viewport.clientWidth * state.scale);
        viewport.scrollLeft = Math.max(
          0,
          Math.min(newWidth - viewport.clientWidth, ratio * newWidth - anchor),
        );
        syncViewportSvg();
        viewport.dispatchEvent(new Event('wealth-timeseries-geometrychange'));
        return true;
      };

      const initializeVisibleWidth = () => {
        if (!viewport.clientWidth) return false;
        apply();
        viewport.scrollLeft = Math.max(0, viewport.scrollWidth - viewport.clientWidth);
        syncViewportSvg();
        return true;
      };
      if (viewport.clientWidth) {
        initializeVisibleWidth();
        alignLatestAfterLayout(viewport, initializeVisibleWidth);
      } else {
        const observer = new ResizeObserver(() => {
          if (!viewport.isConnected) {
            observer.disconnect();
            pendingVisiblePanZoom.delete(viewport);
            return;
          }
          if (initializeVisibleWidth()) {
            alignLatestAfterLayout(viewport, initializeVisibleWidth);
            observer.disconnect();
            pendingVisiblePanZoom.delete(viewport);
          }
        });
        pendingVisiblePanZoom.set(viewport, () => {
          if (initializeVisibleWidth()) {
            observer.disconnect();
            pendingVisiblePanZoom.delete(viewport);
          }
        });
        observer.observe(viewport);
      }

      viewport.addEventListener('wheel', event => {
        if (Math.abs(event.deltaY) < Math.abs(event.deltaX)) return;
        const factor = event.deltaY < 0 ? ZOOM_STEP : (1 / ZOOM_STEP);
        const changed = setScale(state.scale * factor, event.clientX);
        if (changed) {
          event.preventDefault();
          return;
        }
        if (event.deltaY > 0 && state.scale <= 1 + EPSILON && typeof onNeedOlder === 'function') {
          const accepted = onNeedOlder();
          if (accepted !== false) event.preventDefault();
        }
      }, { passive: false });

      let pointerId = null;
      let startX = 0;
      let startScrollLeft = 0;
      viewport.addEventListener('pointerdown', event => {
        if (event.pointerType !== 'mouse' || event.button !== 0) return;
        pointerId = event.pointerId;
        startX = event.clientX;
        startScrollLeft = viewport.scrollLeft;
        viewport.classList.add('is-dragging');
        viewport.setPointerCapture?.(pointerId);
      });
      viewport.addEventListener('pointermove', event => {
        if (pointerId == null || event.pointerId !== pointerId) return;
        viewport.scrollLeft = startScrollLeft - (event.clientX - startX);
        event.preventDefault();
      });
      const stopDrag = event => {
        if (pointerId == null || (event.pointerId != null && event.pointerId !== pointerId)) return;
        try { viewport.releasePointerCapture?.(pointerId); } catch (_) {}
        pointerId = null;
        viewport.classList.remove('is-dragging');
      };
      viewport.addEventListener('pointerup', stopDrag);
      viewport.addEventListener('pointercancel', stopDrag);

      let pinchDistance = 0;
      let pinchScale = state.scale;
      const distance = touches => Math.hypot(
        touches[0].clientX - touches[1].clientX,
        touches[0].clientY - touches[1].clientY,
      );
      viewport.addEventListener('touchstart', event => {
        if (event.touches.length !== 2) return;
        pinchDistance = distance(event.touches);
        pinchScale = state.scale;
        event.preventDefault();
      }, { passive: false });
      viewport.addEventListener('touchmove', event => {
        if (event.touches.length !== 2 || !pinchDistance) return;
        const centerX = (event.touches[0].clientX + event.touches[1].clientX) / 2;
        setScale(pinchScale * (distance(event.touches) / pinchDistance), centerX);
        event.preventDefault();
      }, { passive: false });
      viewport.addEventListener('touchend', event => {
        if (event.touches.length < 2) pinchDistance = 0;
      }, { passive: true });
    }

    function yearText(bucket, index, mode) {
      if (mode === MODES.YEAR) return '';
      if (!bucket.yearMarker && index !== 0) return '';
      return `${bucket.year}년`;
    }

    const {installAmountTooltip,hideAmountTooltip} = window.WealthTimeseriesTooltip.create();

    function renderStateChart(host, aggregated, options = {}) {
      countRender();
      hideAmountTooltip();
      if (!host) return;
      delete host.dataset.chartEmpty;
      delete host.dataset.chartZero;
      const buckets = aggregated?.buckets || [];
      if (!buckets.length) {
        host.dataset.chartEmpty = 'true';
        host.innerHTML = '<div class="wealth-unified-empty">표시할 기록이 없습니다.</div>';
        return;
      }

      const closes = buckets.map(item => finite(item.close));
      const changes = buckets.map(item => finite(item.change));
      const lineRange = niceRange(Math.min(...closes), Math.max(...closes));
      const changeAbs = Math.max(1, ...changes.map(value => Math.abs(value)));
      const changeRange = { min: -changeAbs, max: changeAbs };
      const width = 1000;
      const height = 292;
      const left = 20;
      const right = 980;
      const lineTop = 18;
      const lineBottom = 160;
      const barTop = 190;
      const barBottom = 244;
      const zeroY = (barTop + barBottom) / 2;
      const x = index => left + ((right - left) * (index + 0.5)) / Math.max(1, buckets.length);
      const lineY = value => lineBottom - ((value - lineRange.min) / (lineRange.max - lineRange.min)) * (lineBottom - lineTop);
      const barMaxH = (barBottom - barTop) / 2 - 3;
      const barWidth = Math.max(4, Math.min(24, ((right - left) / Math.max(1, buckets.length)) * 0.5));

      const points = buckets.map((bucket, index) => `${x(index)},${lineY(bucket.close)}`).join(' ');
      const area = `${left},${lineBottom} ${points} ${right},${lineBottom}`;
      const bars = buckets.map((bucket, index) => {
        const value = finite(bucket.change);
        const h = Math.max(value === 0 ? 1 : 2, (Math.abs(value) / changeAbs) * barMaxH);
        const y = value >= 0 ? zeroY - h : zeroY;
        const fill = value >= 0 ? '#f05268' : '#438ee6';
        return `<rect data-state-change="true" data-bucket-index="${index}" x="${x(index) - barWidth / 2}" y="${y}" width="${barWidth}" height="${h}" rx="1.5" fill="${fill}" opacity=".94"><title>${html(bucket.label)} · 변화 ${compactWon(value)}</title></rect>`;
      }).join('');
      const labels = buckets.map((bucket, index) => {
        const marker = yearText(bucket, index, aggregated.mode);
        return `<text x="${x(index)}" y="262" fill="#9aacd2" font-size="10" text-anchor="middle">${html(bucket.label)}</text>${marker ? `<text x="${x(index)}" y="280" fill="#6f82ad" font-size="9" font-weight="700" text-anchor="middle">${html(marker)}</text>` : ''}`;
      }).join('');
      const dots = buckets.map((bucket, index) => `<circle data-bucket-index="${index}" cx="${x(index)}" cy="${lineY(bucket.close)}" r="4" fill="#9b8afb"><title>${html(bucket.label)} · ${compactWon(bucket.close)}</title></circle>`).join('');

      host.innerHTML = `<div class="wealth-unified-chart-shell" data-unified-kind="${html(options.kind || '')}"><div class="wealth-unified-axis">${axisHtml([
        { range: lineRange, top: lineTop, height: lineBottom - lineTop, count: 4 },
        { range: changeRange, top: barTop, height: barBottom - barTop, count: 3, caption: options.changeLabel || '변화', captionTop: barTop - 13 },
      ])}</div><div class="wealth-unified-viewport"><div class="wealth-unified-content"><svg class="wealth-unified-chart" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" role="img" aria-label="${html(options.ariaLabel || '금액 추이 차트')}"><line x1="${left}" y1="${lineBottom}" x2="${right}" y2="${lineBottom}" stroke="#293858" opacity=".6"/><line x1="${left}" y1="${zeroY}" x2="${right}" y2="${zeroY}" stroke="#334673" opacity=".85"/><polygon points="${area}" fill="#8e70fa" opacity=".10"/><polyline points="${points}" fill="none" stroke="#8e70fa" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>${dots}${bars}${labels}</svg></div></div></div>`;

      const label = options.kind === 'stock' ? '주식자산' : '순자산';
      prependLatest(host, buckets, options);
      installAmountTooltip(host, buckets, bucket => [[label, bucket.close], [options.changeLabel || '변화', bucket.change]], {state:true});
      bindShell(host.firstElementChild, aggregated);
      const viewport = host.querySelector('.wealth-unified-viewport');
      const content = host.querySelector('.wealth-unified-content');
      installPanZoom(viewport, content, {
        mode: aggregated.mode,
        bucketCount: buckets.length,
        scale: initialScale(buckets.length, aggregated.mode),
        maxScale: maxScale(buckets.length, aggregated.mode),
      }, options.onNeedOlder || null);
    }

    function prependLatest(host, buckets, options) {
      const latest = buckets.at(-1);
      const latestNode = document.createElement('div');
      latestNode.className = 'wealth-unified-latest';
      const change = window.WealthTimeseriesPeriodCore.latestRecordChange(buckets, options.kind === 'stock' ? 'total_value_krw' : 'net_worth');
      const changeClass = change > 0 ? 'is-positive' : change < 0 ? 'is-negative' : 'is-neutral';
      const changeText = change == null ? '' : (change > 0 ? '+' : '') + formatDecimalKoKr(Number(change)) + '원';
      latestNode.innerHTML = `<span class="wealth-latest-date">${html(latest.last?.date || latest.key)}</span><div class="wealth-design-number wealth-latest-value"><strong class="wealth-design-number wealth-latest-amount">${html(formatDecimalKoKr(Number(latest.close)))}원</strong>${changeText ? `<span class="wealth-latest-change ${changeClass}" title="직전 기록 대비">${html(changeText)}</span>` : ''}</div>`;
      host.firstElementChild.prepend(latestNode);
    }

    function renderFlowChart(host, aggregated, series, options = {}) {
      countRender();
      hideAmountTooltip();
      if (!host) return;
      delete host.dataset.chartEmpty;
      delete host.dataset.chartZero;
      const buckets = aggregated?.buckets || [];
      if (!buckets.length) {
        host.dataset.chartEmpty = 'true';
        host.innerHTML = '<div class="wealth-unified-empty">표시할 기록이 없습니다.</div>';
        return;
      }

      host.dataset.chartEmpty = 'false';
      const values = [];
      const stacked = options.stacked === true;
      buckets.forEach(bucket => {
        const amounts = series.map(item => finite(bucket.values?.[item.key]));
        if (stacked) values.push(amounts.reduce((sum, value) => sum + Math.max(0, value), 0), amounts.reduce((sum, value) => sum + Math.min(0, value), 0));
        else values.push(...amounts);
      });
      const allZero = values.every(value => value === 0);
      host.dataset.chartZero = String(allZero);
      const netWorthScale = options.kind === 'networth'
        ? window.WealthTimeseriesVisibleRange?.netWorthRange(values) : null;
      const range = netWorthScale?.range || niceRange(Math.min(0, ...values), Math.max(0, ...values), true);
      const width = 1000;
      const height = allZero ? 180 : 292;
      const dailyFlow = aggregated.mode === MODES.DAY && ['pnl', 'dividend'].includes(options.kind);
      // Percentage margins grow with the full scrollable history and can hide
      // the latest day beyond the initial viewport.
      const left = dailyFlow ? 0 : 20;
      const right = dailyFlow ? width : 980;
      const top = 18;
      const bottom = allZero ? 132 : 244;
      const y = value => bottom - ((value - range.min) / (range.max - range.min)) * (bottom - top);
      const zeroY = y(0);
      const slot = (right - left) / Math.max(1, buckets.length);
      const narrowDaily = aggregated.mode === MODES.DAY && ['pnl', 'dividend'].includes(options.kind);
      const groupWidth = narrowDaily ? Math.min(12, slot * 0.32) : Math.min(34, slot * 0.72);
      const barWidth = narrowDaily ? groupWidth : Math.max(2, groupWidth / (stacked ? 1 : Math.max(1, series.length)));
      const paintedWidth = narrowDaily ? barWidth : Math.max(1, barWidth - 1);

      const clickable = supportsDetail(aggregated.mode) && typeof options.onBucketClick === 'function';
      const bars = buckets.map((bucket, index) => {
        const cx = left + slot * (index + 0.5);
        let positive = 0, negative = 0;
        const emptyStack = series.every(item => finite(bucket.values?.[item.key]) === 0);
        return series.map((item, seriesIndex) => {
          const value = finite(bucket.values?.[item.key]);
          const start = stacked ? (value < 0 ? negative : positive) : 0;
          const end = start + value;
          if (value < 0) negative = end; else positive = end;
          const py = y(end), baseY = y(start);
          const rectY = Math.min(py, baseY);
          const rectH = stacked ? (emptyStack && seriesIndex === 0 ? 1 : Math.abs(baseY - py)) : Math.max(value === 0 ? 1 : 2, Math.abs(zeroY - py));
          const startX = cx - (barWidth * (stacked ? 1 : series.length)) / 2;
          const fill = value < 0 ? (item.negativeColor || '#438ee6') : (item.color || '#43d982');
          const stackData = stacked ? ` data-stack-start="${start}" data-stack-end="${end}" data-stack-zero="${emptyStack && seriesIndex === 0}"` : '';
          return `<rect class="wealth-unified-flow-bar${clickable ? ' is-clickable' : ''}" data-series-key="${html(item.key)}"${stackData} data-bucket-key="${html(bucket.key)}" data-bucket-index="${index}" x="${startX + (stacked ? 0 : seriesIndex * barWidth)}" y="${rectY}" width="${paintedWidth}" height="${rectH}" rx="${stacked ? 0 : 1.5}" fill="${fill}" opacity=".95">${options.kind === 'networth' ? '' : `<title>${html(bucket.label)} · ${html(item.label)} ${compactWon(value)}</title>`}</rect>`;
        }).join('');
      }).join('');

      const labels = buckets.map((bucket, index) => {
        const cx = left + slot * (index + 0.5);
        const marker = options.compactYearMarkers && index === 0 && buckets[1]?.year !== bucket.year ? '' : yearText(bucket, index, aggregated.mode);
        return `<text x="${cx}" y="${allZero ? 150 : 262}" fill="#9aacd2" font-size="10" text-anchor="middle">${html(bucket.label)}</text>${marker ? `<text x="${cx}" y="${allZero ? 168 : 280}" fill="#6f82ad" font-size="9" font-weight="700" text-anchor="middle">${html(marker)}</text>` : ''}`;
      }).join('');

      const zeroAxis = options.kind === 'networth'
        ? `<line class="wealth-networth-zero-axis" x1="0" y1="${zeroY}" x2="${right}" y2="${zeroY}" stroke="#a6b8dc" stroke-width="1.5" vector-effect="non-scaling-stroke" pointer-events="none"/>` : '';
      const legend = stacked || options.kind === 'ledger' ? `<div class="wealth-unified-flow-legend" style="display:flex;flex-wrap:wrap;gap:12px;justify-content:flex-end;font-size:calc(11px * var(--wealth-font-scale,1));margin-top:4px;">${series.map(item => `<span><span aria-hidden="true" style="color:${html(item.color)}">■</span> ${html(item.label)}</span>`).join('')}</div>` : '';
      host.innerHTML = `<div class="wealth-unified-chart-shell" data-flow-stacked="${stacked}" data-unified-kind="${html(options.kind || '')}"><div class="wealth-unified-axis">${allZero ? '<div class="wealth-zero-axis">0원</div>' : axisHtml([{ range, top, height: bottom - top, count: netWorthScale?.count || 5 }])}</div><div class="wealth-unified-viewport"><div class="wealth-unified-content"><svg class="wealth-unified-chart" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" role="${clickable ? 'group' : 'img'}" aria-label="${html(options.ariaLabel || '금액 막대 차트')}">${zeroAxis ? '' : `<line x1="${left}" y1="${zeroY}" x2="${right}" y2="${zeroY}" stroke="#334673" opacity=".9"/>`}${bars}${zeroAxis}${labels}</svg></div></div></div>${legend}`;

      if (options.kind === 'networth') {
        const shell = host.querySelector('.wealth-unified-chart-shell');
        const layout = document.createElement('div');
        layout.style.cssText = 'display:flex;flex-wrap:wrap;gap:16px;align-items:flex-start';
        shell.before(layout);
        shell.style.cssText = 'flex:1 1 460px;min-width:0';
        const amounts = document.createElement('aside');
        amounts.className = 'wealth-networth-amount-list';
        amounts.style.cssText = 'flex:1 1 180px;max-width:260px;min-width:0;padding:12px;border:1px solid #304363;border-radius:10px;background:var(--panel-bg,#172237)';
        layout.append(shell, amounts);
        const heading = document.createElement('div');
        heading.style.cssText = 'font-size:12px;color:#9aafd2;margin-bottom:8px';
        amounts.append(heading);
        const rows = series.map(item => {
          const row = document.createElement('div');
          row.style.cssText = 'display:flex;align-items:center;gap:6px;padding:6px;border:1px solid transparent;border-radius:5px;font-size:12px';
          const dot = document.createElement('span');
          dot.style.cssText = 'width:9px;height:9px;border-radius:3px;flex:none;background:' + item.color;
          const label = document.createElement('span'), value = document.createElement('strong');
          label.textContent = item.label;
          value.style.cssText = 'margin-left:auto;text-align:right;overflow-wrap:anywhere';
          row.append(dot,label,value); amounts.append(row);
          return {row,value};
        });
        let shown = -1;
        const showBucket = index => {
          if (!buckets[index] || shown === index) return;
          shown = index;
          heading.textContent = (buckets[index].last?.date || buckets[index].key) + ' · 자산 구성';
          rows.forEach(({value}, i) => {value.textContent = Number(finite(buckets[index].values?.[series[i].key])).toLocaleString('ko-KR', {maximumFractionDigits:0}) + '원';});
        };
        const highlight = key => rows.forEach(({row}, i) => {
          const selected = series[i].key === key;
          row.classList.toggle('is-highlighted', selected);
          row.style.background = selected ? '#344563' : '';
          row.style.borderColor = selected ? '#aa98ff' : 'transparent';
        });
        const chartViewport = shell.querySelector('.wealth-unified-viewport');
        const inspect = event => {
          const bar = event.target.closest?.('.wealth-unified-flow-bar');
          if (!bar || !shell.contains(bar)) {highlight(null); return;}
          showBucket(Number(bar.dataset.bucketIndex));
          highlight(bar.dataset.seriesKey);
        };
        chartViewport.addEventListener('pointermove', inspect);
        chartViewport.addEventListener('pointerup', inspect);
        chartViewport.addEventListener('pointerleave', () => highlight(null));
        showBucket(buckets.length - 1);
        host.querySelector('.wealth-unified-flow-legend')?.remove();
      }
      if (options.showLatest) prependLatest(host, buckets, options);
      bindShell(host.querySelector('.wealth-unified-chart-shell'), aggregated);
      const viewport = host.querySelector('.wealth-unified-viewport');
      if (clickable) {
        const svg = host.querySelector('svg');
        const targets = buckets.map((bucket, index) => {
          const summary = series.map(item => `${item.label} ${compactWon(finite(bucket.values?.[item.key]))}`).join(' · ');
          return `<rect class="wealth-unified-bucket-target${aggregated.mode === MODES.DAY ? ' wealth-unified-day-target' : ''}" data-bucket-index="${index}" data-bucket-key="${html(bucket.key)}" x="${left + slot * index}" y="${top}" width="${slot}" height="${bottom - top}" role="button" tabindex="0" aria-pressed="false" aria-label="${html(bucketHeading(bucket.key, aggregated.mode))} ${html(options.kind === 'pnl' ? '실현손익' : '배당·이자')} 내역 보기 · ${html(summary)}"/>`;
        }).join('');
        svg.insertAdjacentHTML('beforeend', targets);
        let gesture = null, completed = null;
        const pointIndex = (x, y, pointerType) => {
          const bounds = viewport.getBoundingClientRect();
          if (x < bounds.left || x > bounds.right || y < bounds.top || y > bounds.bottom) return null;
          if (aggregated.mode !== MODES.DAY) {
            const node = document.elementFromPoint(x, y)?.closest('[data-bucket-index]');
            return node && svg.contains(node) ? node.dataset.bucketIndex : null;
          }
          // Mouse clicks belong to painted bars. Touch gets a centered, disjoint
          // region (65% of a slot), without making whitespace mouse-clickable.
          const nodes = svg.querySelectorAll(pointerType === 'touch' ? '.wealth-unified-bucket-target' : '.wealth-unified-flow-bar');
          for (const node of nodes) {
            const rect = node.getBoundingClientRect();
            const width = pointerType === 'touch' ? rect.width * 0.65 : rect.width;
            const center = rect.left + rect.width / 2;
            if (rect.height > 0 && x >= center - width / 2 && x <= center + width / 2 && y >= rect.top && y <= rect.bottom) return node.dataset.bucketIndex;
          }
          return null;
        };
        viewport.addEventListener('pointerdown', event => {
          completed = null;
          gesture = {id:event.pointerId, pointerType:event.pointerType, x:event.clientX, y:event.clientY,
            scroll:viewport.scrollLeft, cancelled:false};
        }, true);
        viewport.addEventListener('pointermove', event => {
          if (gesture && Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) > 8) gesture.cancelled = true;
        }, true);
        viewport.addEventListener('pointerup', event => {
          completed = gesture && gesture.id === event.pointerId ? {
            id:event.pointerId, pointerType:gesture.pointerType, x:event.clientX, y:event.clientY,
            cancelled:gesture.cancelled || Math.abs(viewport.scrollLeft - gesture.scroll) > 3,
          } : null;
          gesture = null;
        }, true);
        viewport.addEventListener('pointercancel', () => {gesture = null; completed = null;}, true);
        viewport.addEventListener('touchstart', event => {if (gesture && event.touches.length > 1) gesture.cancelled = true;}, {passive:true});
        viewport.addEventListener('click', event => {
          const release = completed;
          gesture = null; completed = null;
          let index;
          if (event.detail) {
            if (!event.isTrusted || !release || release.cancelled ||
                (event.pointerId != null && event.pointerId !== release.id) ||
                (release.pointerType !== 'touch' && (Math.abs(event.clientX - release.x) > 1 || Math.abs(event.clientY - release.y) > 1))) return;
            // Chrome capture retargets clicks to the viewport and rounds click
            // coordinates; touch adjustment may move them to a neighboring bar.
            // Use this click's precise pointerup position instead.
            index = pointIndex(release.x, release.y, release.pointerType);
          } else {
            index = event.target.closest('[data-bucket-index]')?.dataset.bucketIndex;
          }
          if (index != null && buckets[Number(index)]) options.onBucketClick(buckets[Number(index)], aggregated.mode);
        });
        host.querySelectorAll('.wealth-unified-bucket-target').forEach(node => {
          const focusBars = focused => {
            svg.querySelectorAll('.wealth-unified-flow-bar').forEach(bar => {
              if (bar.dataset.bucketKey === node.dataset.bucketKey) bar.classList.toggle('is-bucket-focused', focused);
            });
          };
          node.addEventListener('focus', () => focusBars(true));
          node.addEventListener('blur', () => focusBars(false));
          node.addEventListener('keydown', event => {
            if (!['Enter', ' '].includes(event.key)) return;
            event.preventDefault(); options.onBucketClick(buckets[Number(node.dataset.bucketIndex)], aggregated.mode);
          });
        });
        markSelection(options.kind);
      }

      if (options.kind !== 'networth') {
        installAmountTooltip(host, buckets, bucket => series.map(item => [item.label, finite(bucket.values?.[item.key])]),
          {daily:aggregated.mode === MODES.DAY});
      }
      const content = host.querySelector('.wealth-unified-content');
      installPanZoom(viewport, content, {
        mode: aggregated.mode,
        bucketCount: buckets.length,
        scale: initialScale(buckets.length, aggregated.mode),
        maxScale: maxScale(buckets.length, aggregated.mode),
      }, options.onNeedOlder || null);
    }

    function markSelection(kind) {
      document.querySelectorAll(`[data-unified-kind="${kind}"] [data-bucket-key]`).forEach(node => {
        const selected = node.dataset.bucketKey === getSelectedKey(kind);
        node.classList.toggle('is-selected', selected);
        if (node.classList.contains('wealth-unified-bucket-target')) node.setAttribute('aria-pressed', String(selected));
      });
    }

    function refreshVisiblePanZoom(hostId) {
      const viewport = document.getElementById(hostId)?.querySelector('.wealth-unified-viewport');
      if (viewport) pendingVisiblePanZoom.get(viewport)?.();
    }

    return {
      renderStateChart, renderFlowChart, installAmountTooltip, hideAmountTooltip, markSelection, refreshVisiblePanZoom,
    };
  }

  window.WealthTimeseriesChartRenderer = Object.freeze({ create });
})();
