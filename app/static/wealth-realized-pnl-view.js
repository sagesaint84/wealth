(() => {
  'use strict';

  function isStockPnlRecord(record) {
    const type = String(record.asset_type || '').toLowerCase();
    const code = String(record.code || '').toUpperCase();
    const broker = String(record.broker || '').trim();
    const name = String(record.name || '');
    return type !== 'real_estate' && code !== 'REAL_ESTATE' && broker !== '부동산' &&
      !name.startsWith('[부동산]') && !record.re_id && !record.real_estate_name;
  }

  function formatOptionalTossWtsFxDisplay(record, value, formatter) {
    return record?.source === 'toss_wts' && value == null ? '—' : formatter(value);
  }

  function formatOptionalRealizedPnlValue(value, formatter, finiteRealizedPnlNumber) {
    const parsed = finiteRealizedPnlNumber(value);
    return parsed === null ? '—' : formatter(parsed);
  }

  function renderSummary({ $, money, number, totalPnl, recordCount, completenessNote, totalWin, winCount, totalLoss, lossCount, winRate }) {
    const totalEl = $("#pnlTotal");
    if (totalEl) {
      totalEl.textContent = `${totalPnl > 0 ? '+' : ''}${money(totalPnl)}`;
      totalEl.className = `div-card-val ${totalPnl > 0 ? 'gain' : (totalPnl < 0 ? 'loss' : '')}`;
    }
    $("#pnlTotalCount") && ($("#pnlTotalCount").textContent = `총 ${recordCount}건 매도${completenessNote ? ` · ${completenessNote}` : ''}`);

    $("#pnlTotalWin") && ($("#pnlTotalWin").textContent = `+${money(totalWin)}`);
    $("#pnlWinCount") && ($("#pnlWinCount").textContent = `${winCount}건 실현`);

    $("#pnlTotalLoss") && ($("#pnlTotalLoss").textContent = `${money(totalLoss)}`);
    $("#pnlLossCount") && ($("#pnlLossCount").textContent = `${lossCount}건 실현`);

    const winRateEl = $("#pnlWinRate");
    if (winRateEl) {
      winRateEl.textContent = `${number(winRate, 1)}%`;
      winRateEl.className = `div-card-val ${winRate >= 50 ? 'gain' : ''}`;
    }
  }

  function renderLegacyChart(chartWrap, { w, h, pad, zeroY, bars }) {
    chartWrap.innerHTML = `
      <svg class="record-chart" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" style="width:100%;height:240px;overflow:visible;">
        <defs>
          <linearGradient id="pnlGainBarGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#fb7185" />
            <stop offset="100%" stop-color="#e11d48" />
          </linearGradient>
          <linearGradient id="pnlGainBarGradActive" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#f43f5e" />
            <stop offset="100%" stop-color="#fda4af" />
          </linearGradient>
          <linearGradient id="pnlLossBarGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#0284c7" />
            <stop offset="100%" stop-color="#0369a1" />
          </linearGradient>
          <linearGradient id="pnlLossBarGradActive" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#38bdf8" />
            <stop offset="100%" stop-color="#7dd3fc" />
          </linearGradient>
        </defs>
        <!-- 0원 기준 중심선 -->
        <line x1="${pad}" y1="${zeroY}" x2="${w - pad}" y2="${zeroY}" stroke="#334155" stroke-dasharray="3 3" stroke-width="1.2" />
        <line x1="${pad}" y1="200" x2="${w - pad}" y2="200" stroke="#1e293b" stroke-width="1" />
        ${bars}
      </svg>
    `;
  }

  function renderMonthlyDetail({
    container, title, items, month, hasBucketDetail, currentPnlSortField, currentPnlSortOrder,
    html, money, number, finiteRealizedPnlNumber, formatOptionalRealizedPnlValue, formatOptionalTossWtsFxDisplay,
  }) {
    const heading = window.WealthSortableTableView.createHeadingRenderer('data-pnl-sort', currentPnlSortField, currentPnlSortOrder);
    const header = window.WealthSortableTableView.detailHeader(title, { clearId: 'clearPnlMonthBtn', month, hasBucketDetail });
    if (!items.length) {
      window.WealthSortableTableView.renderEmptyDetail(container, header, {
        trustedHtml: '등록된 매도 실현손익 내역이 없습니다. 상단의 <strong>[➕ 손익 추가]</strong> 또는 <strong>[📂 가져오기]</strong> 버튼으로 매도 기록을 등록해보세요.',
      });
      return;
    }

    const rowsHtml = items.map(item => {
      const isUsd = item.currency === 'USD';
      const pnlVal = finiteRealizedPnlNumber(item.pnl_krw);
      const nativePnlVal = finiteRealizedPnlNumber(item.pnl);
      const signValue = pnlVal === null ? nativePnlVal : pnlVal;
      const krwPnlDisplay = formatOptionalRealizedPnlValue(item.pnl_krw, value => `${value > 0 ? '+' : ''}${money(value)}`);
      const colorClass = signValue > 0 ? 'pnl-gain-val' : (signValue < 0 ? 'pnl-loss-val' : 'pnl-zero-val');
      const origText = isUsd ? `${Number(item.pnl) > 0 ? '+' : ''}$${number(item.pnl, 2)}` : '';
      const fxPnlVal = finiteRealizedPnlNumber(item.fx_pnl_krw);
      const wtsFxPnlUnavailable = item.source === 'toss_wts' && item.fx_pnl_krw == null;
      const wtsFxPnlZero = item.source === 'toss_wts' && item.fx_pnl_krw === 0;
      const fxPnlDisplay = formatOptionalTossWtsFxDisplay(item, item.fx_pnl_krw, value => `${Number(value) > 0 ? '+' : ''}${money(value)}`);
      const fxPnlInfo = (isUsd && (wtsFxPnlUnavailable || wtsFxPnlZero || (fxPnlVal !== null && fxPnlVal !== 0))) ? `<br><small style="color:#c4b5fd;">환차손익 ${fxPnlDisplay}</small>` : '';
      const fxRateDisplay = formatOptionalRealizedPnlValue(item.fx_rate, value => `${number(value, 1)}원`);
      const fxInfo = isUsd ? `<br><small style="color:#8da0c7;">환율 ${fxRateDisplay}</small>${fxPnlInfo}` : '';

      let typeBadge = '<span class="td-normal-badge">일반거래</span>';
      if (item.asset_type === 'real_estate' || item.code === 'REAL_ESTATE') {
        typeBadge = '<span class="saving-type-badge badge-sold" style="background:rgba(245,158,11,0.18);color:#f59e0b;border:1px solid rgba(245,158,11,0.35);font-size:calc(11px * var(--wealth-font-scale,1));padding:2px 6px;border-radius:4px;font-weight:var(--wealth-body-weight,700);">🏷️ 부동산</span>';
      } else if (item.is_ipo) {
        typeBadge = '<span class="td-ipo-badge">📦 공모주</span>';
      }

      return `
        <tr>
          <td class="center td-date">${html(item.date)}</td>
          <td class="center"><span class="td-owner-badge">${html(item.owner || '모두')}</span></td>
          <td class="td-stock-col">
            <strong class="td-stock-name">${html(item.name || item.code)}</strong>
            <div class="td-stock-code">${html(item.code || '')}</div>
          </td>
          <td class="center">
            ${typeBadge}
          </td>
          <td class="center"><span class="td-currency">${html(item.currency || 'KRW')}</span></td>
          <td class="num td-orig-amt">${isUsd ? origText : krwPnlDisplay}${fxInfo}</td>
          <td class="num ${colorClass}" style="font-size:calc(13.5px * var(--wealth-font-scale,1));font-weight:var(--wealth-body-weight,700);">${krwPnlDisplay}</td>
          <td class="td-memo">${html(item.memo || '-')}</td>
          <td class="center" style="white-space:nowrap;">
            <div class="account-row-actions" style="justify-content:center;">
              <button class="account-action-button edit-pnl-btn" data-id="${html(String(item.id))}" title="손익 수정" type="button">✎</button>
              <button class="account-action-button mini-delete-button delete-pnl-btn" data-id="${html(String(item.id))}" title="손익 삭제" type="button">🗑️</button>
            </div>
          </td>
        </tr>
      `;
    }).join('');

    container.innerHTML = `
      ${header}
      <div class="detail-table-wrap">
        <table class="detail-table">
          <thead>
            <tr>
              ${heading('date', '매도일', { center: true, style: 'width:95px;' })}
              ${heading('owner', '소유자', { center: true, style: 'width:75px;' })}
              ${heading('name', '종목명 (코드)')}
              ${heading('is_ipo', '유형', { center: true, style: 'width:85px;' })}
              <th class="center" style="width:60px;">통화</th>
              ${heading('pnl', '실현손익', { style: 'text-align:right;width:115px;' })}
              ${heading('pnl_krw', '원화 환산손익', { style: 'text-align:right;width:125px;' })}
              <th>메모 / 계좌</th>
              <th class="center" style="width:65px;">관리</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>
      </div>
    `;
  }

  function hasRealEstateRecords(records, properties = []) {
    const names = properties.map(r => (r.name || '').trim()).filter(n => n.length >= 2);
    const keywords = /부동산|아파트|오피스텔|빌라|주택|단지|상가|토지|건물|원룸|분양권|재개발/i;
    return (records || []).some(r => r.asset_type === 'real_estate' || r.code === 'REAL_ESTATE'
      || r.broker === '부동산' || (r.name && (r.name.includes('[부동산]')
      || r.name.includes('부동산') || names.some(name => r.name.includes(name)) || keywords.test(r.name))));
  }

  function buildLegacyChart(data, isAllYears, selectedPnlMonth, money) {
      // 2. 양방향 막대그래프 (SVG Bar Chart)
      const w = 900, h = 240, pad = 30;
      const zeroY = 120; // 0원 기준선 중앙
      const maxBarH = 80;

      let bars = "";

      if (isAllYears) {
        const yearlySchedule = data.yearly_schedule || [];
        const maxAbsPnl = Math.max(
          ...yearlySchedule.map(s => Math.abs(Number(s.total_krw || 0))),
          100000
        );
        const numYears = Math.max(yearlySchedule.length, 1);
        const barWidth = Math.min(64, Math.max(36, (w - pad * 2) / numYears - 28));

        bars = yearlySchedule.map((item, idx) => {
          const yr = String(item.year);
          const val = Number(item.total_krw || 0);
          const x = pad + ((w - pad * 2) * (idx + 0.5)) / numYears - barWidth / 2;
          const itemCount = (item.items || []).length;

          let barH = 2, y = zeroY - 1;
          let barFill = "#1c263d";
          let textY = zeroY - 8;

          if (val > 0) {
            barH = Math.max(6, (val / maxAbsPnl) * maxBarH);
            y = zeroY - barH;
            barFill = "url(#pnlGainBarGrad)";
            textY = y - 6;
          } else if (val < 0) {
            barH = Math.max(6, (Math.abs(val) / maxAbsPnl) * maxBarH);
            y = zeroY;
            barFill = "url(#pnlLossBarGrad)";
            textY = y + barH + 12;
          }

          const topText = val !== 0 ? `${val > 0 ? '+' : ''}${money(val)}` : '-';
          const textColor = val > 0 ? '#f43f5e' : (val < 0 ? '#38bdf8' : '#64748b');

          return `
        <g class="pnl-bar-group" data-year="${yr}" style="cursor:pointer;">
          <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barWidth.toFixed(1)}" height="${barH.toFixed(1)}" fill="${barFill}" rx="4" opacity="0.95">
            <title>${yr}년 실현손익: ${money(val)} (${itemCount}건) - 클릭시 해당 연도 보기</title>
          </rect>
          <text x="${(x + barWidth / 2).toFixed(1)}" y="${textY.toFixed(1)}" fill="${textColor}" font-size="10" font-weight="700" text-anchor="middle">
            ${topText}
          </text>
          <text x="${(x + barWidth / 2).toFixed(1)}" y="215" fill="#cbd5e1" font-size="11.5" font-weight="700" text-anchor="middle">
            ${yr}년
          </text>
          <text x="${(x + barWidth / 2).toFixed(1)}" y="228" fill="${itemCount > 0 ? '#fbbf24' : '#475569'}" font-size="9" font-weight="600" text-anchor="middle">
            ${itemCount > 0 ? itemCount + '건' : '-'}
          </text>
        </g>
      `;
        }).join('');
      } else {
        const schedule = data.monthly_schedule || [];
        const maxAbsPnl = Math.max(
          ...schedule.map(s => Math.abs(Number(s.total_krw || 0))),
          100000
        );
        const barWidth = 44;

        bars = schedule.map((item, idx) => {
          const m = item.month;
          const val = Number(item.total_krw || 0);
          const x = pad + ((w - pad * 2) * (idx + 0.5)) / 12 - barWidth / 2;
          const isSelected = selectedPnlMonth === m;
          const itemCount = (item.items || []).length;

          let barH = 2, y = zeroY - 1;
          let barFill = "#1c263d";
          let textY = zeroY - 8;

          if (val > 0) {
            barH = Math.max(6, (val / maxAbsPnl) * maxBarH);
            y = zeroY - barH;
            barFill = isSelected ? "url(#pnlGainBarGradActive)" : "url(#pnlGainBarGrad)";
            textY = y - 6;
          } else if (val < 0) {
            barH = Math.max(6, (Math.abs(val) / maxAbsPnl) * maxBarH);
            y = zeroY;
            barFill = isSelected ? "url(#pnlLossBarGradActive)" : "url(#pnlLossBarGrad)";
            textY = y + barH + 12;
          }

          const topText = val !== 0 ? `${val > 0 ? '+' : ''}${money(val)}` : '-';
          const textColor = val > 0 ? '#f43f5e' : (val < 0 ? '#38bdf8' : '#64748b');

          return `
        <g class="pnl-bar-group" data-month="${m}" style="cursor:pointer;">
          <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barWidth.toFixed(1)}" height="${barH.toFixed(1)}" fill="${barFill}" rx="4" opacity="0.95">
            <title>${m}월 실현손익: ${money(val)} (${itemCount}건)</title>
          </rect>
          <text x="${(x + barWidth / 2).toFixed(1)}" y="${textY.toFixed(1)}" fill="${textColor}" font-size="9.5" font-weight="700" text-anchor="middle">
            ${topText}
          </text>
          <text x="${(x + barWidth / 2).toFixed(1)}" y="215" fill="${isSelected ? '#f59e0b' : '#94a3b8'}" font-size="11" font-weight="${isSelected ? '700' : '600'}" text-anchor="middle">
            ${m}월
          </text>
          <text x="${(x + barWidth / 2).toFixed(1)}" y="228" fill="${itemCount > 0 ? '#fbbf24' : '#475569'}" font-size="9" font-weight="600" text-anchor="middle">
            ${itemCount > 0 ? itemCount + '건' : '-'}
          </text>
        </g>
      `;
        }).join('');
      }

    return {w,h,pad,zeroY,bars};
  }

  window.WealthRealizedPnlView = { buildLegacyChart, hasRealEstateRecords, isStockPnlRecord, formatOptionalTossWtsFxDisplay, formatOptionalRealizedPnlValue, renderSummary, renderLegacyChart, renderMonthlyDetail };
})();
