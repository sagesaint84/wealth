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

  function clearPending(document, tabs) {
    // Restore the original nodes, including their listeners and input state.
    const controls = document.getElementById('dividendPendingControls');
    const panel = document.getElementById('dividendPanel');
    const head = controls?.querySelector('.dividend-head');
    if (head && panel) panel.prepend(head);
    controls?.remove();
    tabs?.removeAttribute?.('aria-busy');
    document.getElementById('incomeChartStatus')?.remove();
  }

  function showPendingStatus(document, tabs) {
    tabs?.setAttribute?.('aria-busy', 'true');
    if (tabs?.insertAdjacentElement) {
      const status = document.createElement('p');
      status.id = 'incomeChartStatus'; status.className = 'muted'; status.setAttribute('role','status');
      status.textContent = '배당 차트를 준비 중입니다…'; tabs.insertAdjacentElement('afterend', status);
    }
    // Only the data panel waits for the first unified frame. Keep the existing
    // controls usable in the same workspace while that panel is being prepared.
  }

  function showPendingControls(document) {
    const panel = document.getElementById('dividendPanel');
    const head = panel?.querySelector('.dividend-head');
    if (head) {
      const controls = document.createElement('section');
      controls.id = 'dividendPendingControls';
      controls.className = 'panel dividend-panel';
      controls.setAttribute('aria-label', '배당금 입력 및 조회');
      panel.before(controls);
      controls.append(head);
    }
    panel?.classList.add('wealth-income-hidden');
    ['calendarPanel','realizedPnlPanel','ledgerSectionPanel','ipoPanel','tradeJournalPanel'].forEach(id =>
      document.getElementById(id)?.classList.add('wealth-income-hidden'));
  }

  window.WealthIncomeTabsController = Object.freeze({ bindViewTabs, applyTabSelection, pressedFilterAttributes, bindFilterButtons, applySelection, clearPending, showPendingStatus, showPendingControls });
})();
