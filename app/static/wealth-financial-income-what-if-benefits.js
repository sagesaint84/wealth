(() => {
  'use strict';
  function create({ renderBenefits }) {
  // Session-memory only. The server supplies an authenticated-user/owner/year
  // context key; official status is never read from the selection map.
  const benefitChoices = new Map();
  let benefitModel = null;
  let benefitRevision = 0;

  async function requestBenefits(owner, year, choices = null) {
    const revision = ++benefitRevision;
    const root = document.getElementById('dividendBenefitPreview');
    if (!root || globalThis.WealthStartup?.visible('dividendBenefitPreview') === false) return;
    // Remove the old owner's figures while a different scope is loading.
    root.setAttribute('aria-busy', 'true');
    const differentScope = owner !== benefitModel?.owner || year !== benefitModel?.tax_year;
    if (differentScope) root.replaceChildren(Object.assign(document.createElement('p'), { textContent: '예상 혜택 계산 중…' }));
    try {
      const response = await fetch('/api/dividends/tax-benefit-preview', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin',
        body: JSON.stringify({ owner, tax_year: year, selections: choices || {},
          ...(choices ? { context_key: benefitModel?.context_key } : {}) }),
      });
      if (!response.ok) throw new Error('계산 요청을 확인할 수 없습니다. 다시 선택해 주세요.');
      const result = await response.json();
      if (revision !== benefitRevision) return;
      benefitModel = result;
      if (choices === null && benefitChoices.has(result.context_key)) {
        const scoped = currentBenefitChoices(result);
        if (scoped) return requestBenefits(owner, year, scoped);
      }
      renderBenefits(result);
    } catch (error) {
      if (revision !== benefitRevision) return;
      if (differentScope) {
        benefitModel = { ...benefitModel, owner, tax_year: year, events: [], requires_owner: owner === '모두' };
        renderBenefits(benefitModel);
      }
      const status = document.getElementById('fiBenefitStatus');
      if (status) status.textContent = '계산 실패: 선택 초안은 유지했습니다. 다시 선택하거나 자동으로 복원해 주세요.';
    } finally {
      if (revision === benefitRevision) root.removeAttribute('aria-busy');
    }
  }

  function currentBenefitChoices(model) {
    const keys = new Set((model.events || []).map(event => event.key));
    const scoped = Object.fromEntries(Object.entries(benefitChoices.get(model.context_key) || {})
      .filter(([key]) => keys.has(key)));
    benefitChoices.set(model.context_key, scoped);
    return Object.keys(scoped).length ? scoped : null;
  }

  function receiveBenefits(model) {
    ++benefitRevision;
    benefitModel = model;
    renderBenefits(model);
    if (model && benefitChoices.has(model.context_key)) {
      const scoped = currentBenefitChoices(model);
      if (scoped) requestBenefits(model.owner, model.tax_year, scoped);
    }
  }

  document.addEventListener('change', event => {
    if (event.target.id === 'fiBenefitOwner' || event.target.id === 'fiBenefitYear') {
      const owner = document.getElementById('fiBenefitOwner')?.value || '모두';
      const year = Number(document.getElementById('fiBenefitYear')?.value || 2026);
      requestBenefits(owner, year);
      return;
    }
    const target = event.target.closest?.('[data-benefit-index], [data-benefit-amount]');
    if (!target || !benefitModel) return;
    const index = Number(target.dataset.benefitIndex ?? target.dataset.benefitAmount);
    const eventModel = benefitModel.events[index];
    if (!eventModel) return;
    const kind = target.dataset.benefitKind;
    const choices = structuredClone(benefitChoices.get(benefitModel.context_key) || {});
    const choice = (choices[eventModel.key] ||= {});
    choice[kind] = target.dataset.benefitAmount !== undefined
      ? { mode: 'MANUAL_ON', ...(target.value === '' ? {} : { amount_krw: Number(target.value) }) }
      : { mode: target.checked ? 'MANUAL_ON' : 'MANUAL_OFF' };
    benefitChoices.set(benefitModel.context_key, choices);
    requestBenefits(benefitModel.owner, benefitModel.tax_year, choices);
  });
  document.addEventListener('click', event => {
    const target = event.target.closest?.('[data-benefit-auto]');
    if (!target || !benefitModel) return;
    const row = benefitModel.events[Number(target.dataset.benefitAuto)];
    const choices = structuredClone(benefitChoices.get(benefitModel.context_key) || {});
    (choices[row.key] ||= {})[target.dataset.benefitKind] = { mode: 'AUTO' };
    benefitChoices.set(benefitModel.context_key, choices);
    requestBenefits(benefitModel.owner, benefitModel.tax_year, choices);
  });
    return { receiveBenefits };
  }
  window.WealthFinancialIncomeWhatIfBenefits = Object.freeze({ create });
})();
