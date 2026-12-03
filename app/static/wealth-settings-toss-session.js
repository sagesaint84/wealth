(() => {
  'use strict';

  function create({ byId, api, busy, toast, setError, safeMessage, session }) {
    let tossSessionSnapshot = null;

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
      button.disabled = !enabled || !_tossExtendSupported || extending || _tossExtendPollBusy || _tossLoginStarting || _tossLoginCancelling || !!_tossLoginAttemptId;
      button.setAttribute('aria-busy', String(_tossExtendRequestBusy || _tossExtendActive));
      byId('settingsTossLoginStart').disabled = !enabled || extending || _tossExtendPollBusy || _tossLoginStarting || _tossLoginCancelling || !!_tossLoginAttemptId;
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
          if (Date.now() < _tossExtendPollUntil) {
            _tossExtendTimer = setTimeout(() => {
              if (session.isCurrent(owner)) void refreshTossExtensionStatus();
            }, 3000);
          } else renderTossExtension({action:'unknown'});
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
      if (!_tossExtendSupported || _tossExtendRequestBusy || _tossExtendActive || _tossExtendUnknown || _tossExtendPollBusy || _tossLoginStarting || _tossLoginCancelling || _tossLoginAttemptId) return;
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
    let _tossLoginCancelling = false;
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
      if (qrImg) {
        qrImg.onload = qrImg.onerror = null;
        qrImg.removeAttribute('src');
      }
      if (statusEl) statusEl.textContent = '';
      if (startBtn) { startBtn.disabled = false; startBtn.hidden = false; }
      if (cancelBtn) cancelBtn.hidden = true;
      updateTossAuthButtons();
    }

    async function startTossLogin() {
      const owner = session.capture();
      if (!session.isCurrent(owner)) return;
      if (_tossLoginStarting || _tossLoginCancelling || _tossLoginAttemptId || _tossExtendRequestBusy || _tossExtendActive || _tossExtendUnknown || _tossExtendPollBusy) return;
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
        if (!session.isCurrent(owner)) return;
        const result = await api('/api/settings/toss-wts/login/start', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ reauthenticate }),
        });
        if (!session.isCurrent(owner)) return;
        const attemptId = result.attempt_id;
        _tossLoginAttemptId = attemptId;
        if (startBtn) startBtn.hidden = true;
        if (cancelBtn) cancelBtn.hidden = false;
        if (qrArea) qrArea.hidden = false;
        if (statusEl) statusEl.textContent = 'QR 코드를 기다리는 중… Toss 앱에서 스캔해주세요.';
        _tossLoginPollTimer = setInterval(() => {
          if (session.isCurrent(owner) && _tossLoginAttemptId === attemptId) void pollTossLogin();
        }, 3000);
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
            const isCurrentQr = () => session.isCurrent(owner)
              && _tossLoginAttemptId === attemptId && ticket === _tossLoginQrTicket;
            qrImg.onload = () => {
              if (isCurrentQr() && result.qr_revision) {
                _tossConfirmation(result.answer_letter || '');
              }
            };
            qrImg.onerror = () => {
              if (isCurrentQr()) _tossConfirmation();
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
        if (_tossLoginAttemptId !== attemptId) return;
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
      if (!_tossLoginAttemptId || _tossLoginCancelling) return;
      const attemptId = _tossLoginAttemptId;
      const cancelBtn = byId('settingsTossLoginCancel');
      _tossLoginCancelling = true;
      updateTossAuthButtons();
      try {
        busy(cancelBtn, true);
        const result = await api(`/api/settings/toss-wts/login/${attemptId}/cancel`, { method: 'POST' });
        if (!session.isCurrent(owner) || _tossLoginAttemptId !== attemptId) return;
        if (result.status === 'pending') {
          _tossLoginQrTicket += 1;
          _tossConfirmation();
          setError('settingsTossError', '인증 프로세스 종료를 확인하지 못했습니다. 종료 확인이 필요합니다.');
          return;
        }
        _tossLoginReset();
      } catch (_) {
        if (!session.isCurrent(owner) || _tossLoginAttemptId !== attemptId) return;
        setError('settingsTossError', '인증 취소를 확인하지 못했습니다. 다시 확인해 주세요.');
      } finally {
        if (session.isCurrent(owner)) {
          _tossLoginCancelling = false;
          busy(cancelBtn, false);
          updateTossAuthButtons();
        }
      }
    }

    function reset() {
      tossSessionSnapshot = null;
      _tossExtendSupported = true;
      _tossExtendRequestBusy = _tossExtendActive = _tossExtendUnknown = _tossExtendPollBusy = false;
      _tossLoginStarting = _tossLoginCancelling = _tossLoginPollBusy = false;
      clearTimeout(_tossExtendTimer);
      _tossExtendTimer = null;
      _tossExtendPollUntil = 0;
      _tossLoginReset();
    }

    function bindEvents() {
      byId('settingsSaveTossSession')?.addEventListener('click', saveTossSessionSettings);
      byId('settingsCheckTossSession')?.addEventListener('click', checkTossSessionStatus);
      byId('settingsExtendTossSession')?.addEventListener('click', extendTossSession);
      byId('settingsTossLoginStart')?.addEventListener('click', startTossLogin);
      byId('settingsTossLoginCancel')?.addEventListener('click', cancelTossLogin);
    }

    return Object.freeze({ render: renderTossSession, reset, bindEvents });
  }

  window.WealthSettingsTossSession = Object.freeze({ create });
})();
