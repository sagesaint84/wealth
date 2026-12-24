(() => {
  'use strict';
  const originalRender = window.renderDividends;
  if (typeof originalRender !== 'function') return;
  const {renderAfterTaxPanel} = window.WealthDividendIntelligenceView;
  let revision = 0;
  let loadedOwner = null;
  let loadingOwner = null;

  function publishBenefits(data) {
    window.WealthDividendBenefitData = data?.dividend_tax_benefits || null;
    window.dispatchEvent(new CustomEvent('wealth:dividend-benefits', {detail:window.WealthDividendBenefitData}));
  }

  function wrappedRender(data) {
    originalRender(data);
    if (window.WealthTaxWorkspace?.isActive?.()) {
      publishBenefits(data);
      renderAfterTaxPanel(data);
    }
  }

  async function loadTaxDividend({force = false} = {}) {
    if (!window.WealthTaxWorkspace?.isActive?.()) return;
    const owner = document.querySelector('.family-tabs .family-tab.active')?.dataset?.owner || '모두';
    if (!force && (owner === loadedOwner || owner === loadingOwner)) return;
    const current = ++revision;
    loadingOwner = owner;
    loadedOwner = null;
    const body = window.WealthTaxWorkspace.ensure();
    if (!body) return;
    let status = document.getElementById('dividendTaxLoadStatus');
    if (!status) {
      status = document.createElement('p');
      status.id = 'dividendTaxLoadStatus';
      body.appendChild(status);
    }
    const existing = document.getElementById('portfolioAfterTaxDividendPanel');
    if (existing) existing.hidden = true;
    status.textContent = '배당 세금 자료 조회 중…';
    try {
      const response = await fetch('/api/dividends?owner=' + encodeURIComponent(owner), {credentials:'same-origin', cache:'no-store'});
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const data = await response.json();
      if (current !== revision || !window.WealthTaxWorkspace?.isActive?.() ||
          owner !== (document.querySelector('.family-tabs .family-tab.active')?.dataset?.owner || '모두')) return;
      publishBenefits(data);
      renderAfterTaxPanel(data);
      const panel = document.getElementById('portfolioAfterTaxDividendPanel');
      if (panel) panel.hidden = false;
      status.textContent = '';
      loadedOwner = owner;
    } catch (_) {
      if (current === revision) status.textContent = '배당 세금 자료를 조회하지 못했습니다. 세금 화면을 다시 열어 주세요.';
    } finally {
      if (current === revision) loadingOwner = null;
    }
  }

  function syncTax() {
    if (!window.WealthTaxWorkspace?.isActive?.()) {
      revision++;
      loadedOwner = null;
      loadingOwner = null;
      return;
    }
    void loadTaxDividend();
  }
  document.addEventListener('click', event => {
    if (event.target?.closest?.('.account-cat-tab, .family-tabs .family-tab')) setTimeout(syncTax, 0);
  });
  window.addEventListener('wealth:view', () => setTimeout(syncTax, 0));
  window.addEventListener('wealth:assets-ready', () => setTimeout(syncTax, 0));
  window.addEventListener('wealth:financial-data', () => void loadTaxDividend({force:true}));
  window.renderDividends = wrappedRender;
  try { renderDividends = wrappedRender; } catch (_) { /* window-only binding */ }
})();
