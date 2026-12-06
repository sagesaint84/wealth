(() => {
  'use strict';

  function create({ byId, api, busy, toast, setError, safeMessage, session, setStatus, reloadSettings, reloadNotificationHistory, testNotificationChannel, bindSecretClear, parseOptionalId, getSystemSnapshot }) {
    let clearBotToken = false;
    let clearWebhookSecret = false;
    let notificationsSnapshot = null;
    let webhookSnapshot = null;

    function render(data) {
      const telegram = data.telegram;
      notificationsSnapshot = telegram;
      byId('settingsTelegramEnabled').checked = telegram.enabled === true;
      byId('settingsChatId').value = telegram.chat_id ?? '';
      byId('settingsAllowedUserId').value = telegram.allowed_user_id ?? '';
      byId('settingsAllowedChatId').value = telegram.allowed_chat_id ?? '';
      setStatus('settingsBotStatus', telegram.bot_token_configured, telegram.bot_token_source);
      setStatus('settingsWebhookStatus', telegram.webhook_secret_configured, telegram.webhook_secret_source);
      byId('settingsClearBot').hidden = telegram.bot_token_source !== 'stored';
      byId('settingsClearWebhook').hidden = telegram.webhook_secret_source !== 'stored';
      byId('settingsClearBot').disabled = false;
      byId('settingsClearWebhook').disabled = false;
      byId('settingsClearBot').textContent = '저장된 값 삭제';
      byId('settingsClearWebhook').textContent = '저장된 값 삭제';
      byId('settingsBotToken').value = '';
      byId('settingsWebhookSecret').value = '';
      clearBotToken = false;
      clearWebhookSecret = false;
      updateManagementButtons();
    }

    function updateManagementButtons() {
      const telegram = notificationsSnapshot || {};
      const system = getSystemSnapshot() || {};
      const owner = system.telegram_webhook_owner === system.current_username;
      byId('settingsSendTest').disabled = !(telegram.enabled && telegram.bot_token_configured && telegram.chat_id !== null);
      byId('settingsCheckTelegram').disabled = !(telegram.enabled && telegram.bot_token_configured);
      byId('settingsConnectWebhook').disabled = !(system.can_manage && owner && system.public_base_url && telegram.enabled && telegram.bot_token_configured && telegram.webhook_secret_configured && telegram.allowed_user_id !== null && telegram.allowed_chat_id !== null);
      byId('settingsDisconnectWebhook').disabled = !(system.can_manage && owner && webhookSnapshot?.configured);
    }

    async function checkTelegramStatus() {
      const owner = session.capture();
      if (!session.isCurrent(owner)) return;
      const button = byId('settingsCheckTelegram');
      setError('settingsTelegramError');
      try {
        busy(button, true);
        const result = await api('/api/settings/telegram/status');
        if (!session.isCurrent(owner)) return;
        webhookSnapshot = result.webhook;
        byId('settingsBotApiStatus').textContent = result.bot.username ? `@${result.bot.username} · Bot API 응답 정상` : 'Bot API 응답 정상';
        const webhook = result.webhook;
        byId('settingsWebhookApiStatus').textContent = !webhook.configured
          ? '연결되지 않음'
          : (webhook.matches_expected ? 'Wealth URL에 연결됨' : '다른 URL에 연결됨');
        byId('settingsWebhookDetails').hidden = false;
        byId('settingsWebhookUrl').textContent = webhook.actual_url || '없음';
        byId('settingsPendingUpdates').textContent = String(webhook.pending_update_count);
        byId('settingsWebhookLastError').textContent = webhook.last_error_message || '없음';
        updateManagementButtons();
      } catch (error) {
        if (!session.isCurrent(owner)) return;
        webhookSnapshot = null;
        byId('settingsBotApiStatus').textContent = 'Bot API 확인 실패';
        byId('settingsWebhookApiStatus').textContent = '확인 실패';
        const message = safeMessage(error, 'Telegram 상태를 확인하지 못했습니다.');
        setError('settingsTelegramError', message);
        toast(message, true);
        updateManagementButtons();
      } finally {
        if (session.isCurrent(owner)) busy(button, false);
      }
    }

    async function runManagementOperation(buttonId, url, loadingMessage, successMessage, refreshHistory = false) {
      const owner = session.capture();
      if (!session.isCurrent(owner)) return;
      const button = byId(buttonId);
      setError('settingsTelegramError');
      try {
        button.dataset.label ??= button.textContent;
        button.disabled = true;
        button.textContent = loadingMessage;
        await api(url, {method: 'POST'});
        if (!session.isCurrent(owner)) return;
        toast(successMessage);
        await checkTelegramStatus();
      } catch (error) {
        if (!session.isCurrent(owner)) return;
        const message = safeMessage(error, 'Telegram 작업을 완료하지 못했습니다.');
        setError('settingsTelegramError', message);
        toast(message, true);
      } finally {
        if (session.isCurrent(owner)) {
          button.textContent = button.dataset.label;
          updateManagementButtons();
          if (refreshHistory) await reloadNotificationHistory().catch(() => {});
        }
      }
    }

    async function saveTelegram() {
      const owner = session.capture();
      if (!session.isCurrent(owner)) return;
      const button = byId('settingsSaveTelegram');
      setError('settingsTelegramError');
      let nonSecretSaved = false;
      try {
        const telegram = {
          enabled: byId('settingsTelegramEnabled').checked,
          chat_id: parseOptionalId(byId('settingsChatId').value, 'Chat ID'),
          allowed_user_id: parseOptionalId(byId('settingsAllowedUserId').value, 'Allowed User ID'),
          allowed_chat_id: parseOptionalId(byId('settingsAllowedChatId').value, 'Allowed Chat ID'),
        };
        busy(button, true);
        await api('/api/settings/notifications', {method: 'PATCH', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({telegram})});
        if (!session.isCurrent(owner)) return;
        nonSecretSaved = true;
        const botToken = byId('settingsBotToken').value;
        const webhookSecret = byId('settingsWebhookSecret').value;
        const secretPatch = {};
        if (botToken) secretPatch.bot_token = botToken;
        if (webhookSecret) secretPatch.webhook_secret = webhookSecret;
        if (clearBotToken) secretPatch.clear_bot_token = true;
        if (clearWebhookSecret) secretPatch.clear_webhook_secret = true;
        if (Object.keys(secretPatch).length) {
          await api('/api/settings/telegram/secrets', {method: 'PATCH', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(secretPatch)});
          if (!session.isCurrent(owner)) return;
        }
        byId('settingsBotToken').value = '';
        byId('settingsWebhookSecret').value = '';
        await reloadSettings();
        if (!session.isCurrent(owner)) return;
        toast('Telegram 설정을 저장했습니다.');
      } catch (error) {
        if (!session.isCurrent(owner)) return;
        byId('settingsBotToken').value = '';
        byId('settingsWebhookSecret').value = '';
        const message = nonSecretSaved ? '일부 설정은 저장되었지만 비밀정보 저장에 실패했습니다. 현재 상태를 다시 불러옵니다.' : safeMessage(error, '설정을 저장하지 못했습니다. 잠시 후 다시 시도해주세요.');
        setError('settingsTelegramError', message);
        toast(message, true);
        if (nonSecretSaved) await reloadSettings().catch(() => {});
      } finally {
        if (session.isCurrent(owner)) {
          busy(button, false);
        }
      }
    }

    function reset() {
      notificationsSnapshot = webhookSnapshot = null;
      clearBotToken = clearWebhookSecret = false;
    }

    function testTelegram() {
      return testNotificationChannel({
        buttonId: 'settingsSendTest',
        errorId: 'settingsTelegramError',
        endpoint: '/api/settings/telegram/test',
        loadingLabel: '전송 중…',
        successMessage: 'Telegram 테스트 메시지를 전송했습니다.',
        errorFallback: 'Telegram 작업을 완료하지 못했습니다.',
        afterSuccess: checkTelegramStatus,
        restore: updateManagementButtons,
      });
    }

    function bindEvents() {
      byId('settingsSaveTelegram')?.addEventListener('click', saveTelegram);
      byId('settingsCheckTelegram')?.addEventListener('click', checkTelegramStatus);
      byId('settingsSendTest')?.addEventListener('click', testTelegram);
      byId('settingsConnectWebhook')?.addEventListener('click', () => {
        if (webhookSnapshot?.configured && !webhookSnapshot.matches_expected && !window.confirm('현재 Telegram webhook이 다른 URL을 사용 중입니다. Wealth URL로 변경하시겠습니까?')) return;
        runManagementOperation('settingsConnectWebhook','/api/settings/telegram/webhook/connect','연결 중…','Telegram webhook을 연결했습니다.');
      });
      byId('settingsDisconnectWebhook')?.addEventListener('click', () => {
        if (!window.confirm('Webhook 연결을 해제하시겠습니까?\nTelegram에서 Wealth로 들어오는 청약 완료 응답이 중단됩니다.')) return;
        runManagementOperation('settingsDisconnectWebhook','/api/settings/telegram/webhook/disconnect','해제 중…','Telegram webhook 연결을 해제했습니다.');
      });
      bindSecretClear('settingsBotToken', 'settingsClearBot',
        '저장된 Bot Token을 삭제하시겠습니까?\n환경변수 fallback이 있으면 해당 값이 다시 사용될 수 있습니다.',
        pending => { clearBotToken = pending; });
      bindSecretClear('settingsWebhookSecret', 'settingsClearWebhook',
        '저장된 Webhook Secret을 삭제하시겠습니까?\n환경변수 fallback이 있으면 해당 값이 다시 사용될 수 있습니다.',
        pending => { clearWebhookSecret = pending; });
    }

    return Object.freeze({ render, updateManagementButtons, reset, bindEvents });
  }

  window.WealthSettingsTelegram = Object.freeze({ create });
})();
