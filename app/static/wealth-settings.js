((requestApi) => {
  'use strict';

  const byId = (id) => document.getElementById(id);
  const session = window.WealthAuthSession;
  const api = (url, options) => {
    const owner = session.capture();
    if (!owner) return Promise.reject(new Error('로그인이 필요합니다.'));
    return requestApi(url, { ...options, signal: owner.signal });
  };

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
    element.textContent = (configured ? '•••••••• · ' : '') + sourceLabel(configured, source);
    const input = element.closest('.settings-secret-card')?.querySelector('input[type="password"]');
    if (input) input.placeholder = configured ? '•••••••• · 변경할 때만 새 값 입력' : '새 값 입력';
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
  const systemSettings = window.WealthSettingsSystem.create({
    byId, api, busy, toast, setError, safeMessage, sourceLabel, session,
    onRender(data) {
      automationSettings.renderAutomationOwner(data);
      telegramSettings.updateManagementButtons();
    },
  });
  const automationSettings = window.WealthSettingsAutomation.create({
    byId, api, busy, toast, setError, safeMessage, session, sourceLabel,
    getSystemSnapshot: systemSettings.getSnapshot,
    renderSystem: systemSettings.render,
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

  async function testNotificationChannel({
    buttonId, errorId, endpoint, successMessage, errorFallback, loadingLabel, afterSuccess, restore,
  }) {
    const owner = session.capture();
    if (!session.isCurrent(owner)) return;
    const button = byId(buttonId);
    setError(errorId);
    try {
      if (loadingLabel === undefined) {
        busy(button, true);
      } else {
        button.dataset.label ??= button.textContent;
        button.disabled = true;
        button.textContent = loadingLabel;
      }
      await api(endpoint, {method: 'POST'});
      if (!session.isCurrent(owner)) return;
      toast(successMessage);
      if (afterSuccess) await afterSuccess();
    } catch (error) {
      if (!session.isCurrent(owner)) return;
      const message = safeMessage(error, errorFallback);
      setError(errorId, message);
      toast(message, true);
    } finally {
      if (session.isCurrent(owner)) {
        if (loadingLabel === undefined) busy(button, false);
        else button.textContent = button.dataset.label;
        restore();
        await notificationHistory.reloadNotificationHistory().catch(() => {});
      }
    }
  }

  const channelDependencies = {
    byId, api, busy, toast, setError, safeMessage, session, setStatus, reloadSettings, bindSecretClear,
    reloadNotificationHistory: notificationHistory.reloadNotificationHistory,
    testNotificationChannel,
  };
  const telegramSettings = window.WealthSettingsTelegram.create({
    ...channelDependencies, parseOptionalId, getSystemSnapshot: systemSettings.getSnapshot,
  });
  const discordSettings = window.WealthSettingsDiscord.create(channelDependencies);
  const kakaoSettings = window.WealthSettingsKakao.create(channelDependencies);
  const tossSessionSettings = window.WealthSettingsTossSession.create({
    byId, api, busy, toast, setError, safeMessage, session,
  });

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
    systemSettings.render(system);
    discordSettings.render(discord);
    kakaoSettings.render(kakao);
    notificationHistory.renderNotificationHistory(history);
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
    systemSettings.reset();
    tossSessionSettings.reset();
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
    if (name === 'design') return;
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
            window.loadStockRightsConfig(),
            api('/api/settings/toss-wts').then(data => {
              if (session.isCurrent(owner)) tossSessionSettings.render(data.toss_wts);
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

  function requestedSettingsTab() {
    const hash = location.hash.slice(1);
    const name = hash.startsWith('settings/') ? hash.slice('settings/'.length) : 'api';
    return name === 'account' ? 'api' : name;
  }

  function selectSettingsTab(name, focus = false, updateHash = true) {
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
    if (updateHash && (location.hash === '#settings' || location.hash.startsWith('#settings/'))) {
      const hash = name === 'api' ? '#settings' : '#settings/' + name;
      if (location.hash !== hash) history.replaceState(null, '', hash);
    }
    void loadPanel(name);
    window.dispatchEvent(new CustomEvent('wealth:settings-tab', {detail: {name}}));
  }

  function onSettingsView() {
    const visible = currentUserProfile?.username !== 'admin' && document.querySelector('.wealth-workspace')?.dataset.activeView === 'settings';
    if (visible && !inSettings) {
      loadedPanels.clear();
    }
    if (visible) {
      if (location.hash === '#settings/account') history.replaceState(null, '', '#settings');
      const requested = requestedSettingsTab();
      const tab = [...document.querySelectorAll('[data-settings-tab]')]
        .find(item => item.dataset.settingsTab === requested && !item.hidden);
      const name = tab?.dataset.settingsTab || 'api';
      const selected = document.querySelector('[data-settings-tab][aria-selected="true"]')?.dataset.settingsTab;
      if (selected !== name || !inSettings) selectSettingsTab(name, false, false);
    }
    inSettings = visible;
  }

  document.addEventListener('DOMContentLoaded', () => {
    rememberPanelDefaults();
    telegramSettings.bindEvents();
    discordSettings.bindEvents();
    kakaoSettings.bindEvents();
    automationSettings.bindEvents();
    tossSessionSettings.bindEvents();
    systemSettings.bindEvents();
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
    // The system tab becomes available after the account role is loaded.
    const systemTab = byId('settingsSystemTab');
    if (systemTab) new MutationObserver(() => onSettingsView()).observe(systemTab, {attributes:true, attributeFilter:['hidden']});
    window.addEventListener('hashchange', onSettingsView);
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
