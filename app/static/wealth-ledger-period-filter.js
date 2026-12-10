(() => {
  'use strict';

  const period = window.WealthPeriodFilter;
  const ledger = window.WealthLedgerFeature;
  if (!period || !ledger) {
    console.error('Ledger period controls require WealthPeriodFilter and WealthLedgerFeature.');
    return;
  }

  function currentKstYear() {
    if (typeof getKstYearMonth === 'function') return Number(getKstYearMonth().year);
    return new Date().getFullYear();
  }

  function ensureLedgerYearFilter() {
    const monthControl = document.querySelector('.ledger-month-control');
    if (!monthControl) return null;

    let select = document.getElementById('ledgerYearSelect');
    if (!select) {
      select = document.createElement('select');
      select.id = 'ledgerYearSelect';
      select.className = 'heatmap-select';
      select.style.minWidth = '104px';
      select.style.fontSize = '12px';
      select.setAttribute('aria-label', '가계부 연도 선택');
      select.title = '연도를 선택하면 해당 연도 전체를 조회합니다.';
      monthControl.appendChild(select);

      select.addEventListener('change', () => {
        const year = Number(select.value);
        if (!Number.isInteger(year)) return;
        void ledger.selectAnnualYear(year);
      });

      select.addEventListener('pointerdown', () => {
        // 실현손익/배당·이자와 동일하게 연도 컨트롤을 조작하면 연간 보기로 전환한다.
        ledger.setAnnualView(true);
      }, true);
      select.addEventListener('click', () => {
        if (!ledger.isAnnualView()) return;
        const year = Number(select.value);
        if (Number.isInteger(year) && year === Number(ledger.getYear())) void ledger.loadLedger();
      });
    }

    const year = ledger.getYear();
    const years = period.fixedYearRange(currentKstYear(), 6, year);
    const html = years.map((year) => `<option value="${year}">${year}년</option>`).join('');
    if (select.innerHTML !== html) select.innerHTML = html;
    select.value = String(year);
    return select;
  }

  function renderLedgerPeriodAware(data, render) {
    const annual = Boolean(data.__ledger_annual_view || ledger.isAnnualView());
    ensureLedgerYearFilter();
    render(annual ? { ...data, month: Number(ledger.getMonth()) || 1 } : data, { annual });
  }

  ledger.setPeriodRenderer(renderLedgerPeriodAware);

  document.addEventListener('pointerdown', (event) => {
    if (event.target?.closest?.('#ledgerPrevMonthBtn, #ledgerNextMonthBtn, #ledgerTodayMonthBtn, #ledgerMonthPicker')) {
      ledger.setAnnualView(false);
    }
  }, true);

  document.addEventListener('change', (event) => {
    if (event.target?.id === 'ledgerMonthPicker') ledger.setAnnualView(false);
  }, true);

  document.addEventListener('click', (event) => {
    const col = event.target?.closest?.('#ledgerTrendContainer .ledger-trend-col[data-ledger-month]');
    if (!col || !ledger.isAnnualView()) return;
    const month = period.normalizeMonth(col.dataset.ledgerMonth);
    if (month === null) return;
    void ledger.selectMonth(ledger.getYear(), month);
  });

  function install() {
    ensureLedgerYearFilter();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install, { once: true });
  else install();

  window.WealthLedgerPeriodFilter = {
    isAnnualView: ledger.isAnnualView,
    setAnnualView: ledger.setAnnualView,
    mergeAnnualLedger: window.WealthLedgerData.mergeAnnualLedger,
    ensureLedgerYearFilter,
  };
})();
