(() => {
  'use strict';

  function create({ byId, api, busy, toast, setError, safeMessage, session, setStatus, reloadSettings, reloadNotificationHistory, bindSecretClear }) {
    let discordSnapshot = null;
    let clearDiscordWebhook = false;

    function renderEnabled(data) {
      byId('settingsDiscordEnabled').checked = data.discord?.enabled === true;
    }

    function render(data) {
      discordSnapshot = data || {};
      setStatus('settingsDiscordWebhookStatus', data?.webhook_url_configured, data?.webhook_url_source);
      byId('settingsDiscordWebhookUrl').value = '';
      byId('settingsClearDiscordWebhook').hidden = data?.webhook_url_source !== 'stored';
      byId('settingsClearDiscordWebhook').disabled = false;
      byId('settingsClearDiscordWebhook').textContent = '저장된 값 삭제';
      byId('settingsDiscordTest').disabled = !data?.webhook_url_configured;
      clearDiscordWebhook = false;
    }

    async function saveDiscord() {
      const owner = session.capture();
      if (!session.isCurrent(owner)) return;
      const button = byId('settingsSaveDiscord');
      setError('settingsDiscordError');
      let nonSecretSaved = false;
      try {
        busy(button, true);
        await api('/api/settings/notifications', {
          method: 'PATCH',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({discord: {enabled: byId('settingsDiscordEnabled').checked}}),
        });
        if (!session.isCurrent(owner)) return;
        nonSecretSaved = true;
        const patch = {};
        const webhook = byId('settingsDiscordWebhookUrl').value.trim();
        if (webhook) patch.webhook_url = webhook;
        if (clearDiscordWebhook) patch.clear_webhook_url = true;
        if (Object.keys(patch).length) {
          await api('/api/settings/discord/secrets', {
            method: 'PATCH',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify(patch),
          });
          if (!session.isCurrent(owner)) return;
        }
        await reloadSettings();
        if (!session.isCurrent(owner)) return;
        toast('Discord 설정을 저장했습니다.');
      } catch (error) {
        if (!session.isCurrent(owner)) return;
        byId('settingsDiscordWebhookUrl').value = '';
        const message = nonSecretSaved ? '사용 여부는 저장되었지만 Discord 비밀정보 저장에 실패했습니다. 현재 상태를 다시 불러옵니다.' : safeMessage(error, 'Discord 설정을 저장하지 못했습니다.');
        setError('settingsDiscordError', message);
        toast(message, true);
        await reloadSettings().catch(() => {});
        if (!session.isCurrent(owner)) return;
      } finally {
        if (session.isCurrent(owner)) {
          busy(button, false);
        }
      }
    }

    async function testDiscord() {
      const owner = session.capture();
      if (!session.isCurrent(owner)) return;
      const button = byId('settingsDiscordTest');
      setError('settingsDiscordError');
      try {
        busy(button, true);
        await api('/api/settings/discord/test', {method: 'POST'});
        if (!session.isCurrent(owner)) return;
        toast('Discord 테스트 메시지를 전송했습니다.');
      } catch (error) {
        if (!session.isCurrent(owner)) return;
        const message = safeMessage(error, 'Discord 테스트 메시지를 보내지 못했습니다.');
        setError('settingsDiscordError', message);
        toast(message, true);
      } finally {
        if (session.isCurrent(owner)) {
          busy(button, false);
          render(discordSnapshot || {});
          await reloadNotificationHistory().catch(() => {});
        }
      }
    }

    function reset() {
      discordSnapshot = null;
      clearDiscordWebhook = false;
    }

    function bindEvents() {
      byId('settingsSaveDiscord')?.addEventListener('click', saveDiscord);
      byId('settingsDiscordTest')?.addEventListener('click', testDiscord);
      bindSecretClear('settingsDiscordWebhookUrl', 'settingsClearDiscordWebhook',
        '저장된 Discord Webhook URL을 삭제하시겠습니까?', pending => { clearDiscordWebhook = pending; });
    }

    return Object.freeze({ renderEnabled, render, reset, bindEvents });
  }

  window.WealthSettingsDiscord = Object.freeze({ create });
})();
