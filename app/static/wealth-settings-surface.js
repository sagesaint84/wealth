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

})();
