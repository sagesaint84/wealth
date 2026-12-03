(() => {
  'use strict';

  function create({ byId, api, busy, toast, setError, safeMessage, sourceLabel, session, onRender }) {
    let snapshot = null;

    function getSnapshot() {
      return snapshot && session.isCurrent(snapshot.owner) ? snapshot.data : null;
    }

    function render(data) {
      const owner = session.capture();
      if (!session.isCurrent(owner)) return;
      snapshot = { owner, data };
      byId('settingsPublicBaseUrl').value = data.public_base_url ?? '';
      byId('settingsPublicUrlSource').textContent = sourceLabel(Boolean(data.public_base_url), data.public_base_url_source);
      byId('settingsSaveSystem').hidden = !data.can_manage;
      byId('settingsPublicBaseUrl').disabled = !data.can_manage;
      onRender(data);
    }

    async function saveSystemSettings() {
      const owner = session.capture();
      if (!session.isCurrent(owner)) return;
      const button = byId('settingsSaveSystem');
      setError('settingsTelegramError');
      try {
        busy(button, true);
        const result = await api('/api/settings/system', {
          method: 'PATCH',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({
            public_base_url: byId('settingsPublicBaseUrl').value.trim() || null,
            telegram_webhook_owner: getSnapshot().current_username,
          }),
        });
        if (!session.isCurrent(owner)) return;
        render(result);
        toast('Public URL과 webhook 사용자를 저장했습니다.');
      } catch (error) {
        if (!session.isCurrent(owner)) return;
        const message = safeMessage(error, 'Public URL을 저장하지 못했습니다.');
        setError('settingsTelegramError', message);
        toast(message, true);
      } finally {
        if (session.isCurrent(owner)) busy(button, false);
      }
    }

    function reset() {
      snapshot = null;
    }

    function bindEvents() {
      byId('settingsSaveSystem')?.addEventListener('click', saveSystemSettings);
    }

    return Object.freeze({ getSnapshot, render, reset, bindEvents });
  }

  window.WealthSettingsSystem = Object.freeze({ create });
})();
