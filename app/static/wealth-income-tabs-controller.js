(() => {
  'use strict';

  function applyTabSelection(tabs, key, selected, updateAria = true) {
    tabs.forEach(button => {
      const value = typeof key === 'function' ? key(button) : button.dataset[key];
      const active = value === selected;
      button.classList.toggle('active', active);
      if (updateAria && button.getAttribute('aria-selected') !== String(active)) {
        button.setAttribute('aria-selected', String(active));
      }
    });
  }

  // The base class is static markup supplied by the caller.
  function pressedFilterAttributes(baseClass, pressed, { activeClass = true } = {}) {
    return `class="${baseClass}${activeClass && pressed ? ' active' : ''}" aria-pressed="${Boolean(pressed)}"`;
  }

  function bindFilterButtons(root, selector, { key, onSelect, focusTarget }) {
    root.querySelectorAll(selector).forEach(button => {
      button.addEventListener('click', () => {
        const value = button.dataset[key];
        onSelect(value);
        focusTarget(value)?.focus();
      });
    });
  }

  function bindViewTabs(root, {selector = '.heatmap-tab', key, onSelect, updateAria = false}) {
    if (!root) return;
    root.addEventListener('click', event => {
      const tab = event.target.closest(selector);
      if (!tab || !root.contains(tab) || tab.disabled) return;
      const value = tab.dataset[key];
      if (value == null) return;
      applyTabSelection(root.querySelectorAll(selector), key, value, updateAria);
      onSelect(value);
    });
  }

  function applySelection(document, currentIncomeTab, showPanels) {
    const workspace = document.querySelector?.('.wealth-workspace');
    if (workspace && workspace.dataset.incomeTab !== currentIncomeTab) {
      workspace.dataset.incomeTab = currentIncomeTab;
    }
    if (showPanels) {
      document.getElementById('calendarPanel')?.classList.toggle('wealth-income-hidden', currentIncomeTab !== 'calendar');
      document.getElementById('realizedPnlPanel')?.classList.toggle('wealth-income-hidden', currentIncomeTab !== 'pnl');
      document.getElementById('dividendPanel')?.classList.toggle('wealth-income-hidden', currentIncomeTab !== 'dividend');
      document.getElementById('ledgerSectionPanel')?.classList.toggle('wealth-income-hidden', currentIncomeTab !== 'ledger');
      document.getElementById('ipoPanel')?.classList.toggle('wealth-income-hidden', currentIncomeTab !== 'ipo');
      document.getElementById('tradeJournalPanel')?.classList.toggle('wealth-income-hidden', currentIncomeTab !== 'trades');
    }
    applyTabSelection(document.querySelectorAll('#incomeTabs .income-tab'), 'income', currentIncomeTab);
  }

  window.WealthIncomeTabsController = Object.freeze({ bindViewTabs, applyTabSelection, pressedFilterAttributes, bindFilterButtons, applySelection });
})();
