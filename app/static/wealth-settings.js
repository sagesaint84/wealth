((requestApi) => {
  'use strict';

  const byId = (id) => document.getElementById(id);
  const session = window.WealthAuthSession;
  const api = (url, options) => {
    const owner = session.capture();
    if (!owner) return Promise.reject(new Error('로그인이 필요합니다.'));
    return requestApi(url, { ...options, signal: owner.signal });
  };
  let systemSnapshot = null;
  let tossSessionSnapshot = null;
  let _lastKnownTossStatus = null;  // tracks last polled session status for re-auth guard

  function sourceLabel(configured, source) {
    if (!configured || source === 'none') return '미설정';
    if (source === 'stored') return 'Wealth에 저장됨';
    if (source === 'environment') return '환경변수 fallback';
    return '설정됨';
  }

  function setError(id, message = '') {
    const element = byId(id);
    element.textContent = message;
    element.hidden = !message;
  }

  function setStatus(id, configured, source) {
    const element = byId(id);
    element.textContent = sourceLabel(configured, source);
    element.className = `settings-source ${source || 'none'}`;
  }

  function safeMessage(error, fallback) {
    const message = typeof error?.message === 'string' ? error.message : '';
    return message && message !== '[object Object]' ? message : fallback;
  }

  function parseOptionalId(value, label) {
    const normalized = value.trim();
    if (!normalized) return null;
    if (!/^-?\d+$/.test(normalized)) throw new Error(`${label}는 정수 형식이어야 합니다.`);
    const number = Number(normalized);
    if (!Number.isSafeInteger(number)) throw new Error(`${label} 값이 너무 큽니다.`);
    return number;
  }

  const notificationHistory = window.WealthSettingsNotificationHistory.create({
    byId, api, busy, toast, setError, safeMessage, session,
  });
  const automationSettings = window.WealthSettingsAutomation.create({
    byId, api, busy, toast, setError, safeMessage, session, sourceLabel,
    getSystemSnapshot: () => systemSnapshot,
    renderSystem,
  });

  function bindSecretClear(inputId, buttonId, confirmation, setPending) {
    const input = byId(inputId);
    const button = byId(buttonId);
    if (!input || !button) return;
    button.addEventListener('click', () => {
      const owner = session.capture();
      if (!session.isCurrent(owner) || !window.confirm(confirmation) || !session.isCurrent(owner)) return;
      setPending(true);
      button.textContent = '삭제 예정';
      button.disabled = true;
    });
    input.addEventListener('input', () => {
      if (!input.value || !session.isCurrent(session.capture())) return;
      setPending(false);
      button.disabled = false;
      button.textContent = '저장된 값 삭제';
    });
  }

  const channelDependencies = {
    byId, api, busy, toast, setError, safeMessage, session, setStatus, reloadSettings, bindSecretClear,
    reloadNotificationHistory: notificationHistory.reloadNotificationHistory,
  };
  const telegramSettings = window.WealthSettingsTelegram.create({
    ...channelDependencies, parseOptionalId, getSystemSnapshot: () => systemSnapshot,
  });
  const discordSettings = window.WealthSettingsDiscord.create(channelDependencies);
  const kakaoSettings = window.WealthSettingsKakao.create(channelDependencies);

  function renderSystem(data) {
    systemSnapshot = data;
    byId('settingsPublicBaseUrl').value = data.public_base_url ?? '';
    byId('settingsPublicUrlSource').textContent = sourceLabel(Boolean(data.public_base_url), data.public_base_url_source);
    byId('settingsSaveSystem').hidden = !data.can_manage;
    byId('settingsPublicBaseUrl').disabled = !data.can_manage;
    automationSettings.renderAutomationOwner(data);
    // Own Toss state is loaded separately.  System settings intentionally do
    // not disclose local executable/config/session metadata.
    telegramSettings.updateManagementButtons();
  }

  function renderTossSession(toss) {
    const section = byId('settingsTossSessionSection');
    if (!section) return;
    section.hidden = false;
    if (!toss) return;
    tossSessionSnapshot = toss;
    byId('settingsTossConfigured').textContent = `${toss.enabled ? '활성' : '비활성'} · ${toss.expected_version}`;
    byId('settingsTossSessionPresent').textContent = '확인하지 않음';
    byId('settingsTossSessionEnabled').checked = toss.session_check_enabled === true;
    for (const id of ['settingsTossSessionEnabled','settingsCheckTossSession','settingsSaveTossSession','settingsTossLoginStart']) byId(id).disabled = !toss.enabled || !toss.allowed;
    updateTossAuthButtons();
    if (toss.enabled && toss.allowed) void refreshTossExtensionStatus();
  }

  async function saveTossSessionSettings() {
    const owner = session.capture();
    if (!session.isCurrent(owner)) return;
    const button = byId('settingsSaveTossSession'); setError('settingsTossError');
    try {
      busy(button, true);
      const result = await api('/api/settings/toss-wts', {method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({session_check_enabled:byId('settingsTossSessionEnabled').checked})});
      if (!session.isCurrent(owner)) return;
      tossSessionSnapshot = {...(tossSessionSnapshot || {}), ...result.toss_wts}; toast('내 Toss 세션 자동 점검 설정을 저장했습니다.');
    } catch (error) {
      if (!session.isCurrent(owner)) return;
       const message=safeMessage(error,'Toss 세션 설정을 저장하지 못했습니다.'); setError('settingsTossError',message); toast(message,true); }
    finally {
      if (session.isCurrent(owner)) {
        busy(button,false);
      }
    }
  }

  async function checkTossSessionStatus() {
    const owner = session.capture();
    if (!session.isCurrent(owner)) return;
    const button = byId('settingsCheckTossSession'); setError('settingsTossError');
    try {
      busy(button,true); const status=await api('/api/settings/toss-wts/status',{method:'POST'});
      if (!session.isCurrent(owner)) return;
      _lastKnownTossStatus = status;
      byId('settingsTossSessionPresent').textContent=status.session_present ? '있음' : '없음';
      byId('settingsTossLiveStatus').textContent=status.active && status.valid ? 'active / valid' : (status.error_code || 'invalid');
      byId('settingsTossExpiry').textContent=status.server_expires_at ? `${status.server_expires_at} · ${status.hours_remaining}시간` : '없음';
      byId('settingsTossCheckedAt').textContent=status.checked_at || '없음';
      await refreshTossExtensionStatus();
      if (!session.isCurrent(owner)) return;
    } catch (error) {
      if (!session.isCurrent(owner)) return;
       const message=safeMessage(error,'Toss 세션 상태를 확인하지 못했습니다.'); setError('settingsTossError',message); toast(message,true); }
    finally {
      if (session.isCurrent(owner)) {
        busy(button,false);
      }
    }
  }

  // -----------------------------------------------------------------------
  // Toss WTS QR login lifecycle
  // Verified tossctl v0.50.3: auth login --headless --link --qr-output <path>
  // -----------------------------------------------------------------------
  let _tossExtendRequestBusy = false, _tossExtendActive = false, _tossExtendUnknown = false;
  let _tossExtendSupported = true;
  let _tossExtendPollBusy = false, _tossExtendTimer = null, _tossExtendPollUntil = 0;
  const tossViewer = () => typeof currentUserProfile !== 'undefined' ? currentUserProfile?.username : null;
  function updateTossAuthButtons() {
    const enabled = tossSessionSnapshot?.enabled && tossSessionSnapshot?.allowed;
    const extending = _tossExtendRequestBusy || _tossExtendActive || _tossExtendUnknown;
    const button = byId('settingsExtendTossSession');
    button.disabled = !enabled || !_tossExtendSupported || extending || _tossExtendPollBusy || _tossLoginStarting || !!_tossLoginAttemptId;
    button.setAttribute('aria-busy', String(_tossExtendRequestBusy || _tossExtendActive));
    byId('settingsTossLoginStart').disabled = !enabled || extending || _tossExtendPollBusy || _tossLoginStarting || !!_tossLoginAttemptId;
  }
  function renderTossExtension(result) {
    if (result.supported === false) _tossExtendSupported = false;
    _tossExtendActive = result.action === 'pending';
    _tossExtendUnknown = result.action === 'unknown';
    const labels = {
      idle:'세션 상태 확인 전 · 연장은 만료 임계시간 이내에서만 요청합니다.',
      unavailable:'이 환경은 안전한 세션 연장 감독 기능을 지원하지 않습니다. 기존 QR 인증을 사용해 주세요.',
      pending:'세션 연장 요청 중 · 휴대전화 승인이 필요할 수 있습니다.',
      extended:`연장 완료 · 새 만료 시각: ${result.server_expires_at || '확인 필요'}`,
      unchanged:`만료 시각 변경 없음 · ${result.server_expires_at || '세션 상태를 다시 확인해 주세요.'}`,
      not_required:`연장 불필요 · 현재 만료 시각: ${result.server_expires_at || '확인 필요'}`,
      reauth_required:'재인증 필요 · 세션 상태를 확인한 뒤 QR 인증을 시작해 주세요.',
      deferred:'다른 인증 작업 진행 중 · 세션 상태 확인으로 결과를 조회해 주세요.',
      extension_failed:'연장 결과 확인 필요 · 세션 상태를 다시 조회해 주세요.',
      status_failed:'세션 연장을 시작하지 못했습니다. 세션 상태를 다시 확인해 주세요.',
      unknown:'결과 확인 필요 · 연장을 다시 요청하지 말고 세션 상태를 조회해 주세요.',
    };
    byId('settingsTossExtensionStatus').textContent = labels[result.action] || labels.unknown;
    if (_tossExtendActive && result.error_code) byId('settingsTossExtensionStatus').textContent = '결과 확인 필요 · 인증 작업 종료 증거를 기다립니다. 세션 상태 확인으로 다시 조회할 수 있습니다.';
    updateTossAuthButtons();
  }
  async function refreshTossExtensionStatus() {
    const owner = session.capture();
    if (!session.isCurrent(owner)) return;
    if (_tossExtendPollBusy || _tossExtendRequestBusy) return;
    const viewer = tossViewer();
    clearTimeout(_tossExtendTimer);
    _tossExtendPollBusy = true;
    updateTossAuthButtons();
    try {
      const result = await api('/api/settings/toss-wts/session/extension');
      if (!session.isCurrent(owner)) return;
      if (viewer !== tossViewer()) return;
      renderTossExtension(result);
      if (_tossExtendActive && !document.hidden) {
        if (!_tossExtendPollUntil) _tossExtendPollUntil = Date.now() + 660000;
        if (Date.now() < _tossExtendPollUntil) _tossExtendTimer = setTimeout(refreshTossExtensionStatus, 3000);
        else renderTossExtension({action:'unknown'});
      } else if (!_tossExtendActive) _tossExtendPollUntil = 0;
    } catch (error) {
      if (!session.isCurrent(owner)) return;
      if (viewer === tossViewer()) renderTossExtension({action:'unknown'});
    } finally {
      if (session.isCurrent(owner)) {
        _tossExtendPollBusy = false; updateTossAuthButtons();
      }
    }
  }
  async function extendTossSession() {
    const owner = session.capture();
    if (!session.isCurrent(owner)) return;
    if (!_tossExtendSupported || _tossExtendRequestBusy || _tossExtendActive || _tossExtendUnknown || _tossExtendPollBusy || _tossLoginStarting || _tossLoginAttemptId) return;
    const viewer = tossViewer();
    _tossExtendRequestBusy = true;
    clearTimeout(_tossExtendTimer);
    renderTossExtension({action:'pending'});
    setError('settingsTossError');
    try {
      const result = await api('/api/settings/toss-wts/session/extend', {method:'POST'});
      if (!session.isCurrent(owner)) return;
      if (viewer !== tossViewer()) return;
      renderTossExtension(result);
    } catch (error) {
      if (!session.isCurrent(owner)) return;
      if (viewer !== tossViewer()) return;
      renderTossExtension({action:['TOSS_AUTH_OPERATION_BUSY','AUTH_LOGIN_IN_PROGRESS'].includes(error?.code) ? 'deferred' : 'unknown'});
      setError('settingsTossError',['TOSS_AUTH_OPERATION_BUSY','AUTH_LOGIN_IN_PROGRESS'].includes(error?.code)
        ? '다른 인증 작업이 진행 중입니다.' : '요청 결과를 확인하지 못했습니다. 자동 재요청하지 않습니다. 세션 상태 확인을 눌러 주세요.');
    } finally {
      if (session.isCurrent(owner)) {
        _tossExtendRequestBusy = false;
        updateTossAuthButtons();
        // Only GET may follow a successful start; never retry the POST.
        if (viewer === tossViewer() && _tossExtendActive) void refreshTossExtensionStatus();
      }
    }
  }

  let _tossLoginStarting = false;
  let _tossLoginAttemptId = null;
  let _tossLoginPollTimer = null;
  let _tossLoginPollBusy = false;
  let _tossLoginQrTicket = 0;

  function _tossConfirmation(value = '') {
    let box = byId('settingsTossLoginConfirmation');
    const area = byId('settingsTossLoginQrArea');
    if (!box && area) {
      box = document.createElement('p');
      box.id = 'settingsTossLoginConfirmation';
      box.setAttribute('role', 'status');
      box.setAttribute('aria-live', 'polite');
      area.appendChild(box);
    }
    if (box) {
      box.textContent = value ? `휴대전화에서 선택할 확인 문자: ${value}` : '';
      box.hidden = !value;
    }
  }

  function _tossLoginReset() {
    clearInterval(_tossLoginPollTimer);
    _tossLoginPollTimer = null;
    _tossLoginAttemptId = null;
    _tossLoginQrTicket += 1;
    _tossConfirmation();
    const qrArea = byId('settingsTossLoginQrArea');
    const startBtn = byId('settingsTossLoginStart');
    const cancelBtn = byId('settingsTossLoginCancel');
    const statusEl = byId('settingsTossLoginStatus');
    const qrImg = byId('settingsTossLoginQr');
    if (qrArea) qrArea.hidden = true;
    if (qrImg) qrImg.src = '';
    if (statusEl) statusEl.textContent = '';
    if (startBtn) { startBtn.disabled = false; startBtn.hidden = false; }
    if (cancelBtn) cancelBtn.hidden = true;
    updateTossAuthButtons();
  }

  async function startTossLogin() {
    const owner = session.capture();
    if (!session.isCurrent(owner)) return;
    if (_tossLoginStarting || _tossLoginAttemptId || _tossExtendRequestBusy || _tossExtendActive || _tossExtendUnknown || _tossExtendPollBusy) return;
    setError('settingsTossError');
    const startBtn = byId('settingsTossLoginStart');
    const cancelBtn = byId('settingsTossLoginCancel');
    const qrArea = byId('settingsTossLoginQrArea');
    const statusEl = byId('settingsTossLoginStatus');

    _tossLoginStarting = true;
    busy(startBtn, true);
    updateTossAuthButtons();
    try {
      // A cached status must never authorize destructive reauthentication.
      const status = await api('/api/settings/toss-wts/status', {method:'POST'});
      if (!session.isCurrent(owner)) return;
      _lastKnownTossStatus = status;
      if (!status || typeof status.active !== 'boolean' || typeof status.valid !== 'boolean'
          || (status.error_code && !['SESSION_INACTIVE','SESSION_INVALID','SESSION_MISSING','CONFIG_DIR_MISSING'].includes(status.error_code))) {
        throw new Error('Toss 세션 상태를 확인하지 못했습니다. 세션 상태 확인 후 다시 시도해 주세요.');
      }
      let reauthenticate = false;
      if (status.active && status.valid) {
        if (!window.confirm('현재 Toss WTS 세션이 유효한 상태입니다.\n재인증을 시작하면 기존 세션이 초기화될 수 있습니다.\n\n계속하시겠습니까? (재인증 시작)')) return;
        reauthenticate = true;
      } else {
        if (!window.confirm('Toss WTS QR 인증을 시작합니다.\n진행 중인 세션 연장과 충돌할 수 있습니다. 계속하시겠습니까?')) return;
      }
      const result = await api('/api/settings/toss-wts/login/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reauthenticate }),
      });
      if (!session.isCurrent(owner)) return;
      _tossLoginAttemptId = result.attempt_id;
      if (startBtn) startBtn.hidden = true;
      if (cancelBtn) cancelBtn.hidden = false;
      if (qrArea) qrArea.hidden = false;
      if (statusEl) statusEl.textContent = 'QR 코드를 기다리는 중… Toss 앱에서 스캔해주세요.';
      _tossLoginPollTimer = setInterval(pollTossLogin, 3000);
      await pollTossLogin();
      if (!session.isCurrent(owner)) return;
    } catch (error) {
      if (!session.isCurrent(owner)) return;
      // Handle 409 TOSS_SESSION_ALREADY_VALID gracefully
      const code = error && error.code;
      let message;
      if (code === 'TOSS_SESSION_ALREADY_VALID') {
        message = '현재 세션이 유효합니다. 재인증이 필요하면 세션 상태 확인 후 다시 시도하세요.';
      } else if (code === 'TOSS_AUTH_OPERATION_BUSY') {
        message = '다른 인증 작업이 진행 중입니다. 잠시 후 다시 시도하세요.';
      } else {
        message = safeMessage(error, 'Toss WTS 인증을 시작하지 못했습니다.');
      }
      setError('settingsTossError', message);
      toast(message, true);
      _tossLoginReset();
    } finally {
      if (session.isCurrent(owner)) {
        _tossLoginStarting = false;
        busy(startBtn, false);
        updateTossAuthButtons();
      }
    }
  }

  async function pollTossLogin() {
    const owner = session.capture();
    if (!session.isCurrent(owner)) return;
    if (!_tossLoginAttemptId || _tossLoginPollBusy) return;
    const attemptId = _tossLoginAttemptId;
    _tossLoginPollBusy = true;
    const statusEl = byId('settingsTossLoginStatus');
    const qrImg = byId('settingsTossLoginQr');
    try {
      const result = await api(`/api/settings/toss-wts/login/${attemptId}`);
      if (_tossLoginAttemptId !== attemptId) return;
      if (!session.isCurrent(owner)) return;
      const status = result.status;
      if (status === 'pending') {
        _tossConfirmation();
        const ticket = ++_tossLoginQrTicket;
        if (qrImg) {
          qrImg.onload = () => {
            if (_tossLoginAttemptId === attemptId && ticket === _tossLoginQrTicket && result.qr_revision) {
              _tossConfirmation(result.answer_letter || '');
            }
          };
          qrImg.onerror = () => {
            if (ticket === _tossLoginQrTicket) _tossConfirmation();
          };
          const revision = result.qr_revision ? `&revision=${encodeURIComponent(result.qr_revision)}` : '';
          qrImg.src = `/api/settings/toss-wts/login/${attemptId}/qr?t=${Date.now()}${revision}`;
        }
        if (statusEl) statusEl.textContent = 'QR 코드를 Toss 앱으로 스캔해주세요.';
      } else if (status === 'success') {
        if (statusEl) statusEl.textContent = '\u2705 인증이 완료됐습니다. 세션 상태를 확인하세요.';
        _tossLoginReset();
        toast('Toss WTS 초기 인증이 완료됐습니다. 세션 상태를 확인해 주세요.');
        await checkTossSessionStatus();
      if (!session.isCurrent(owner)) return;
      } else if (status === 'cancelled') {
        if (statusEl) statusEl.textContent = '인증이 취소됐습니다.';
        _tossLoginReset();
      } else if (status === 'timeout') {
        if (statusEl) statusEl.textContent = '\u23f1 인증 시간이 초과됐습니다. 다시 시도해 주세요.';
        _tossLoginReset();
        toast('Toss WTS 인증 시간 초과. 다시 시도해 주세요.', true);
      } else {
        if (statusEl) statusEl.textContent = `인증 실패 (${result.error_code || 'AUTH_LOGIN_FAILED'})`;
        _tossLoginReset();
        toast('Toss WTS 인증에 실패했습니다. 수동 확인이 필요합니다.', true);
      }
    } catch (_) {
      if (!session.isCurrent(owner)) return;
      // Poll errors are non-fatal; keep polling
      _tossLoginQrTicket += 1;
      _tossConfirmation();
    } finally {
      if (session.isCurrent(owner)) {
        _tossLoginPollBusy = false;
      }
    }
  }

  async function cancelTossLogin() {
    const owner = session.capture();
    if (!session.isCurrent(owner)) return;
    if (!_tossLoginAttemptId) return;
    const cancelBtn = byId('settingsTossLoginCancel');
    try {
      busy(cancelBtn, true);
      const result = await api(`/api/settings/toss-wts/login/${_tossLoginAttemptId}/cancel`, { method: 'POST' });
      if (!session.isCurrent(owner)) return;
      if (result.status === 'pending') {
        _tossLoginQrTicket += 1;
        _tossConfirmation();
        setError('settingsTossError', '인증 프로세스 종료를 확인하지 못했습니다. 종료 확인이 필요합니다.');
        return;
      }
      _tossLoginReset();
    } catch (_) {
      if (!session.isCurrent(owner)) return;
      setError('settingsTossError', '인증 취소를 확인하지 못했습니다. 다시 확인해 주세요.');
    } finally {
      if (session.isCurrent(owner)) {
        busy(cancelBtn, false);
      }
    }
  }

  async function reloadSettings() {
    const owner = session.capture();
    if (!session.isCurrent(owner)) return;
    const promises = [
      api('/api/settings/notifications'),
      api('/api/settings/automation'),
      api('/api/settings/system'),
      api('/api/settings/discord'),
      api('/api/settings/kakao'),
      notificationHistory.loadInitialHistory(),
    ];

    const [notifications, automation, system, discord, kakao, history] = await Promise.all(promises);
    if (!session.isCurrent(owner)) return;
    telegramSettings.render(notifications);
    discordSettings.renderEnabled(notifications);
    kakaoSettings.renderEnabled(notifications);
    automationSettings.renderAutomation(automation);
    renderSystem(system);
    discordSettings.render(discord);
    kakaoSettings.render(kakao);
    notificationHistory.renderNotificationHistory(history);
  }

  async function saveSystemSettings() {
    const owner = session.capture();
    if (!session.isCurrent(owner)) return;
    const button=byId('settingsSaveSystem');setError('settingsTelegramError');
    try {
      busy(button,true);
      const result=await api('/api/settings/system',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({public_base_url:byId('settingsPublicBaseUrl').value.trim() || null,telegram_webhook_owner:systemSnapshot.current_username})});
      if (!session.isCurrent(owner)) return;
      renderSystem(result);toast('Public URL과 webhook 사용자를 저장했습니다.');
    } catch(error) {
      if (!session.isCurrent(owner)) return;
       const message=safeMessage(error,'Public URL을 저장하지 못했습니다.');setError('settingsTelegramError',message);toast(message,true); }
    finally {
      if (session.isCurrent(owner)) {
        busy(button,false);
      }
    }
  }

  let inSettings = false;
  const loadedPanels = new Set();
  const pendingPanels = new Map();
  let panelDefaults = [];

  function rememberPanelDefaults() {
    panelDefaults = [...document.querySelectorAll('[data-settings-panel="api"] [id], [data-settings-panel="notifications"] [id]')].map(element => {
      const attrs = ['hidden', 'disabled', 'aria-busy', 'class', 'style', 'placeholder', 'data-label']
        .map(name => [name, element.getAttribute(name)]);
      const input = element.matches('input, select, textarea');
      const text = !element.children.length && !input ? element.textContent : null;
      const value = input ? element.value : null;
      const checked = element.matches('input[type="checkbox"]') ? element.checked : null;
      return () => {
        for (const [name, attr] of attrs) {
          if (name === 'hidden' && element.id === 'settingsNotificationHistoryList') continue;
          if (attr === null) element.removeAttribute(name);
          else element.setAttribute(name, attr);
        }
        if (text !== null && element.id !== 'settingsNotificationHistoryToggle') element.textContent = text;
        if (value !== null) element.value = value;
        if (checked !== null) element.checked = checked;
      };
    });
  }

  function onAuthSession() {
    const owner = session.capture();
    if (owner) {
      const selected = document.querySelector('[data-settings-tab][aria-selected="true"]');
      if (inSettings && owner.username !== 'admin' && selected) void loadPanel(selected.dataset.settingsTab);
      return;
    }
    loadedPanels.clear();
    pendingPanels.clear();
    systemSnapshot = tossSessionSnapshot = null;
    _lastKnownTossStatus = null;
    _tossExtendSupported = true;
    _tossExtendRequestBusy = _tossExtendActive = _tossExtendUnknown = _tossExtendPollBusy = false;
    _tossLoginStarting = _tossLoginPollBusy = false;
    clearTimeout(_tossExtendTimer);
    _tossExtendTimer = null;
    _tossExtendPollUntil = 0;
    _tossLoginReset();
    panelDefaults.forEach(restore => restore());
    telegramSettings.reset();
    discordSettings.reset();
    kakaoSettings.reset();
    notificationHistory.reset();
    automationSettings.reset();
    byId('toast')?.classList.remove('show');
  }

  async function loadPanel(name, force = false) {
    const owner = session.capture();
    if (!owner || owner.username === 'admin') return;
    if (name === 'system') return window.WealthSystemUpdate?.load();
    if (!force && loadedPanels.has(name)) return;
    const current = pendingPanels.get(name);
    if (current?.owner === owner) return current.promise;
    const loading = byId(name === 'api' ? 'settingsApiLoading' : 'settingsLoading');
    const errorId = name === 'api' ? 'settingsApiError' : 'settingsNotificationsError';
    const retry = document.querySelector(`[data-settings-retry="${name}"]`);
    const fields = byId(name === 'api' ? 'settingsApiFields' : 'settingsNotificationsFields');
    fields.disabled = true;
    loading.hidden = false;
    setError(errorId);
    const entry = { owner, promise: null };
    pendingPanels.set(name, entry);
    entry.promise = (async () => {
      try {
        if (name === 'api') {
          await Promise.all([
            window.loadUserOpenApiSettings(),
            window.loadKrxMarketplaceConfig(),
            api('/api/settings/toss-wts').then(data => {
              if (session.isCurrent(owner)) renderTossSession(data.toss_wts);
            }),
          ]);
        } else {
          await reloadSettings();
        }
        if (!session.isCurrent(owner)) return;
        fields.disabled = false;
        loadedPanels.add(name);
        retry.hidden = true;
      } catch (_error) {
        if (!session.isCurrent(owner)) return;
        setError(errorId, '설정을 불러오지 못했습니다. 다시 불러오기를 눌러 주세요.');
        retry.hidden = false;
      } finally {
        if (session.isCurrent(owner) && pendingPanels.get(name) === entry) {
          loading.hidden = true;
          pendingPanels.delete(name);
        }
      }
    })();
    return entry.promise;
  }

  function selectSettingsTab(name, focus = false) {
    const tabs = [...document.querySelectorAll('[data-settings-tab]')];
    if (!tabs.some(tab => tab.dataset.settingsTab === name && !tab.hidden)) return;
    tabs.forEach(tab => {
      const active = tab.dataset.settingsTab === name;
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
      if (active && focus) tab.focus();
    });
    document.querySelectorAll('[data-settings-panel]').forEach(panel => {
      panel.hidden = panel.dataset.settingsPanel !== name;
    });
    void loadPanel(name);
    window.dispatchEvent(new CustomEvent('wealth:settings-tab', {detail: {name}}));
  }

  function onSettingsView() {
    const visible = currentUserProfile?.username !== 'admin' && document.querySelector('.wealth-workspace')?.dataset.activeView === 'settings';
    if (visible && !inSettings) {
      // A new visit always starts at API connections; tab switching keeps drafts.
      loadedPanels.clear();
      selectSettingsTab('api');
    }
    inSettings = visible;
  }

  document.addEventListener('DOMContentLoaded', () => {
    rememberPanelDefaults();
    telegramSettings.bindEvents();
    discordSettings.bindEvents();
    kakaoSettings.bindEvents();
    automationSettings.bindEvents();
    byId('settingsSaveTossSession')?.addEventListener('click', saveTossSessionSettings);
    byId('settingsCheckTossSession')?.addEventListener('click', checkTossSessionStatus);
    byId('settingsExtendTossSession')?.addEventListener('click', extendTossSession);
    byId('settingsTossLoginStart')?.addEventListener('click', startTossLogin);
    byId('settingsTossLoginCancel')?.addEventListener('click', cancelTossLogin);
    byId('settingsSaveSystem')?.addEventListener('click', saveSystemSettings);
    notificationHistory.bindEvents();
    document.querySelectorAll('[data-settings-tab]').forEach(tab => {
      tab.addEventListener('click', () => selectSettingsTab(tab.dataset.settingsTab));
      tab.addEventListener('keydown', event => {
        const tabs = [...document.querySelectorAll('[data-settings-tab]')].filter(item => !item.hidden);
        const index = tabs.indexOf(tab);
        const next = {ArrowRight: (index + 1) % tabs.length, ArrowLeft: (index + tabs.length - 1) % tabs.length,
                      Home: 0, End: tabs.length - 1}[event.key];
        if (next === undefined) return;
        event.preventDefault();
        selectSettingsTab(tabs[next].dataset.settingsTab, true);
      });
    });
    document.querySelectorAll('[data-settings-retry]').forEach(button => {
      button.addEventListener('click', () => void loadPanel(button.dataset.settingsRetry, true));
    });
    window.addEventListener('wealth:view', onSettingsView);
    window.addEventListener('wealth:auth-session', onAuthSession);
    window.addEventListener('wealth:role', onSettingsView);
    onSettingsView();
  });

  window.WealthSettings = {
    validateTime: automationSettings.validateTime,
    sourceLabel, parseOptionalId, selectSettingsTab,
    getAutomationStatus: automationSettings.getAutomationStatus,
  };
})(api);
