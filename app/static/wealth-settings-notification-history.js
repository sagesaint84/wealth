(() => {
  'use strict';

  function create({ byId, api, busy, toast, setError, safeMessage, session }) {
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
      }, {signal:eventController.signal});
    }
    let eventController = null;
    let notificationHistorySnapshot = null;

    const unavailableHistory = () => ({events: [], count: 0, retention: 100, unavailable: true});

    function fetchNotificationHistory() {
      return api('/api/settings/notifications/history?limit=20');
    }

    function loadInitialHistory() {
      return fetchNotificationHistory().catch(unavailableHistory);
    }

    const notificationEventLabels = {
      ipo_alert: 'IPO 알림',
      daily_close_summary: '일일 마감 요약',
      toss_wts_session_invalid: 'Toss WTS 세션 이상',
      toss_wts_extension_requested: 'Toss WTS 세션 연장 요청',
      toss_wts_extension_failed: 'Toss WTS 세션 연장 실패',
      toss_wts_extension_succeeded: 'Toss WTS 세션 연장 성공',
      toss_wts_post_verify_failed: 'Toss WTS 연장 후 확인 실패',
      integration_test: '연결 테스트',
    };
    const notificationStatusLabels = {
      sent: '성공',
      partial: '일부 성공',
      failed: '실패',
      disabled: '사용 안 함',
      unconfigured: '미설정',
      skipped: '건너뜀',
    };
    const providerLabels = {
      telegram: 'Telegram',
      discord: 'Discord',
      kakao: 'Kakao',
    };

    function formatNotificationHistoryTime(value) {
      return window.WealthDateHelper.formatKstTimestamp(value, { invalid: '시각 확인 불가', includeYear: true });
    }

    function renderNotificationHistory(data) {
      notificationHistorySnapshot = data || {events: [], count: 0, retention: 100};
      const list = byId('settingsNotificationHistoryList');
      const summary = byId('settingsNotificationHistorySummary');
      const clear = byId('settingsNotificationHistoryClear');
      if (!list || !summary) return;

      list.replaceChildren();
      if (data && data.unavailable) {
        summary.textContent = '최근 알림 이력을 불러오지 못했습니다.';
        setError('settingsNotificationHistoryError', '알림 이력은 현재 확인할 수 없습니다. 다른 설정과 실제 알림 전송에는 영향을 주지 않습니다.');
        if (clear) clear.disabled = true;
        return;
      }

      setError('settingsNotificationHistoryError');
      const events = Array.isArray(data && data.events) ? data.events : [];
      const count = Number.isInteger(data && data.count) ? data.count : events.length;
      const retention = Number.isInteger(data && data.retention) ? data.retention : 100;
      const { formatRecordCount } = window.WealthFormat;
      summary.textContent = `저장 ${formatRecordCount(count)} · 최근 ${formatRecordCount(events.length)} 표시 · 최대 ${formatRecordCount(retention)} 보관`;
      if (clear) clear.disabled = count === 0;

      if (!events.length) {
        const empty = document.createElement('div');
        empty.className = 'settings-history-empty';
        empty.textContent = '아직 기록된 알림 전송 이력이 없습니다.';
        list.append(empty);
        return;
      }

      for (const item of events) {
        const card = document.createElement('div');
        card.className = 'settings-history-item';

        const head = document.createElement('div');
        head.className = 'settings-history-head';
        const main = document.createElement('div');
        main.className = 'settings-history-main';
        const title = document.createElement('strong');
        title.textContent = notificationEventLabels[item.event_type] || item.event_type || '알림';
        const meta = document.createElement('span');
        const trace = item.event_key_fingerprint ? ' · 추적 ' + item.event_key_fingerprint : '';
        meta.textContent = formatNotificationHistoryTime(item.created_at) + trace;
        main.append(title, meta);

        const badge = document.createElement('span');
        const status = notificationStatusLabels[item.status] ? item.status : 'failed';
        badge.className = 'settings-history-badge ' + status;
        badge.textContent = notificationStatusLabels[status];
        head.append(main, badge);
        card.append(head);

        const providerRow = document.createElement('div');
        providerRow.className = 'settings-history-providers';
        const providers = item.providers && typeof item.providers === 'object' ? item.providers : {};
        for (const provider of ['telegram', 'discord', 'kakao']) {
          const result = providers[provider];
          if (!result) continue;
          const providerStatus = notificationStatusLabels[result.status] ? result.status : 'failed';
          const pill = document.createElement('span');
          pill.className = 'settings-history-provider ' + providerStatus;
          const error = result.error ? ' · ' + result.error : '';
          pill.textContent = providerLabels[provider] + ' ' + notificationStatusLabels[providerStatus] + error;
          providerRow.append(pill);
        }
        if (providerRow.children.length) card.append(providerRow);
        list.append(card);
      }
    }

    async function reloadNotificationHistory() {
      const owner = session.capture();
      if (!session.isCurrent(owner)) return;
      try {
        const result = await fetchNotificationHistory();
        if (!session.isCurrent(owner)) return;
        renderNotificationHistory(result);
        return result;
      } catch (error) {
        if (!session.isCurrent(owner)) return;
        renderNotificationHistory(unavailableHistory());
        throw error;
      }
    }

    async function clearNotificationHistory() {
      const owner = session.capture();
      if (!session.isCurrent(owner)) return;
      if (!window.confirm('현재 사용자에게 저장된 알림 전송 이력을 모두 비우시겠습니까?')) return;
      const button = byId('settingsNotificationHistoryClear');
      setError('settingsNotificationHistoryError');
      try {
        busy(button, true);
        const result = await api('/api/settings/notifications/history', {method: 'DELETE'});
        if (!session.isCurrent(owner)) return;
        await reloadNotificationHistory();
        if (!session.isCurrent(owner)) return;
        toast('알림 전송 이력 ' + (result.deleted_count || 0) + '건을 비웠습니다.');
      } catch (error) {
        if (!session.isCurrent(owner)) return;
        const message = safeMessage(error, '알림 전송 이력을 비우지 못했습니다.');
        setError('settingsNotificationHistoryError', message);
        toast(message, true);
      } finally {
        if (session.isCurrent(owner)) {
          busy(button, false);
          if ((notificationHistorySnapshot?.count || 0) === 0) button.disabled = true;
        }
      }
    }

    function reset() {
      notificationHistorySnapshot = null;
      byId('settingsNotificationHistoryList')?.replaceChildren();
    }

    function bindEvents() {
      eventController?.abort();
      eventController = new AbortController();
      initializeNotificationHistoryVisibility();
      byId('settingsNotificationHistoryRefresh')?.addEventListener('click', () => reloadNotificationHistory().catch(() => {}), {signal:eventController.signal});
      byId('settingsNotificationHistoryClear')?.addEventListener('click', clearNotificationHistory, {signal:eventController.signal});
    }

    return Object.freeze({
      loadInitialHistory, renderNotificationHistory, reloadNotificationHistory, reset, bindEvents,
    });
  }

  window.WealthSettingsNotificationHistory = Object.freeze({ create });
})();
