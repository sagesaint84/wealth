(() => {
  "use strict";

  function create({ window, document, api: requestApi, toast }) {
    const api = (url, options) => {
      const owner = window.WealthAuthSession.capture();
      if (!owner) return Promise.reject(new Error('로그인이 필요합니다.'));
      return requestApi(url, { ...options, signal: owner.signal });
    };
    // ── USER OPENAPI CONFIGURATION ──────────────────────────────────────────────
    const openApiFields = {
      toss: ['Toss', 'Client Secret 입력'], kb: ['Kb', 'KB App Secret 입력'],
      nh: ['Nh', '나무 App Secret 입력'], kis: ['Kis', '한투 App Secret 입력'],
      kiwoom: ['Kiwoom', '키움 App Secret 입력'],
    };
    const connectionIssues = new Map();
    const brokerNames = {toss:'토스증권',kb:'KB증권',nh:'나무증권',kis:'한국투자증권',kiwoom:'키움증권'};
    function renderConnectionIssues() {
      for (const [broker,[prefix]] of Object.entries(openApiFields)) {
        const badge=document.getElementById('openapi'+prefix+'Badge');
        if (!badge) continue;
        const id='openapi'+prefix+'ConnectionIssue';
        let notice=document.getElementById(id);
        if (!connectionIssues.has(broker)) { notice?.remove(); continue; }
        if (!notice) {
          notice=document.createElement('p');notice.id=id;notice.className='settings-error';
          notice.setAttribute('role','status');badge.closest('.openapi-broker-card')?.append(notice);
        }
        notice.textContent=connectionIssues.get(broker);
      }
    }
    window.addEventListener('wealth:sync', ({detail}) => {
      if (!window.WealthAuthSession.capture()) return;
      for (const item of detail.brokers || []) {
        const name=String(item.broker || '');
        const broker=Object.keys(brokerNames).find(key=>name.includes(brokerNames[key]) || (key==='nh' && name.includes('NH투자증권')));
        if (!broker) continue;
        if (['SUCCESS','CONFIRMED_EMPTY'].includes(item.status)) connectionIssues.delete(broker);
        else if (['PARTIAL_SUCCESS','API_ERROR','PARSE_ERROR','INTERNAL_ERROR','SCOPE_UNVERIFIED','CONFIG_REQUIRED'].includes(item.status))
          connectionIssues.set(broker,'최근 계좌 동기화에 문제가 있습니다. 인증정보와 계좌 설정을 확인하고 다시 갱신하세요.');
      }
      renderConnectionIssues();
    });
    let userOpenApiSnapshot = {};
    window.addEventListener('wealth:auth-session', ({ detail }) => {
      if (!detail.authenticated) { userOpenApiSnapshot = {}; connectionIssues.clear(); renderConnectionIssues(); }
    });

    async function loadUserOpenApiSettings(brokers = null) {
      const session = window.WealthAuthSession;
      const owner = session.capture();
      if (!session.isCurrent(owner)) return;
      const config = await api('/api/user/openapi-config');
        if (!session.isCurrent(owner)) return;
      renderConnectionIssues();
      const selected = brokers || Object.keys(openApiFields);
      for (const broker of selected) {
        const [prefix, secretPlaceholder] = openApiFields[broker];
        const value = config[broker] || {};
        userOpenApiSnapshot[broker] = value; // This endpoint returns masked values only.
        const field = suffix => document.getElementById('openapi' + prefix + suffix);
        const badge = field('Badge');
        if (badge) {
          badge.textContent = value.configured ? '연결됨' : '미연결';
          badge.className = 'openapi-badge ' + (value.configured ? 'connected' : 'disconnected');
        }
        if (field('DeleteBtn')) field('DeleteBtn').style.display = value.has_app_key || value.configured ? 'inline-flex' : 'none';
        if (field('Key')) field('Key').value = value.app_key || '';
        if (field('Secret')) {
          field('Secret').value = '';
          field('Secret').placeholder = value.configured ? '******** (등록됨 - 변경 시만 입력)' : secretPlaceholder;
        }
        if (field('AccountNo')) {
          field('AccountNo').value = '';
          field('AccountNo').placeholder = value.account_no ? value.account_no + ' (등록됨 - 변경 시만 입력)' : '변경할 계좌번호 입력';
        }
      }
      if (!brokers) renderDartOpenApiStatus(config.dart);
    }

    function renderDartOpenApiStatus(dartConfig, updateBadge) {
      const badge = document.getElementById('openapiDartBadge');
      const deleteButton = document.getElementById('openapiDartDeleteBtn');
      const input = document.getElementById('openapiDartKey');
      const configured = !!dartConfig?.configured;
      if (updateBadge) updateBadge(badge, configured);
      else if (badge) {
        badge.textContent = configured ? '연결됨' : '미연결';
        badge.className = `openapi-badge ${configured ? 'connected' : 'disconnected'}`;
      }
      if (deleteButton) deleteButton.style.display = dartConfig?.has_api_key ? 'inline-flex' : 'none';
      if (input) {
        input.value = '';
        input.placeholder = configured ? '******** (등록됨 - 변경 시에만 입력)' : '40자리 OpenDART 인증키 입력';
      }
    }

    async function refreshDartOpenApiStatus() {
      const session = window.WealthAuthSession;
      const owner = session.capture();
      if (!session.isCurrent(owner)) return;
      const config = await api('/api/user/openapi-config');
        if (!session.isCurrent(owner)) return;
      renderDartOpenApiStatus(config.dart);
    }

    async function handleSaveDartApi() {
      const session = window.WealthAuthSession;
      const owner = session.capture();
      if (!session.isCurrent(owner)) return;
      const input = document.getElementById('openapiDartKey');
      const key = (input?.value || '').trim();
      if (!key) { toast('OpenDART API Key를 입력하세요.'); return; }
      try {
        await api('/api/user/openapi-config', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ dart: { api_key: key } }),
        });
        if (!session.isCurrent(owner)) return;
        if (input) input.value = '';
        toast('OpenDART API Key가 안전하게 저장되었습니다.');
        await refreshDartOpenApiStatus();
        if (!session.isCurrent(owner)) return;
      } catch (err) {
        if (!session.isCurrent(owner)) return;
        alert(err.message || '저장 실패');
      }
    }

    async function handleDeleteDartApi() {
      const session = window.WealthAuthSession;
      const owner = session.capture();
      if (!session.isCurrent(owner)) return;
      if (!confirm('정말로 OpenDART API 키를 삭제하시겠습니까?')) return;
      try {
        const res = await api('/api/user/openapi-config/dart', { method: 'DELETE' });
        if (!session.isCurrent(owner)) return;
        toast(res.message || 'OpenDART 설정이 삭제되었습니다.');
        const input = document.getElementById('openapiDartKey');
        if (input) input.value = '';
        await refreshDartOpenApiStatus();
        if (!session.isCurrent(owner)) return;
      } catch (err) {
        if (!session.isCurrent(owner)) return;
        alert(err.message || '삭제 실패');
      }
    }

    async function handleTestDartApi() {
      const session = window.WealthAuthSession;
      const owner = session.capture();
      if (!session.isCurrent(owner)) return;
      try {
        const result = await api('/api/user/openapi-config/dart/test', { method: 'POST' });
        if (!session.isCurrent(owner)) return;
        if (result.valid) {
          toast(result.message || 'OpenDART 연결을 확인했습니다.');
        } else {
          toast(`OpenDART 연결 확인 실패: ${result.message || result.error_code || 'UNKNOWN_ERROR'}`);
        }
      } catch (err) {
        if (!session.isCurrent(owner)) return;
        alert(err.message || '연결 확인 실패');
      }
    }

    async function handleDeleteBrokerApi(broker) {
      const session = window.WealthAuthSession;
      const owner = session.capture();
      if (!session.isCurrent(owner)) return;
      const names = { toss: '토스증권', kb: 'KB증권', nh: '나무증권', kis: '한국투자증권', kiwoom: '키움증권', dart: 'OpenDART' };
      const bname = names[broker] || broker;
      if (!confirm(`정말로 ${bname} OpenAPI 키와 시크릿을 삭제(연결 해제)하시겠습니까?`)) return;

      try {
        const res = await api(`/api/user/openapi-config/${encodeURIComponent(broker)}`, {
          method: 'DELETE'
        });
        if (!session.isCurrent(owner)) return;
        toast(res.message || `${bname} OpenAPI 키가 삭제되었습니다.`);
        await loadUserOpenApiSettings([broker]);
        if (!session.isCurrent(owner)) return;
      } catch (err) {
        if (!session.isCurrent(owner)) return;
        alert(err.message || '삭제 실패');
      }
    }

    async function handleSaveUserOpenApi(e) {
      const session = window.WealthAuthSession;
      const owner = session.capture();
      if (!session.isCurrent(owner)) return;
      if (e) e.preventDefault();
      const btn = document.getElementById('saveUserOpenApiBtn');
      const statusMsg = document.getElementById('openapiStatusMsg');

      // Omit untouched broker sections. The backend's blank app_key means delete,
      // so retain its masked key when changing only a secret/account number.
      const payload = {};
      for (const [broker, [prefix]] of Object.entries(openApiFields)) {
        const field = suffix => (document.getElementById('openapi' + prefix + suffix)?.value || '').trim();
        const stored = userOpenApiSnapshot[broker] || {};
        const key = field('Key'), secret = field('Secret'), account = field('AccountNo');
        const changedKey = key && key !== (stored.app_key || '');
        const changedAccount = account && !account.includes('*');
        if (!changedKey && !secret && !changedAccount) continue;
        payload[broker] = {app_key: key || stored.app_key || '', app_secret: secret};
        if (changedAccount) payload[broker].account_no = account;
      }
      if (!Object.keys(payload).length) { toast('변경할 인증정보를 입력해 주세요.'); return; }
      if (statusMsg) statusMsg.style.display = 'none';

      if (btn) {
        btn.disabled = true;
        btn.textContent = '저장 중...';
      }

      try {
        const res = await api('/api/user/openapi-config', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        if (!session.isCurrent(owner)) return;
        toast(res.message || '증권사 OpenAPI 설정이 안전하게 저장되었습니다.');
        await loadUserOpenApiSettings(Object.keys(payload));
        if (!session.isCurrent(owner)) return;
      } catch (err) {
        if (!session.isCurrent(owner)) return;
        if (statusMsg) {
          statusMsg.style.display = 'block';
          statusMsg.style.background = 'rgba(255,113,140,0.15)';
          statusMsg.style.color = '#ff718c';
          statusMsg.textContent = '저장 실패: ' + (err.message || String(err));
        }
      } finally {
        if (session.isCurrent(owner)) {
          if (btn) {
            btn.disabled = false;
            btn.textContent = '💾 설정 저장';
          }
        }
      }
    }

    // WEALTH_KRX_MARKETPLACE_CONFIG_V1
    async function loadKrxMarketplaceConfig() {
      const session = window.WealthAuthSession;
      const owner = session.capture();
      if (!session.isCurrent(owner)) return;
      const badge = document.getElementById('openapiKrxBadge');
      const login = document.getElementById('openapiKrxLoginId');
      const password = document.getElementById('openapiKrxPassword');
      const del = document.getElementById('openapiKrxDeleteBtn');
      const msg = document.getElementById('openapiKrxMessage');
      if (!badge || !login || !password) return;
      try {
        const res = await fetch('/api/user/krx-marketplace-config', { cache: 'no-store', signal: owner.signal });
        if (!session.isCurrent(owner)) return;
        const data = await res.json();
        if (!session.isCurrent(owner)) return;
        if (!res.ok) throw new Error(data.detail || 'KRX 설정 조회 실패');
        badge.textContent = data.configured ? '\uC5F0\uACB0\uB428' : '\uBBF8\uC124\uC815';
        badge.className = `openapi-badge ${data.configured ? 'connected' : 'disconnected'}`;
        login.value = '';
        login.placeholder = data.login_id || 'KRX 아이디';
        password.value = '';
        password.placeholder = data.password_configured ? '******** (변경 시에만 입력)' : 'KRX 비밀번호';
        if (del) del.style.display = data.configured || data.login_id_configured ? '' : 'none';
        if (msg) msg.textContent = '자격증명은 이 사용자 전용 data/users/<username>/secrets에 저장됩니다.';
      } catch (err) {
        if (!session.isCurrent(owner)) return;
        if (msg) msg.textContent = 'KRX 설정을 불러오지 못했습니다.';
        throw new Error('KRX_CONFIG_LOAD_FAILED');
      }
    }

    async function saveKrxMarketplaceConfig() {
      const session = window.WealthAuthSession;
      const owner = session.capture();
      if (!session.isCurrent(owner)) return;
      const login = document.getElementById('openapiKrxLoginId');
      const password = document.getElementById('openapiKrxPassword');
      const msg = document.getElementById('openapiKrxMessage');
      const payload = {};
      if (login?.value.trim()) payload.login_id = login.value.trim();
      if (password?.value) payload.password = password.value;
      if (!Object.keys(payload).length) { if (msg) msg.textContent = '변경할 아이디 또는 비밀번호를 입력해 주세요.'; return; }
      try {
        const res = await fetch('/api/user/krx-marketplace-config', {
          signal: owner.signal,
          method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify(payload),
        });
        if (!session.isCurrent(owner)) return;
        const data = await res.json();
        if (!session.isCurrent(owner)) return;
        if (!res.ok) throw new Error(data.detail || 'KRX 설정 저장 실패');
        if (msg) msg.textContent = data.message || '저장되었습니다.';
        await loadKrxMarketplaceConfig();
        if (!session.isCurrent(owner)) return;
      } catch (err) {
        if (!session.isCurrent(owner)) return;
        if (msg) msg.textContent = err?.message || 'KRX 설정 저장에 실패했습니다.';
      }
    }

    async function testKrxMarketplaceConfig() {
      const session = window.WealthAuthSession;
      const owner = session.capture();
      if (!session.isCurrent(owner)) return;
      const msg = document.getElementById('openapiKrxMessage');
      const badge = document.getElementById('openapiKrxBadge');

      if (msg) msg.textContent = 'KRX login check...';

      try {
        const res = await fetch('/api/user/krx-marketplace-config/test', {
          signal: owner.signal,
          method: 'POST',
        });
        if (!session.isCurrent(owner)) return;
        const data = await res.json();
        if (!session.isCurrent(owner)) return;

        if (!res.ok) {
          throw new Error(data.detail || 'KRX connection check failed');
        }

        if (badge) {
          badge.textContent = data.valid
            ? '\uC5F0\uACB0\uB428'
            : '\uC5F0\uACB0 \uC2E4\uD328';
          badge.className = `openapi-badge ${
            data.valid ? 'connected' : 'disconnected'
          }`;
        }

        if (msg) {
          msg.textContent =
            data.message ||
            (data.valid
              ? '\uC5F0\uACB0 \uC815\uC0C1'
              : '\uC5F0\uACB0 \uC2E4\uD328');
        }
      } catch (err) {
        if (!session.isCurrent(owner)) return;
        if (badge) {
          badge.textContent = '\uC5F0\uACB0 \uC2E4\uD328';
          badge.className = 'openapi-badge disconnected';
        }

        if (msg) {
          msg.textContent =
            err?.message || 'KRX connection check failed';
        }
      }
    }

    async function deleteKrxMarketplaceConfig() {
      const session = window.WealthAuthSession;
      const owner = session.capture();
      if (!session.isCurrent(owner)) return;
      if (!window.confirm('저장된 KRX Data Marketplace 아이디와 비밀번호를 삭제할까요?')) return;
      const msg = document.getElementById('openapiKrxMessage');
      try {
        const res = await fetch('/api/user/krx-marketplace-config', { method: 'DELETE', signal: owner.signal });
        if (!session.isCurrent(owner)) return;
        const data = await res.json();
        if (!session.isCurrent(owner)) return;
        if (!res.ok) throw new Error(data.detail || 'KRX 설정 삭제 실패');
        if (msg) msg.textContent = data.message || '삭제되었습니다.';
        await loadKrxMarketplaceConfig();
        if (!session.isCurrent(owner)) return;
      } catch (err) {
        if (!session.isCurrent(owner)) return;
        if (msg) msg.textContent = err?.message || 'KRX 설정 삭제에 실패했습니다.';
      }
    }

    const stockRightsUrl = '/api/user/stock-rights-config';
    const rightsField = name => document.getElementById('stockRights' + name);

    async function loadStockRightsConfig() {
      const session = window.WealthAuthSession;
      const owner = session.capture();
      if (!session.isCurrent(owner)) return;
      const data = await api(stockRightsUrl, { cache: 'no-store' });
      if (!session.isCurrent(owner)) return;
      rightsField('Endpoint').value = data.endpoint;
      rightsField('Key').value = '';
      rightsField('Key').placeholder = data.configured ? '******** (변경 시만 입력)' : '일반 인증키 입력';
      rightsField('Badge').textContent = data.configured ? '등록됨' : '미설정';
      rightsField('Badge').className = 'openapi-badge ' + (data.configured ? 'connected' : 'disconnected');
      rightsField('Delete').hidden = !data.configured;
      rightsField('Message').textContent = '';
    }

    async function stockRightsAction(action) {
      const session = window.WealthAuthSession;
      const owner = session.capture();
      if (!session.isCurrent(owner)) return;
      if (action === 'delete' && !window.confirm('저장된 주식권리일정 인증키를 삭제할까요?')) return;
      const message = rightsField('Message');
      try {
        if (action === 'save') {
          const payload = { endpoint: rightsField('Endpoint').value.trim() };
          const key = rightsField('Key').value.trim();
          if (key) payload.service_key = key;
          await api(stockRightsUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
          if (!session.isCurrent(owner)) return;
          await loadStockRightsConfig();
          if (session.isCurrent(owner)) message.textContent = '개인 설정에 저장되었습니다.';
        } else if (action === 'delete') {
          await api(stockRightsUrl, { method: 'DELETE' });
          if (!session.isCurrent(owner)) return;
          await loadStockRightsConfig();
          if (session.isCurrent(owner)) message.textContent = '삭제되었습니다.';
        } else {
          message.textContent = '저장된 인증키 연결 확인 중…';
          const result = await api(stockRightsUrl + '/test', { method: 'POST' });
          if (session.isCurrent(owner)) message.textContent = result.message;
        }
      } catch (error) {
        if (session.isCurrent(owner)) message.textContent = error.message || '요청에 실패했습니다.';
      }
    }

    const saveStockRightsConfig = () => stockRightsAction('save');
    const testStockRightsConfig = () => stockRightsAction('test');
    const deleteStockRightsConfig = () => stockRightsAction('delete');

    return {
      actions: {
        loadStockRightsConfig, saveStockRightsConfig, testStockRightsConfig, deleteStockRightsConfig,
        loadUserOpenApiSettings,
        renderDartOpenApiStatus,
        refreshDartOpenApiStatus,
        handleSaveDartApi,
        handleDeleteDartApi,
        handleTestDartApi,
        handleDeleteBrokerApi,
        handleSaveUserOpenApi,
        loadKrxMarketplaceConfig,
        saveKrxMarketplaceConfig,
        testKrxMarketplaceConfig,
        deleteKrxMarketplaceConfig,
      },
    };
  }

  window.WealthUserCredentialsFeatureController = { create };
})();
