(function () {
  const originalRender = typeof window.renderDividends === 'function'
    ? window.renderDividends
    : null;
  if (!originalRender) return;

  const { renderSourceStatus, renderAfterTaxPanel, syncAfterTaxVisibility } = window.WealthDividendIntelligenceView;

  document.addEventListener('click', (event) => {
    if (event.target?.closest?.('#dividendModeTabs [data-div-mode]')) setTimeout(syncAfterTaxVisibility, 0);
  });

  function wrappedRender(data) {
    originalRender(data);
    window.WealthDividendBenefitData = data?.dividend_tax_benefits || null;
    window.dispatchEvent(new CustomEvent('wealth:dividend-benefits', {
      detail: window.WealthDividendBenefitData,
    }));
    try {
      renderSourceStatus(data);
    } catch (err) {
      console.warn('배당 예상 출처 표시 실패:', err);
    }
    try {
      renderAfterTaxPanel(data);
    } catch (err) {
      console.warn('포트폴리오 세후 배당수익률 표시 실패:', err);
    }
  }

  window.renderDividends = wrappedRender;
  try {
    renderDividends = wrappedRender;
  } catch (_) {
    // Some browsers expose the top-level function only through window.
  }
})();
