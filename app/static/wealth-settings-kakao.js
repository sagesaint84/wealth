(() => {
  'use strict';

  function create({ byId, api, busy, toast, setError, safeMessage, session, setStatus, reloadSettings, reloadNotificationHistory, bindSecretClear }) {
    let kakaoSnapshot = null;
    let clearKakaoRestApiKey = false;
    let clearKakaoClientSecret = false;
    let kakaoPopupSession = null;
    let kakaoPopup = null;

    function renderEnabled(data) {
      byId('settingsKakaoEnabled').checked = data.kakao?.enabled === true;
    }

    function render(data) {
      kakaoSnapshot = data || {};
      setStatus('settingsKakaoRestApiKeyStatus', data?.rest_api_key_configured, data?.rest_api_key_source);
      setStatus('settingsKakaoClientSecretStatus', data?.client_secret_configured, data?.client_secret_source);
      byId('settingsKakaoRestApiKey').value = '';
      byId('settingsKakaoClientSecret').value = '';
      byId('settingsClearKakaoRestApiKey').hidden = data?.rest_api_key_source !== 'stored';
      byId('settingsClearKakaoClientSecret').hidden = data?.client_secret_source !== 'stored';
      byId('settingsClearKakaoRestApiKey').disabled = false;
      byId('settingsClearKakaoClientSecret').disabled = false;
      byId('settingsClearKakaoRestApiKey').textContent = '저장된 값 삭제';
      byId('settingsClearKakaoClientSecret').textContent = '저장된 값 삭제';
      clearKakaoRestApiKey = false;
      clearKakaoClientSecret = false;
      byId('settingsKakaoAppStatus').textContent = data?.app_configured ? '설정됨' : '미설정';
      byId('settingsKakaoConnectionStatus').textContent = data?.connected ? '연결됨' : '미연결';
      byId('settingsKakaoAccessExpiry').textContent = data?.access_expires_at || '없음';
      byId('settingsKakaoRefreshExpiry').textContent = data?.refresh_expires_at || '없음';
      byId('settingsKakaoRedirectUri').textContent = data?.redirect_uri || 'Public URL 설정 필요';
      const connect = byId('settingsKakaoConnect');
      const test = byId('settingsKakaoTest');
      const disconnect = byId('settingsKakaoDisconnect');
      if (connect) {
        connect.disabled = !(data?.app_configured && data?.public_base_url_configured);
        connect.textContent = data?.connected ? '카카오 재연결' : '카카오 연결';
      }
      if (test) test.disabled = !(data?.connected && data?.app_configured);
      if (disconnect) disconnect.disabled = !data?.connected;
    }

    async function reloadKakao() {
      const owner = session.capture();
      if (!session.isCurrent(owner)) return;
      try {
        const result = await api('/api/settings/kakao');
        if (!session.isCurrent(owner)) return;
        render(result);
        return result;
      } catch (error) {
        if (!session.isCurrent(owner)) return;
        const message = safeMessage(error, '카카오 연결 상태를 확인하지 못했습니다.');
        setError('settingsKakaoError', message);
        throw error;
      }
    }

    function startKakaoOAuth() {
      const owner = session.capture();
      if (!session.isCurrent(owner)) return;
      setError('settingsKakaoError');
      const popup = window.open(
        '/api/settings/kakao/oauth/start',
        'wealth-kakao-oauth',
        'width=520,height=720,resizable=yes,scrollbars=yes'
      );
      if (popup) kakaoPopup = popup;
      kakaoPopupSession = popup ? owner : null;
      if (!popup) {
        const message = '팝업이 차단되었습니다. 브라우저에서 팝업을 허용한 뒤 다시 시도하세요.';
        setError('settingsKakaoError', message);
        toast(message, true);
      }
    }

    async function testKakao() {
      const owner = session.capture();
      if (!session.isCurrent(owner)) return;
      const button = byId('settingsKakaoTest');
      setError('settingsKakaoError');
      try {
        busy(button, true);
        await api('/api/settings/kakao/test', {method: 'POST'});
        if (!session.isCurrent(owner)) return;
        toast('카카오톡 나에게 테스트 메시지를 전송했습니다.');
      } catch (error) {
        if (!session.isCurrent(owner)) return;
        const message = safeMessage(error, '카카오톡 테스트 메시지를 보내지 못했습니다.');
        setError('settingsKakaoError', message);
        toast(message, true);
      } finally {
        if (session.isCurrent(owner)) {
          busy(button, false);
          render(kakaoSnapshot || {});
          await reloadNotificationHistory().catch(() => {});
        }
      }
    }

    async function disconnectKakao() {
      const owner = session.capture();
      if (!session.isCurrent(owner)) return;
      if (!window.confirm('Wealth에 저장된 카카오 연결 토큰을 삭제하시겠습니까?\n필요하면 다시 카카오 로그인을 진행해야 합니다.')) return;
      const button = byId('settingsKakaoDisconnect');
      setError('settingsKakaoError');
      try {
        busy(button, true);
        await api('/api/settings/kakao/disconnect', {method: 'POST'});
        if (!session.isCurrent(owner)) return;
        await reloadKakao();
        if (!session.isCurrent(owner)) return;
        toast('Wealth의 카카오 연결 정보를 삭제했습니다.');
      } catch (error) {
        if (!session.isCurrent(owner)) return;
        const message = safeMessage(error, '카카오 연결 정보를 삭제하지 못했습니다.');
        setError('settingsKakaoError', message);
        toast(message, true);
      } finally {
        if (session.isCurrent(owner)) {
          busy(button, false);
          render(kakaoSnapshot || {});
        }
      }
    }

    async function saveKakaoSecrets() {
      const owner = session.capture();
      if (!session.isCurrent(owner)) return;
      const button = byId('settingsSaveKakaoSecrets');
      setError('settingsKakaoError');
      let nonSecretSaved = false;
      try {
        busy(button, true);
        await api('/api/settings/notifications', {
          method: 'PATCH',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({kakao: {enabled: byId('settingsKakaoEnabled').checked}}),
        });
        if (!session.isCurrent(owner)) return;
        nonSecretSaved = true;
        const patch = {};
        const restApiKey = byId('settingsKakaoRestApiKey').value.trim();
        const clientSecret = byId('settingsKakaoClientSecret').value.trim();
        if (restApiKey) patch.rest_api_key = restApiKey;
        if (clientSecret) patch.client_secret = clientSecret;
        if (clearKakaoRestApiKey) patch.clear_rest_api_key = true;
        if (clearKakaoClientSecret) patch.clear_client_secret = true;
        if (Object.keys(patch).length) {
          await api('/api/settings/kakao/secrets', {
            method: 'PATCH',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify(patch),
          });
          if (!session.isCurrent(owner)) return;
        }
        await reloadSettings();
        if (!session.isCurrent(owner)) return;
        toast('Kakao 앱 키와 사용 여부를 저장했습니다.');
      } catch (error) {
        if (!session.isCurrent(owner)) return;
        byId('settingsKakaoRestApiKey').value = '';
        byId('settingsKakaoClientSecret').value = '';
        const message = nonSecretSaved ? '사용 여부는 저장되었지만 Kakao 비밀정보 저장에 실패했습니다. 현재 상태를 다시 불러옵니다.' : safeMessage(error, 'Kakao 앱 키를 저장하지 못했습니다.');
        setError('settingsKakaoError', message);
        toast(message, true);
        await reloadSettings().catch(() => {});
        if (!session.isCurrent(owner)) return;
      } finally {
        if (session.isCurrent(owner)) {
          busy(button, false);
        }
      }
    }

    function reset() {
      kakaoSnapshot = null;
      clearKakaoRestApiKey = clearKakaoClientSecret = false;
      // Retire the named popup so the next session cannot reuse its WindowProxy.
      const previousPopup = kakaoPopup;
      kakaoPopup = kakaoPopupSession = null;
      previousPopup?.close();
    }

    function bindEvents() {
      byId('settingsSaveKakaoSecrets')?.addEventListener('click', saveKakaoSecrets);
      byId('settingsKakaoConnect')?.addEventListener('click', startKakaoOAuth);
      byId('settingsKakaoTest')?.addEventListener('click', testKakao);
      byId('settingsKakaoDisconnect')?.addEventListener('click', disconnectKakao);
      bindSecretClear('settingsKakaoRestApiKey', 'settingsClearKakaoRestApiKey',
        '저장된 Kakao REST API Key을 삭제하시겠습니까?', pending => { clearKakaoRestApiKey = pending; });
      bindSecretClear('settingsKakaoClientSecret', 'settingsClearKakaoClientSecret',
        '저장된 Kakao Client Secret을 삭제하시겠습니까?', pending => { clearKakaoClientSecret = pending; });
      window.addEventListener('message', async (event) => {
        if (event.origin !== window.location.origin) return;
        if (event.data?.type !== 'wealth:kakao-oauth') return;
        const owner = kakaoPopupSession;
        if (!session.isCurrent(owner) || event.source !== kakaoPopup) return;
        kakaoPopupSession = null;
        if (event.data.ok) {
          setError('settingsKakaoError');
          await reloadKakao();
          if (!session.isCurrent(owner)) return;
          toast('카카오톡 나에게 보내기 연결이 완료됐습니다.');
        } else {
          const code = event.data?.code || 'KAKAO_OAUTH_FAILED';
          setError('settingsKakaoError', `카카오 연결 실패 (${code})`);
          toast('카카오 연결을 완료하지 못했습니다.', true);
        }
      });
    }

    return Object.freeze({ renderEnabled, render, reset, bindEvents });
  }

  window.WealthSettingsKakao = Object.freeze({ create });
})();
