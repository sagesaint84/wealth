(() => {
  'use strict';
  const { boolValue } = window.WealthFormValues;

  let visibilityContext = '';
  let simulationRevision = 0;
  let visibilityOwner = '';

  function money(value) {
    if (value === null || value === undefined || Number.isNaN(Number(value))) return '확인 불가';
    return `₩${window.WealthFormat.roundGroupedKoKr(Number(value))}`;
  }

  function percent(value) {
    if (value === null || value === undefined || Number.isNaN(Number(value))) return '확인 불가';
    return `${Number(value).toLocaleString('ko-KR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;
  }

  function currentOwnerValue() {
    try {
      if (typeof currentOwner === 'string' && currentOwner.trim()) return currentOwner;
    } catch (_) {
      // Fall through to the active family tab when the legacy global is unavailable.
    }
    const active = document.querySelector('#dividendFamilyTabs .family-tab.active');
    return active?.dataset?.owner || '모두';
  }

  function estimatedModeActive() {
    try {
      if (typeof currentDividendMode === 'string') return currentDividendMode === 'estimated';
    } catch (_) { /* Core initialization has not completed yet. */ }
    const active = document.querySelector('#dividendModeTabs .heatmap-tab.active');
    return active?.dataset?.divMode === 'estimated';
  }



  function escapeHtml(value) {
    // Preserve the legacy apostrophe entity in generated HTML.
    return window.WealthFormat.escapeHtmlWithPaddedApostrophe(String(value));
  }

  function mountPanel() {
    if (document.getElementById('financialIncomeWhatIfPanel')) return;
    const summary = document.querySelector('#dividendPanel .dividend-summary-cards');
    if (!summary) return;
    summary.insertAdjacentHTML('afterend', window.WealthFinancialIncomeWhatIfFormView.panelMarkup());

    document.getElementById('fiWhatIfHighDividendEnabled')?.addEventListener('change', syncHighDividendFields);
    document.getElementById('fiWhatIfInvestmentEnabled')?.addEventListener('change', syncInvestmentFields);
    document.getElementById('fiWhatIfAssetType')?.addEventListener('change', syncInvestmentFields);
    document.getElementById('fiWhatIfAfterTaxAssetType')?.addEventListener('change', () => {
      runSimulation();
    });
    document.getElementById('financialIncomeWhatIfForm')?.addEventListener('submit', event => {
      event.preventDefault();
      runSimulation();
    });
    document.querySelectorAll('[data-dividend-preset]').forEach(button => {
      button.addEventListener('click', () => {
        const input = document.getElementById('fiWhatIfExtraDividend');
        if (!input) return;
        input.value = button.dataset.dividendPreset || '0';
        runSimulation();
      });
    });

    syncHighDividendFields();
    syncInvestmentFields();
    syncVisibility();
    if (estimatedModeActive()) window.setTimeout(() => runSimulation(), 0);
  }

  function syncHighDividendFields() {
    const enabled = boolValue('fiWhatIfHighDividendEnabled');
    const fields = document.getElementById('fiWhatIfHighDividendFields');
    if (fields) fields.hidden = !enabled;
  }

  function syncInvestmentFields() {
    const enabled = boolValue('fiWhatIfInvestmentEnabled');
    const fields = document.getElementById('fiWhatIfInvestmentFields');
    if (fields) fields.hidden = !enabled;
    const etfWrap = document.getElementById('fiWhatIfEtfTaxGainWrap');
    const assetType = document.getElementById('fiWhatIfAssetType')?.value;
    if (etfWrap) etfWrap.hidden = assetType !== 'kr_listed_us_etf';
  }

  function syncVisibility() {
    const panel = document.getElementById('financialIncomeWhatIfPanel');
    if (!panel) return;
    const taxBody = document.getElementById('taxWorkspaceBody');
    const accounts = document.getElementById('accountsPanel');
    const taxActive = Boolean(taxBody && accounts?.getClientRects().length &&
      window.WealthTaxWorkspace?.isActive?.());
    const summary = document.querySelector('#dividendPanel .dividend-summary-cards');
    if (taxActive && panel.parentElement !== taxBody) taxBody.appendChild(panel);
    else if (!taxActive && summary && panel.parentElement !== summary.parentElement) {
      summary.insertAdjacentElement('afterend', panel);
    }
    const context = taxActive ? 'tax' : (estimatedModeActive() ? 'estimated' : 'actual');
    const owner = currentOwnerValue();
    if (context !== visibilityContext || owner !== visibilityOwner) {
      visibilityContext = context;
      visibilityOwner = owner;
      simulationRevision++;
      const button = document.getElementById('fiWhatIfRun');
      const status = document.getElementById('fiWhatIfStatus');
      if (button) button.disabled = false;
      if (status) { status.textContent = ''; status.className = 'fi-what-if-status'; }
    }
    const visible = context !== 'actual';
    panel.hidden = !visible;
    panel.style.display = visible ? 'block' : 'none';
  }

  const { buildPayload, validatePayload } = window.WealthFinancialIncomeWhatIfModel.create({ currentOwnerValue });
  const { renderResult, registeredThresholdHtml, renderBenefits } = window.WealthFinancialIncomeWhatIfResultView.create({
    money, percent, escapeHtml,
  });
  const { receiveBenefits } = window.WealthFinancialIncomeWhatIfBenefits.create({ renderBenefits });

  async function runSimulation() {
    const status = document.getElementById('fiWhatIfStatus');
    const button = document.getElementById('fiWhatIfRun');
    const result = document.getElementById('financialIncomeWhatIfResult');
    syncVisibility();
    if (!status || !button || !result || visibilityContext === 'actual'
        || globalThis.WealthStartup?.visible('financialIncomeWhatIfPanel') === false) return;
    const revision = ++simulationRevision;
    const owner = currentOwnerValue();

    const payload = buildPayload();
    if (!validatePayload(payload)) {
      button.disabled = false;
      status.textContent = '0 이상의 숫자만 입력하세요.';
      status.className = 'fi-what-if-status error';
      return;
    }

    button.disabled = true;
    status.textContent = '계산 중…';
    status.className = 'fi-what-if-status';
    try {
      const data = await window.WealthFinancialIncomeWhatIfRequest.request(payload);
      syncVisibility();
      if (revision !== simulationRevision || owner !== currentOwnerValue() || globalThis.WealthStartup?.visible('financialIncomeWhatIfPanel') === false) return;
      renderResult(data);
      status.textContent = '계산 완료';
      status.className = 'fi-what-if-status success';
    } catch (error) {
      syncVisibility();
      if (revision !== simulationRevision || owner !== currentOwnerValue() || globalThis.WealthStartup?.visible('financialIncomeWhatIfPanel') === false) return;
      result.innerHTML = `<div class="fi-what-if-error">계산하지 못했습니다. <code>${escapeHtml(error?.message || 'UNKNOWN')}</code></div>`;
      status.textContent = '계산 실패';
      status.className = 'fi-what-if-status error';
    } finally {
      syncVisibility();
      if (revision === simulationRevision && owner === currentOwnerValue()) button.disabled = false;
    }
  }

  document.addEventListener('change', event => {if (event.target.id === 'fiBenefitYear') runSimulation();});
  window.addEventListener('wealth:dividend-benefits', event => receiveBenefits(event.detail));

  function attachGlobalListeners() {
    document.addEventListener('click', event => {
      const modeTab = event.target.closest?.('#dividendModeTabs .heatmap-tab');
      if (modeTab) {
        syncVisibility();
        window.setTimeout(() => {
          syncVisibility();
          if (estimatedModeActive()) runSimulation();
        }, 0);
        return;
      }
      const ownerTab = event.target.closest?.('.family-tabs .family-tab');
      if (ownerTab) {
        syncVisibility();
        if (estimatedModeActive()) window.setTimeout(() => runSimulation(), 0);
      }
    });
  }

  function init() {
    mountPanel();
    attachGlobalListeners();
    receiveBenefits(window.WealthDividendBenefitData || null);
    // Observe only mode/category selection, never panel moves or result markup.
    const observer = new MutationObserver(syncVisibility);
    const modeTabs = document.getElementById('dividendModeTabs');
    const categoryTabs = document.querySelector('.account-cat-tab')?.parentElement;
    for (const tabs of [modeTabs, categoryTabs]) {
      if (tabs) observer.observe(tabs, {subtree: true, attributes: true, attributeFilter: ['class']});
    }
    window.addEventListener('wealth:view', syncVisibility);
    const loadEstimated = () => { syncVisibility(); if (visibilityContext === 'estimated') void runSimulation(); };
    window.addEventListener('wealth:assets-ready', loadEstimated);
    window.addEventListener('wealth:view', loadEstimated);
  }

  window.WealthFinancialIncomeWhatIf = { syncVisibility, runSimulation, registeredThresholdHtml };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
