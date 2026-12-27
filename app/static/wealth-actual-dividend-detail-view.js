(() => {
  'use strict';

  function incomeCategory(item) {
    if(item.income_kind==='interest')return '';
    const totals=window.WealthDividendScreenModel?.actualBreakdown([item]);
    if(!totals || totals.pending>0 || (totals.high>0 && totals.general>0))return '';
    return totals.high>0?'special':totals.general>0?'general':'';
  }

  function actualRows(data, bucketDetail, month, year, scope, dateScope) {
    if (scope && data) {
      const rows = [...(data.records || []).map(r => ({...r,income_kind:'dividend'})),
        ...(data.interest_records || []).map(r => ({...r,income_kind:'interest'}))];
      bucketDetail = {items:rows.filter(r => dateScope.contains(scope,r.date)),
        key:scope.from,mode:'1D',scopeLabel:dateScope.label(scope)};
    }
    if (bucketDetail) month = bucketDetail.key;
    const records = bucketDetail?.items || [
      ...(data?.records || []).map(r => ({...r,income_kind:'dividend'})),
      ...(data?.interest_records || []).map(r => ({...r,income_kind:'interest'}))];
    let items = [...records];
    if (!bucketDetail && month >= 1 && month <= 12) {
      const m = String(month).padStart(2,'0');
      items = records.filter(r => {
        const [y, rm] = String(r.date || '').split('-');
        return rm === m && (!year || year === 'all' || y === String(year));
      });
    }
    const interestCount = items.filter(r => r.income_kind === 'interest').length;
    return {items, month, bucketDetail, interestCount, dividendCount:items.length-interestCount,
      sumKrw:items.reduce((n,r) => n + Number(r.amount_krw || 0),0)};
  }

  function render({ container, title, items, month, hasBucketDetail, currentDivSortField, currentDivSortOrder, html, money, number }) {
    const heading = window.WealthSortableTableView.createHeadingRenderer('data-div-sort', currentDivSortField, currentDivSortOrder);
    const header = window.WealthSortableTableView.detailHeader(title, { clearId: 'clearDivMonthBtn', month, hasBucketDetail });
    if (!items.length) {
      window.WealthSortableTableView.renderEmptyDetail(container, header, {
        trustedHtml: '등록된 실제 배당금 내역이 없습니다. 상단의 <strong>[➕ 배당 추가]</strong> 또는 <strong>[📂 가져오기]</strong> 버튼으로 입금 내역을 기록해보세요.',
      });
      return;
    }

    const rowsHtml = items.map(item => {
      const isUsd = item.currency === 'USD';
      const origAmt = isUsd ? `$${number(item.amount, 2)}` : money(item.amount_krw);
      const fxInfo = isUsd ? `<br><small class="td-fx-info">환율 ${number(item.fx_rate, 1)}원</small>` : '';

      return `
        <tr>
          <td class="center td-date">${html(item.date)}</td>
          <td class="center"><span class="td-owner-badge">${html(item.owner || '모두')}</span></td>
          <td class="td-stock-col">
            <strong class="td-stock-name">${html(item.name || item.code)}</strong>
            <div class="td-stock-code">${html(item.code || '')}</div>
          </td>
          <td class="center"><span class="td-owner-badge" title="${html(item.high_dividend_reason || '')}">${item.income_kind === 'interest' ? '이자' : html(item.high_dividend_status || item.tax_estimate?.tax_type_label || '배당')}</span></td>
          <td class="center"><span class="td-currency">${html(item.currency || 'KRW')}</span></td>
          <td class="num td-orig-amt">${origAmt}${fxInfo}</td>
          <td class="num td-krw-amt ${item.income_kind === 'interest' ? 'wealth-interest-tone' : 'wealth-dividend-tone'}" data-income-category="${incomeCategory(item)}" style="font-size:calc(13.5px * var(--wealth-font-scale,1));font-weight:var(--wealth-body-weight,700);">${money(item.amount_krw)}</td>
          <td class="td-memo">${html(item.memo || '-')}${item.source === 'ledger_interest' ? `<br><span class="td-owner-badge">가계부 연동</span><br>${html(item.account_name || '')}` : ''}</td>
          <td class="center" style="white-space:nowrap;">
            ${item.source === 'ledger_interest' ? '<span title="원본 가계부 거래에서 수정하거나 삭제해 주세요">가계부에서 수정</span>' : item.income_kind === 'interest' ? '<span title="이자 내역은 읽기 전용입니다">읽기 전용</span>' : `<div class="account-row-actions" style="justify-content:center;">
              <button class="account-action-button edit-actual-div-btn" data-id="${html(String(item.id))}" title="배당 수정" type="button">✎</button>
              <button class="account-action-button mini-delete-button delete-actual-div-btn" data-id="${html(String(item.id))}" title="배당 삭제" type="button">🗑️</button>
            </div>`}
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
              ${heading('date', '입금일', { center: true, style: 'width:95px;' })}
              ${heading('owner', '소유자', { center: true, style: 'width:75px;' })}
              ${heading('name', '종목명 (코드)')}
              <th class="center" style="width:55px;">유형</th>
              <th class="center" style="width:60px;">통화</th>
              ${heading('amount', '입금액', { style: 'text-align:right;width:115px;' })}
              ${heading('amount_krw', '원화 환산금액', { style: 'text-align:right;width:125px;' })}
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

  // Combine display rows only. Account-level forecasts remain available for
  // receipt exclusion and calculation upstream.
  function groupEstimatedItems(items) {
    const groups = new Map();
    for (const item of items) {
      const code = String(item.code || '').trim().toUpperCase();
      if (!code || item.amountUnavailable) {
        groups.set(Symbol(), {...item});
        continue;
      }
      const key = JSON.stringify([code, item.currency || 'KRW', item.period || '', item.payment_date || '']);
      const prior = groups.get(key);
      if (!prior) {
        groups.set(key, {...item});
        continue;
      }
      prior.quantity = Number(prior.quantity || 0) + Number(item.quantity || 0);
      prior.payout_orig = Number(prior.payout_orig || 0) + Number(item.payout_orig || 0);
      prior.payout_krw = Number(prior.payout_krw || 0) + Number(item.payout_krw || 0);
      if (!prior.name || prior.name === prior.code) prior.name = item.name || prior.name;
      if (prior.basis_url !== item.basis_url) prior.basis_url = null;
      if (prior.timing_label !== item.timing_label) prior.timing_label = prior.period;
      if (prior.per_share_orig !== item.per_share_orig) prior.per_share_orig = null;
    }
    return [...groups.values()];
  }

  function renderEstimated({ container, title, items, month, html, money, number, emptyMessage, clearable = true, originalCurrencyOnly = false }) {
    if (!items.length) {
      const emptyMsg = emptyMessage || (month ? `${month}월에 지급 예정인 배당금 내역이 없습니다.` : `표시할 배당 내역이 없습니다.`);
      const header = window.WealthSortableTableView.detailHeader(title);
      window.WealthSortableTableView.renderEmptyDetail(container, header, { message: emptyMsg });
      return;
    }

    const cardsHtml = groupEstimatedItems(items).map(item => {
      const isUsd = item.currency === 'USD';
      const origText = isUsd ? `$${number(item.payout_orig, 2)}` : money(item.payout_krw);
      const basis = html(item.basis_label || '근거 확인 불가');
      const link = item.basis_url ? ` <a href="${html(item.basis_url)}" title="${basis}" aria-label="출처: ${basis}" target="_blank" rel="noopener noreferrer">↗</a>` : '';
      const unit = Number.isFinite(item.per_share_orig) && item.per_share_orig > 0
        ? ` · 주당 ${isUsd ? '$' : '₩'}${number(item.per_share_orig, 2)}` : '';
      const timing = item.timing_label ? html(item.timing_label) : item.dated ? html(item.payment_date) : html(String(item.period || '').replace('-', ' - '));

      const qualification = item.high_dividend_qualification;
      const qualified = qualification?.status === 'official_qualified'
        && ['no_correction_indicated', 'latest_kind_listing'].includes(qualification.correction_review);
      const qualificationUrl = typeof qualification?.source_url === 'string'
        && (qualification.source_url.startsWith('https://dart.fss.or.kr/')
          || qualification.source_url.startsWith('https://kind.krx.co.kr/')) ? qualification.source_url : null;
      const qualificationLabel = qualification?.business_year ? ` · ${html(qualification.business_year)} 사업연도` : '';
      const qualificationBadge = item.high_dividend_auto ? '<small>✅ 고배당 분리과세 · 자동 계산</small>' : qualified ? `<small title="기업 공시 기준입니다. 해당 배당의 사업연도와 분리과세 신청 여부는 별도 확인하세요.">✅ 고배당 공시 해당 · 분리과세 검토${qualificationLabel}${qualificationUrl ? ` <a href="${html(qualificationUrl)}" target="_blank" rel="noopener noreferrer">↗</a>` : ''}</small>` : '';
      return `
        <div class="div-item-card">
          <div class="div-item-info">
            <strong>${html(item.name)}</strong>
            <span>${html(item.code)} · ${number(item.quantity, 2)}주</span>
            <small>${timing}${unit}${link}</small>
            ${qualificationBadge}
          </div>
          <div class="div-item-val">
            <strong class="wealth-dividend-tone">${item.amountUnavailable ? '금액 확인 불가' : originalCurrencyOnly && isUsd ? origText : money(item.payout_krw)}</strong>
            <small>${isUsd && !originalCurrencyOnly ? origText : ''}</small>
          </div>
        </div>
      `;
    }).join('');

    container.innerHTML = `
      ${window.WealthSortableTableView.detailHeader(title, { clearId: clearable ? 'clearDivMonthBtn' : undefined, month })}
      <div class="div-detail-grid div-forecast-detail-grid">
        ${cardsHtml}
      </div>
    `;
  }

  window.WealthActualDividendDetailView = { actualRows, render, renderEstimated, groupEstimatedItems };
})();
