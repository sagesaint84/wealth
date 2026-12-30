/* Investment heatmap presentation. */
(() => {
  'use strict';

  function create({ document, $, html, number, money }) {
    function renderNoHoldings(container) {
      container?.classList.remove('heatmap-single-tile');
      window.WealthOperationFeedback.renderEmpty(container, '보유종목이 없습니다. 증권사 동기화 후 히트맵이 표시됩니다.', { markState: false });
    }

    function renderHoldingCards(container, cards, onCardSelect) {
      renderCardMode(container, cards.map(({ name, sector, weight, value, selectedRate, backgroundColor }) => ({
        name,
        sector,
        weight: Number.isFinite(weight) ? Math.max(0, Math.min(100, weight)) : 0,
        weightText: `${number(weight, 1)}%`,
        valueText: money(value),
        rateText: selectedRate == null ? '' : `${selectedRate >= 0 ? '+' : ''}${number(selectedRate, 2)}%`,
        backgroundColor,
      })), onCardSelect);
    }

    function renderHoldingTreemap(container, tiles, height, period) {
      const displayTiles = tiles.map(({ tile, selectedRate, color }) => {
        const sign = selectedRate >= 0 ? "+" : "";
        const rateText = selectedRate == null ? '' : `${sign}${number(selectedRate, 1)}%`;

        const isTiny = tile.w < 38 || tile.h < 26;
        const isSmall = !isTiny && (tile.w < 62 || tile.h < 42);
        const isMed = !isTiny && !isSmall && (tile.w < 98 || tile.h < 64);

        const infoStr = encodeURIComponent(JSON.stringify({
          period,
          name: tile.name,
          code: tile.code,
          market: tile.market || tile.currency,
          value: tile.market_value_krw,
          cost: tile.cost_value_krw,
          profit: tile.profit_krw,
          rate: tile.rate,
          selected_rate: selectedRate,
          day_change_rate: tile.day_change_rate,
          area_only: !!tile.heatmap_area_only,
          period_changes: tile.period_changes,
          weight: tile.weight,
        }));

        return {
          name: tile.name, rateText, isTiny, isSmall, isMed, infoStr, color,
          left: tile.x.toFixed(1), top: tile.y.toFixed(1),
          width: tile.w.toFixed(1), height: tile.h.toFixed(1),
        };
      });
      renderTreemap(container, displayTiles, height);
    }

    function renderCardMode(container, cards, onCardSelect) {
      if (!container) return;
      container.classList.remove('heatmap-single-tile');

      container.style.height = "auto";
      container.style.position = "static";

      const grid = document.createElement("div");
      grid.className = "heatmap-cards-grid";

      cards.forEach((cardData) => {
        const card = document.createElement("div");
        card.className = "heatmap-card-item heatmap-card-with-sector";
        card.setAttribute("role", "button");
        card.tabIndex = 0;
        card.setAttribute("aria-label", `${cardData.name} 보유종목 보기`);
        card.style.cssText = `background-color:${cardData.backgroundColor};border:1px solid rgba(255,255,255,0.16);cursor:pointer;padding:12px 14px;border-radius:10px;transition:all 0.16s ease;box-shadow:0 2px 6px rgba(0,0,0,0.25);`;

        const heading = document.createElement("div");
        heading.style.cssText = "display:flex;justify-content:space-between;align-items:flex-start;gap:8px;";
        const name = document.createElement("strong");
        name.style.cssText = "font-size:calc(13.5px * var(--wealth-font-scale,1));font-weight:700;color:#ffffff;text-shadow:0 1px 3px rgba(0,0,0,0.55);";
        name.textContent = cardData.name == null ? "" : String(cardData.name);
        const rate = document.createElement("b");
        rate.className = "heatmap-card-rate";
        rate.textContent = cardData.rateText;
        heading.append(name, rate);

        const sector = document.createElement("span");
        sector.className = "heatmap-card-sector";
        sector.textContent = cardData.sector || "기타";
        sector.title = sector.textContent;

        const details = document.createElement("div");
        details.style.cssText = "display:flex;justify-content:space-between;align-items:baseline;margin-top:8px;";
        const value = document.createElement("small");
        value.style.cssText = "font-size:calc(11.5px * var(--wealth-font-scale,1));color:rgba(255,255,255,0.85);";
        value.textContent = cardData.valueText;
        const weight = document.createElement("span");
        weight.className = "heatmap-card-weight";
        weight.textContent = cardData.weightText;
        details.append(value, weight);

        const track = document.createElement("div");
        track.className = "heatmap-card-weight-track";
        track.setAttribute("role", "meter");
        track.setAttribute("aria-label", "보유 비중");
        track.setAttribute("aria-valuemin", "0");
        track.setAttribute("aria-valuemax", "100");
        track.setAttribute("aria-valuenow", String(cardData.weight));
        const fill = document.createElement("div");
        fill.className = "heatmap-card-weight-fill";
        fill.style.width = cardData.weight + "%";
        track.append(fill);
        card.append(heading, sector, details, track);
        card.addEventListener("click", () => onCardSelect(cardData.name));
        card.addEventListener("keydown", (event) => {
          if (event.key !== "Enter" && event.key !== " ") return;
          event.preventDefault();
          onCardSelect(cardData.name);
        });
        grid.appendChild(card);
      });

      container.textContent = "";
      container.appendChild(grid);
    }

function renderLegend({ cap, theme, maxCap, periodLabel }) {
  const legLeft = $("#legendCapLeft");
  const legRight = $("#legendCapRight");
  const legBar = $("#legendBar");
  const legText = $("#legendText");
  const capSel = document.getElementById("heatmapCapSelect");

  if (capSel) {
    const autoOpt = capSel.querySelector("option[value='auto']");
    if (autoOpt) autoOpt.textContent = `범위: 자동 (±${cap}%)`;
    if (maxCap && capSel.value !== maxCap) capSel.value = maxCap;
  }

  if (legLeft) legLeft.textContent = `-${cap}%`;
  if (legRight) legRight.textContent = `+${cap}%`;
  if (legBar) legBar.className = `legend-bar theme-${theme}`;
  if (legText) {
    if (theme === "us") legText.textContent = "하락(Red) ← 0 → 상승(Green)";
    else if (theme === "neon") legText.textContent = "하락(Cyan) ← 0 → 상승(Violet)";
    else legText.textContent = "하락(Blue) ← 0 → 상승(Red)";
  }
}

function renderTreemap(container, tiles, height) {
  if (!tiles.length) {
    window.WealthOperationFeedback.renderEmpty(container, '평가금액이 있는 보유종목이 없습니다.', { markState: false });
    return;
  }
  container.style.position = "relative";
  container.style.height = height + "px";
  container.classList.toggle('heatmap-single-tile', tiles.length === 1);
  container.innerHTML = tiles.map((tile) => {
    const { isTiny, isSmall, isMed, rateText } = tile;
    let inner = "";
    if (isTiny) {
      inner = `<span class="tile-tiny-dot"></span>`;
    } else if (isSmall) {
      inner = `<span class="tile-name small">${html(tile.name)}</span><span class="tile-rate small">${rateText}</span>`;
    } else if (isMed) {
      inner = `<strong class="tile-name med">${html(tile.name)}</strong><span class="tile-rate med">${rateText}</span>`;
    } else {
      inner = `<strong class="tile-name">${html(tile.name)}</strong><span class="tile-rate">${rateText}</span>`;
    }


    return `<div class="heatmap-tile" role="button" tabindex="0" aria-label="${html(tile.name)} 보유종목 보기" data-symbol="${html(tile.name)}" data-info="${tile.infoStr}" style="left:${tile.left}px;top:${tile.top}px;width:${tile.width}px;height:${tile.height}px;background-color:${tile.color};"><div class="heatmap-tile-inner">${inner}</div></div>`;
  }).join("");
}

function renderTooltip(tooltipEl, display, position) {
  if (!display) {
    tooltipEl.style.display = "none";
    return;
  }
  tooltipEl.innerHTML = `
        <div class="heatmap-tooltip-title">
          <strong>${html(display.name)}</strong>
          <span>${html(display.code)} · ${html(display.market)}</span>
        </div>
        <div class="heatmap-tooltip-row">
          <span class="label">포지션 규모:</span>
          <span class="val">${html(display.valueText)} (${html(display.weightText)}%)</span>
        </div>
        ${display.selectedRateText == null ? '' : `<div class="heatmap-tooltip-row">
          <span class="label">${html(display.periodLabel)}:</span>
          <span class="val" style="color:${display.rateColor};font-weight:var(--wealth-body-weight,700);">${display.sign}${html(display.selectedRateText)}%</span>
        </div>`}
        ${display.totalRateText == null ? '' : `<div class="heatmap-tooltip-row">
          <span class="label">누적 수익률:</span>
          <span class="val" style="color:${display.totalRateColor};font-weight:var(--wealth-body-weight,700);">${display.totalSign}${html(display.totalRateText)}% (${display.profitSign}${html(display.profitText)})</span>
        </div>`}
      `;
  tooltipEl.style.display = "block";
  tooltipEl.style.left = position.left;
  tooltipEl.style.top = position.top;
}

    function bindInteractions(container, { onSelect, getPeriod, getSelectedRate, periodLabels, money, number }) {
      const tooltipEl = document.getElementById("heatmapTooltip");
      if (!container || !tooltipEl) return;

      // 중복 이벤트 리스너 방지 플래그
      if (container._heatmapBound) return;
      container._heatmapBound = true;

      container.addEventListener("mousemove", (e) => {
        const tile = e.target.closest(".heatmap-tile");
        if (!tile || !tile.dataset.info) {
          renderTooltip(tooltipEl, null);
          return;
        }
        try {
          const rawInfo = tile.dataset.info.startsWith("%") ? decodeURIComponent(tile.dataset.info) : tile.dataset.info;
          const info = JSON.parse(rawInfo);
          const period = info.period || getPeriod() || "1D";
          const selRate = info.selected_rate == null ? null : getSelectedRate(info, period);
          const sign = selRate >= 0 ? "+" : "";
          const rateColor = selRate >= 0 ? "#f43f5e" : "#38bdf8";
          const totalRateColor = (info.rate || 0) >= 0 ? "#f43f5e" : "#38bdf8";
          const periodLabel = periodLabels[period] || period;

          const x = Math.min(Math.max(140, e.clientX), window.innerWidth - 140);
          const y = Math.max(70, e.clientY);
          renderTooltip(tooltipEl, {
            name: info.name, code: info.code, market: info.market || 'KRX',
            valueText: money(info.value), weightText: number(info.weight, 1),
            periodLabel, rateColor, sign, selectedRateText: selRate == null ? null : number(selRate, 2),
            totalRateColor, totalSign: (info.rate || 0) >= 0 ? "+" : "",
            totalRateText: info.area_only || selRate == null ? null : number(info.rate, 2),
            profitSign: (info.profit || 0) >= 0 ? "+" : "", profitText: money(info.profit),
          }, { left: x + "px", top: y + "px" });
        } catch (err) {
          console.warn("Tooltip info parse error:", err);
          renderTooltip(tooltipEl, null);
        }
      });

      container.addEventListener("mouseleave", () => {
        if (tooltipEl) renderTooltip(tooltipEl, null);
      });

      container.addEventListener("click", (e) => {
        const tile = e.target.closest(".heatmap-tile");
        if (!tile || !tile.dataset.symbol) return;
        onSelect(tile.dataset.symbol);
      });
      container.addEventListener("keydown", (e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        const tile = e.target.closest(".heatmap-tile");
        if (!tile || !tile.dataset.symbol) return;
        e.preventDefault();
        onSelect(tile.dataset.symbol);
      });
    }

    function createTreemapRenderer({getEffectiveCap,getHeatmapColor,squarify,selectedRate,updateHeatmapLegendUI,bindHeatmapInteractions}) {
      function renderTreemapContainer(container, items, period = "1D", theme = "kr", capSetting = "auto") {
      if (!container) return;
      if (!items.length) {
        renderTreemap(container, []);
        return;
      }

      const maxCap = getEffectiveCap(period, capSetting, items);
      // Hidden tabs have no measurable width. Render after the tab becomes visible.
      const width = container.clientWidth;
      if (width <= 0) return;

      const height = Math.max(380, Math.min(540, Math.round(width * 0.46)));


      const tiles = squarify(items, 0, 0, width, height);

      const coloredTiles = tiles.map((tile) => {
        const rate = selectedRate(tile, period);
        return { tile, selectedRate:rate, color: getHeatmapColor(rate, maxCap, theme) };
      });
      renderHoldingTreemap(container, coloredTiles, height, period);


      updateHeatmapLegendUI(period, theme, capSetting, items);
      bindHeatmapInteractions(container);
    }

      return renderTreemapContainer;
    }

    return {
      renderCardMode, renderLegend, renderTreemap, renderTooltip, bindInteractions,
      renderNoHoldings, renderHoldingCards, renderHoldingTreemap, createTreemapRenderer,
    };
  }

  window.WealthHeatmapView = { create };
})();
