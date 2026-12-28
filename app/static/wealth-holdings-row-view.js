/* Shared holding rows and table presentation. Selection, aggregation and events stay with the feature controller. */
(() => {
  'use strict';

  const groups = new WeakMap();
  function chartButton(item, html) {
    const price = item.current_price == null ? '' : ' data-price="' + html(String(item.current_price)) + '"';
    return `<button class="stock-chart-btn" data-code="${html(item.code)}" data-name="${html(item.name || item.code)}"${price}
      data-currency="${html(item.currency)}" title="인터랙티브 차트" aria-label="${html(item.name || item.code)} 차트" type="button"><span class="wealth-ui-icon" data-icon="portfolio" aria-hidden="true"></span></button>`;
  }

  function create({ html, number, money, signClass }) {
    function renderAccountDetail(detail, variant = 'general') {
      const quantityDigits = variant === 'tax' ? 0 : 4;
      return `
      <span class="holding-account-detail">
        ${html(detail.broker)} ${html(detail.accountName)}${html(detail.ownerLabel || '')} ${number(detail.quantity, quantityDigits)}주
        <button class="mini-edit-button edit-button" data-id="${detail.id}" title="수정" aria-label="계좌 보유종목 수정" type="button"><span class="wealth-ui-icon" data-icon="edit" aria-hidden="true"></span></button>
        <button class="mini-edit-button delete-button" data-id="${detail.id}" title="삭제" aria-label="계좌 보유종목 삭제" type="button"><span class="wealth-ui-icon" data-icon="delete" aria-hidden="true"></span></button>
      </span>
    `;
    }

    function renderRow(item, { accounts, variant = 'general' }) {
      const isTax = variant === 'tax';
      const quantityDigits = isTax ? 0 : 4;
      const alignment = isTax ? ' style="text-align:left;"' : '';
      const formatAmount = isTax ? value => `₩${number(value, 0)}` : money;
      const dayRate = Number(item.day_change_rate || 0);
    return `
      <tr data-code="${html(item.code)}">
        <td class="holding-name-cell"${alignment}>
          <strong class="holding-name-link" data-code="${html(item.code)}" data-name="${html(item.name)}" data-price="${item.current_price}" data-currency="${item.currency}">
            ${html(item.name)}
          </strong>
          <small>${html(item.code)} · ${html(item.market || item.currency || (isTax ? 'KRW' : item.currency))}</small>
        </td>
        <td${alignment}>
          <span class="sector-badge">${html(item.sector || '기타')}</span>
        </td>
        <td class="holding-accounts"${alignment}>${accounts}</td>
        <td>${number(item.quantity, quantityDigits)}</td>
        <td><strong>${formatAmount(item.market_value_krw)}</strong></td>
        <td class="${signClass(item.profit_krw)}">${item.profit_krw >= 0 ? "+" : ""}${formatAmount(item.profit_krw)}</td>
        <td class="${signClass(item.return_rate)}">${item.return_rate >= 0 ? "+" : ""}${number(item.return_rate, 2)}%</td>
        <td class="${signClass(dayRate)}">${dayRate >= 0 ? "+" : ""}${number(dayRate, 2)}%</td>
        <td style="text-align:center;">
          ${chartButton(item, html)}
          ${isTax ? '' : '<button type="button" class="button text compact" data-holding-plans>투자계획</button>'}
        </td>
      </tr>
    `;
    }

    function renderTable({ document, $, items, sortField, sortOrder, getAccountDetails }) {
      const mobileSort = document.getElementById('holdingMobileSort');
      const direction = document.getElementById('holdingMobileSortDirection');
      const headerFor = field => document.querySelector(`#holdingsBody`)?.closest('table')?.querySelector(`th[data-sort="${field}"]`);
      if (mobileSort && direction) {
        mobileSort.value = sortField;
        direction.textContent = sortOrder === 'asc' ? '오름차순' : '내림차순';
        mobileSort.onchange = () => headerFor(mobileSort.value)?.click();
        direction.onclick = () => headerFor(mobileSort.value)?.click();
      }
      document.querySelectorAll('.sortable-th').forEach(th => {
        th.classList.remove('sort-asc', 'sort-desc');
        if (th.dataset.sort === sortField) {
          th.classList.add(sortOrder === 'asc' ? 'sort-asc' : 'sort-desc');
        }
      });

      const tbody = $("#holdingsBody");
      if (!tbody) return;

      tbody.innerHTML = items.map((item) => {
        const accounts = getAccountDetails(item).map(detail => renderAccountDetail(detail)).join("");
        return renderRow(item, { accounts });
      }).join("");

      tbody.querySelectorAll('[data-holding-plans]').forEach((button,i) => groups.set(button,items[i].items));
      $("#emptyHoldings") && ($("#emptyHoldings").hidden = items.length > 0);
      $(".table-wrap") && ($(".table-wrap").hidden = items.length === 0);
    }

    return Object.freeze({ renderRow, renderAccountDetail, renderTable });
  }

  window.WealthHoldingsRowView = Object.freeze({ create, chartButton, groupFor: button => groups.get(button) });
})();
