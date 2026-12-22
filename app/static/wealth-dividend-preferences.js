(() => {
  'use strict';

  const DIVIDEND_MONTHLY_GOAL_KEY = 'wealth_dividend_monthly_goal_krw_v1';

  function monthlyGoalStorageKey(data) {
    const owner = String(data?.dividend_intelligence?.owner || '모두').trim() || '모두';
    return `${DIVIDEND_MONTHLY_GOAL_KEY}:${owner}`;
  }

  function readMonthlyGoal(data) {
    try {
      const value = Number(localStorage.getItem(monthlyGoalStorageKey(data)) || 0);
      return Number.isFinite(value) && value > 0 ? Math.round(value) : 0;
    } catch (_) {
      return 0;
    }
  }

  function saveMonthlyGoal(data, value) {
    try {
      const parsed = Number(value);
      const key = monthlyGoalStorageKey(data);
      if (Number.isFinite(parsed) && parsed > 0) localStorage.setItem(key, String(Math.round(parsed)));
      else localStorage.removeItem(key);
    } catch (_) {
      // localStorage may be unavailable in hardened browser contexts.
    }
  }

  async function loadAlertSetting(panel) {
    const checkbox = panel.querySelector('#dividendIntelligenceAlertsEnabled');
    const statusNode = panel.querySelector('#dividendIntelligenceAlertStatus');
    if (!checkbox || !statusNode || checkbox.dataset.loaded === '1') return;
    checkbox.dataset.loaded = '1';
    try {
      const response = await fetch('/api/settings/automation', { credentials: 'same-origin' });
      if (!response.ok) throw new Error('settings fetch failed');
      const payload = await response.json();
      checkbox.checked = payload?.automation?.dividend_intelligence_alerts?.enabled === true;
      statusNode.textContent = checkbox.checked ? '켜짐 · 새 이벤트만 알림' : '꺼짐 · 기본값';
    } catch (_) {
      checkbox.disabled = true;
      statusNode.textContent = '설정 확인 불가';
      return;
    }

    checkbox.addEventListener('change', async () => {
      const next = checkbox.checked;
      checkbox.disabled = true;
      statusNode.textContent = '저장 중…';
      try {
        const response = await fetch('/api/settings/automation', {
          method: 'PATCH',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ automation: { dividend_intelligence_alerts: { enabled: next } } }),
        });
        if (!response.ok) throw new Error('settings update failed');
        const payload = await response.json();
        checkbox.checked = payload?.automation?.dividend_intelligence_alerts?.enabled === true;
        statusNode.textContent = checkbox.checked ? '켜짐 · 새 이벤트만 알림' : '꺼짐 · 기본값';
      } catch (_) {
        checkbox.checked = !next;
        statusNode.textContent = '저장 실패';
      } finally {
        checkbox.disabled = false;
      }
    });
  }

  function bindCashflowGoal(panel, data, renderAfterTaxPanel) {
    const input = panel.querySelector('#dividendMonthlyNetGoal');
    if (!input || input.dataset.bound === '1') return;
    input.dataset.bound = '1';
    input.addEventListener('input', () => saveMonthlyGoal(data, input.value));
    input.addEventListener('change', () => renderAfterTaxPanel(data));
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') input.blur();
    });
  }

  window.WealthDividendPreferences = Object.freeze({ readMonthlyGoal, saveMonthlyGoal, loadAlertSetting, bindCashflowGoal });
})();
