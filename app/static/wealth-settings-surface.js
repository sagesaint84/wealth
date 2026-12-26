/* Settings markup only. Layout creates it directly in its final page; no dialog or reparenting. */
(() => {
  'use strict';
  // Static display configuration. Credentials are populated by the existing controller.
  window.WealthSettingsSurfaceMarkup = () => `<div id="settingsSurface" class="settings-surface">
  <div id="settingsTabs" class="wealth-section-tabs settings-tabs" role="tablist" aria-label="설정 분류">
    <button id="settingsApiTab" type="button" role="tab" aria-selected="true" aria-controls="settingsApiPanel" data-settings-tab="api" tabindex="0">API 연결</button>
    <button id="settingsNotificationsTab" type="button" role="tab" aria-selected="false" aria-controls="settingsNotificationsPanel" data-settings-tab="notifications" tabindex="-1">알림 · 자동화</button>
    <button id="settingsSystemTab" type="button" role="tab" aria-selected="false" aria-controls="settingsSystemPanel" data-settings-tab="system" tabindex="-1" hidden>시스템 업데이트</button>
  </div>
${window.WealthSettingsPanels.api()}
${window.WealthSettingsPanels.notifications()}
${window.WealthSettingsPanels.system()}
</div>`;
  const byId = id => document.getElementById(id);
  const notificationHistoryPreferenceKey = 'wealth.notificationHistory.expanded';
  let notificationHistoryExpanded = false;

  function applyNotificationHistoryVisibility() {
    const button = byId('settingsNotificationHistoryToggle');
    const list = byId('settingsNotificationHistoryList');
    if (button) {
      button.setAttribute('aria-expanded', String(notificationHistoryExpanded));
      button.textContent = notificationHistoryExpanded ? '접기' : '펼치기';
    }
    if (list) list.hidden = !notificationHistoryExpanded;
  }

  function initializeNotificationHistoryVisibility() {
    try {
      notificationHistoryExpanded = localStorage.getItem(notificationHistoryPreferenceKey) === 'true';
    } catch (_) { /* Restricted storage retains the collapsed default. */ }
    applyNotificationHistoryVisibility();
    byId('settingsNotificationHistoryToggle')?.addEventListener('click', () => {
      notificationHistoryExpanded = !notificationHistoryExpanded;
      try {
        localStorage.setItem(notificationHistoryPreferenceKey, String(notificationHistoryExpanded));
      } catch (_) { /* The toggle still works for this page when storage is unavailable. */ }
      applyNotificationHistoryVisibility();
    });
  }
  document.addEventListener('DOMContentLoaded', initializeNotificationHistoryVisibility);
})();
