(() => {
  'use strict';

  function normalizeMonthlyDividendSchedule(monthlySchedule) {
    if (Array.isArray(monthlySchedule)) return monthlySchedule;
    if (!monthlySchedule || typeof monthlySchedule !== "object") return [];

    return Object.entries(monthlySchedule)
      .map(([key, value]) => {
        const item = value && typeof value === "object" && !Array.isArray(value) ? value : {};
        const itemMonth = Number(item.month);
        const keyMonth = Number(key);
        return {
          ...item,
          month: Number.isFinite(itemMonth) ? itemMonth : (Number.isFinite(keyMonth) ? keyMonth : 0),
          items: Array.isArray(item.items) ? item.items : [],
        };
      })
      .sort((left, right) => left.month - right.month);
  }

  function renderTexts(texts) {
    if (Object.prototype.hasOwnProperty.call(texts, 'divCardLabel3')) {
      const split = String(texts.divCardLabel3).startsWith('분리과세');
      for (const [id, category] of [['divMonthlyAvg', 'special'], ['divPayingCount', 'general']]) {
        const node = document.getElementById(id);
        if (node) {
          if (split) node.dataset.incomeCategory = category;
          else delete node.dataset.incomeCategory;
        }
      }
    }
    Object.entries(texts).forEach(([id, text]) => {
      const node = document.getElementById(id);
      if (node) node.textContent = text;
    });
  }

  function renderActual({ $, texts, periodLabel }) {
    renderTexts(texts);
    const title = $('#dividendChartTitle');
    if (title) title.textContent = '📊 ' + periodLabel + ' 실제 배당금 입금 추이';

    const chartWrap = $('#dividendBarChartWrap');
    if (chartWrap && !chartWrap.firstElementChild && !window.WealthUnifiedTimeseries?.renderDividend) {
      window.WealthOperationFeedback.renderMessage(chartWrap, '배당 차트를 불러오는 중…');
    }
  }

  function renderEstimatedChart({
    $, html, money, chartBars, w, h, pad, hBarArea, barWidth, axisEndX, monthLabelY, countLabelY, periods = [],
  }) {
    const bars = chartBars.map(({ m, idx, val, x, y, barH, isSelected, itemCount, labelX, valueLabelY }) => {
      const topText = val > 0 ? money(val) : "-";
      const barFill = isSelected ? "url(#divBarGradActive)" : (val > 0 ? "url(#divBarGrad)" : "#1c263d");

      return `
        <g class="dividend-bar-group" data-month="${m}" data-bucket-index="${idx}" tabindex="0" role="img" aria-label="${m}월 예상 배당금 ${html(money(val))}">
          <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barWidth.toFixed(1)}" height="${barH.toFixed(1)}" fill="${barFill}" rx="4" opacity="0.95">
            <title>${m}월 예상 배당금: ${money(val)} (${itemCount}개 종목)</title>
          </rect>
          <text x="${labelX.toFixed(1)}" y="${valueLabelY.toFixed(1)}" fill="${val > 0 ? '#f3f5ff' : '#64748b'}" font-size="9.5" font-weight="700" text-anchor="middle">
            ${topText}
          </text>
          <text x="${labelX.toFixed(1)}" y="${monthLabelY.toFixed(1)}" fill="${isSelected ? '#c4b5fd' : '#94a3b8'}" font-size="11" font-weight="${isSelected ? '700' : '600'}" text-anchor="middle">
            ${periods[idx] ? periods[idx].slice(2).replace('-', '.') : m + '월'}
          </text>
          <text x="${labelX.toFixed(1)}" y="${countLabelY.toFixed(1)}" fill="${itemCount > 0 ? '#8e70fa' : '#475569'}" font-size="9" font-weight="600" text-anchor="middle">
            ${itemCount > 0 ? itemCount + '종목' : '-'}
          </text>
        </g>
      `;
    }).join('');

    const chartWrap = $("#dividendBarChartWrap");
    if (chartWrap) {
      chartWrap.innerHTML = `
        <svg class="record-chart" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" style="width:100%;height:240px;overflow:visible;">
          <defs>
            <linearGradient id="divBarGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#a78bfa" />
              <stop offset="100%" stop-color="#6366f1" />
            </linearGradient>
            <linearGradient id="divBarGradActive" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#38bdf8" />
              <stop offset="100%" stop-color="#818cf8" />
            </linearGradient>
          </defs>
          <line x1="${pad}" y1="${hBarArea}" x2="${axisEndX}" y2="${hBarArea}" stroke="#283758" stroke-width="1.2" />
          ${bars}
        </svg>
      `;
    }
  }

  function selectDividendRecords(records, year, owner) {
    const allYears = year === 'all' || year === '전체';
    return (records || []).filter(r =>
      (allYears || String(r.date || '').startsWith(String(year) + '-'))
      && (owner === '모두' || (r.owner || '모두') === owner)
      && r.income_type !== 'account_interest' && r.income_kind !== 'interest');
  }

  function buildEstimatedChart(schedule, selectedDividendMonth) {
      // 2. 1월~12월 월별 막대그래프 (SVG Bar Chart)
      const maxMonthly = Math.max(...schedule.map(s => Number(s.total_krw || 0)), 1);

      const w = 900, h = 240, pad = 30;
      const hBarArea = 170;
      const barWidth = 44;

      const chartBars = schedule.map((item, idx) => {
        const m = item.month;
        const val = Number(item.total_krw || 0);
        const x = pad + ((w - pad * 2) * (idx + 0.5)) / 12 - barWidth / 2;
        const barH = val > 0 ? Math.max(8, (val / maxMonthly) * (hBarArea - 25)) : 2;
        const y = hBarArea - barH;
        const isSelected = selectedDividendMonth === m;

        const itemCount = (item.items || []).length;
        return {
          m, idx, val, x, y, barH, isSelected, itemCount,
          labelX: x + barWidth / 2, valueLabelY: y - 6,
        };
      });

    return {chartBars,w,h,pad,hBarArea,barWidth};
  }

  window.WealthDividendSummaryView = { buildEstimatedChart, selectDividendRecords, normalizeMonthlyDividendSchedule, renderTexts, renderActual, renderEstimatedChart };
})();
