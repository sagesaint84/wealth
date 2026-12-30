(() => {
  'use strict';

  function create({ byId, api, busy, toast, setError, safeMessage, sourceLabel, getSystemSnapshot, renderSystem, session }) {
    const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

    function validateTime(value) {
      return timePattern.test(String(value || '').trim());
    }

    function reminderValues(containerId) {
      return [...document.querySelectorAll(`#${containerId} input`)].map((input) => input.value.trim());
    }

    function addReminderRow(value = '', containerId = 'settingsReminderTimes', label = '공모주 청약 알림 시간') {
      const row = document.createElement('div');
      row.className = 'settings-reminder-row';
      const input = document.createElement('input');
      input.type = 'text';
      input.inputMode = 'numeric';
      input.placeholder = 'HH:MM';
      input.value = value;
      input.setAttribute('aria-label', label);
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'button secondary compact';
      remove.textContent = '삭제';
      remove.addEventListener('click', () => {
        const list = byId(containerId);
        if (list.children.length <= 1) {
          setError('settingsAutomationError', '최소 1개의 알림 시간이 필요합니다.');
          return;
        }
        row.remove();
      });
      row.append(input, remove);
      byId(containerId).append(row);
      return input;
    }

    function renderAutomationOwner(data) {
      const section = byId('settingsAutomationOwnerSection');
      if (!section) return;
      section.hidden = !data.can_manage;
      const nameEl = byId('settingsAutomationOwnerName');
      const sourceEl = byId('settingsAutomationOwnerSource');
      if (nameEl) nameEl.textContent = data.automation_owner || '미설정';
      if (sourceEl) sourceEl.textContent = sourceLabel(Boolean(data.automation_owner), data.automation_owner_source);
      const setBtn = byId('settingsSetAutomationOwner');
      const clearBtn = byId('settingsClearAutomationOwner');
      if (setBtn) setBtn.disabled = !data.can_manage || data.automation_owner === data.current_username;
      if (clearBtn) clearBtn.disabled = !data.can_manage || (!data.automation_owner && data.automation_owner_source !== 'environment');
    }

    let automationStatusSnapshot;
    const templates = window.WealthNotificationTemplates.create(byId('settingsNotificationTemplates'));
    const messageTypes=['daily_close','ipo','dividend','financial_income'];
    const startupDefaults={prices:true,stock_record:true,snapshot:true,focus_refresh:true};

    function renderAutomation(data) {
      automationStatusSnapshot = data.automation._status;
      window.dispatchEvent(new CustomEvent('wealth:automation-settings', {detail: automationStatusSnapshot}));
      const automation = data.automation;
      templates.render(data.template_catalog || {}, automation.notification_templates || {});
      const signals = automation.holding_signals || {};
      byId('technicalWeeklyAlert').checked = signals.weekly_alert === true;
      byId('technicalMonthlyAlert').checked = signals.monthly_alert === true;
      byId('technicalKrTime').value = signals.kr_time || '16:30';
      byId('technicalUsTime').value = signals.us_time || '07:00';
      const {labels, groups} = window.WealthHoldingSignals;
      const groupedKeys = new Set([...groups.indicators, ...groups.patterns, ...groups.divergences]);
      const renderSignal = key =>
        `<div class="settings-task"><span>${labels[key]}</span><div class="settings-management-actions">
          <label><input type="checkbox" id="display-${key}" ${signals.display?.[key] !== false ? 'checked' : ''}> 화면 표시</label>
          <label><input type="checkbox" id="notify-${key}" ${signals.notify?.[key] ? 'checked' : ''}> 알림</label>
        </div></div>`;
      byId('technicalPreferences').innerHTML = [
        ['기본 지표', Object.keys(labels).filter(key => !groupedKeys.has(key))],
        ['추가 지표', groups.indicators], ['차트 패턴', groups.patterns], ['다이버전스', groups.divergences]
      ].map(([title, keys]) => `<details class="settings-management"><summary>${title}</summary>
        ${keys.map(renderSignal).join('')}</details>`).join('');
      const startup=automation.startup_refresh || startupDefaults;
      byId('settingsStartupHoldings').checked = startup.holdings !== false;
      byId('settingsStartupTrades').checked = startup.trades !== false;
      byId('settingsStartupRealized').checked = startup.realized !== false;
      byId('settingsStartupIncome').checked = startup.income !== false;
      byId('settingsStartupPrices').checked=startup.prices;
      byId('settingsStartupStock').checked=startup.stock_record ?? startup.snapshot;
      byId('settingsStartupSnapshot').checked=startup.snapshot;
      byId('settingsStartupFocus').checked=startup.focus_refresh;
      byId('settingsDividendAlerts').checked=automation.dividend_intelligence_alerts?.enabled===true;
      for(const key of messageTypes)for(const part of ['before','after'])
        byId('settingsText-'+key+'-'+part).value=automation.notification_text?.[key]?.[part] || '';
      byId('settingsTimezone').textContent = automation.timezone;
      byId('settingsMorningEnabled').checked = automation.ipo_refresh_morning.enabled;
      byId('settingsMorningTime').value = automation.ipo_refresh_morning.time;
      byId('settingsRemindersEnabled').checked = automation.ipo_reminders.enabled;
      byId('settingsListingRemindersEnabled').checked = automation.ipo_listing_reminders.enabled;
      byId('settingsEveningEnabled').checked = automation.ipo_refresh_evening.enabled;
      byId('settingsEveningTime').value = automation.ipo_refresh_evening.time;
      byId('settingsDailyCloseEnabled').checked = automation.daily_close.enabled;
      byId('settingsDailyCloseTime').value = automation.daily_close.time;
      byId('settingsReminderTimes').replaceChildren();
      byId('settingsListingReminderTimes').replaceChildren();
      automation.ipo_reminders.times.forEach((value) => addReminderRow(value));
      automation.ipo_listing_reminders.times.forEach((value) => addReminderRow(value, 'settingsListingReminderTimes', '공모주 상장일 알림 시간'));
    }

    async function saveAutomation() {
      const owner = session.capture();
      if (!session.isCurrent(owner)) return;
      const button = byId('settingsSaveAutomation');
      setError('settingsAutomationError');
      try {
        const times = reminderValues('settingsReminderTimes');
        const listingTimes = reminderValues('settingsListingReminderTimes');
        const named = [
          ['IPO 오전 갱신', byId('settingsMorningTime').value],
          ['IPO 장후 갱신', byId('settingsEveningTime').value],
          ['일일 마감', byId('settingsDailyCloseTime').value],
        ];
        if (named.some(([, value]) => !validateTime(value)) || times.some((value) => !validateTime(value)) || listingTimes.some((value) => !validateTime(value))) throw new Error('시간은 HH:MM 형식이어야 합니다.');
        if (!times.length || !listingTimes.length) throw new Error('최소 1개의 알림 시간이 필요합니다.');
        if (new Set(times).size !== times.length || new Set(listingTimes).size !== listingTimes.length) throw new Error('알림 시간을 중복해서 입력할 수 없습니다.');
        const automation = {
          timezone: 'Asia/Seoul',
          holding_signals: {
            weekly_alert: byId('technicalWeeklyAlert').checked,
            monthly_alert: byId('technicalMonthlyAlert').checked,
            kr_time: byId('technicalKrTime').value, us_time: byId('technicalUsTime').value,
            display: Object.fromEntries(Object.keys(window.WealthHoldingSignals.labels).map(key => [key, byId('display-'+key).checked])),
            notify: Object.fromEntries(Object.keys(window.WealthHoldingSignals.labels).map(key => [key, byId('notify-'+key).checked])),
          },
          startup_refresh:{
            holdings: byId('settingsStartupHoldings').checked,
            trades: byId('settingsStartupTrades').checked,
            realized: byId('settingsStartupRealized').checked,
            income: byId('settingsStartupIncome').checked,
            prices:byId('settingsStartupPrices').checked,stock_record:byId('settingsStartupStock').checked,snapshot:byId('settingsStartupSnapshot').checked,
            focus_refresh:byId('settingsStartupFocus').checked},
          dividend_intelligence_alerts:{enabled:byId('settingsDividendAlerts').checked},
          ...(Object.keys(templates.values()).length ? {notification_templates:templates.values()} : {}),
          notification_text:Object.fromEntries(messageTypes.map(key=>[key,Object.fromEntries(
            ['before','after'].map(part=>[part,byId('settingsText-'+key+'-'+part).value.trim()]))])),
          ipo_refresh_morning: {enabled: byId('settingsMorningEnabled').checked, time: named[0][1].trim()},
          ipo_reminders: {enabled: byId('settingsRemindersEnabled').checked, times: [...times].sort()},
          ipo_listing_reminders: {enabled: byId('settingsListingRemindersEnabled').checked, times: [...listingTimes].sort()},
          ipo_refresh_evening: {enabled: byId('settingsEveningEnabled').checked, time: named[1][1].trim()},
          daily_close: {enabled: byId('settingsDailyCloseEnabled').checked, time: named[2][1].trim()},
        };
        busy(button, true);
        const result = await api('/api/settings/automation', {method: 'PATCH', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({automation})});
        if (!session.isCurrent(owner)) return;
        renderAutomation(result);
        window.dispatchEvent(new CustomEvent('wealth:signal-preferences', {detail: automation.holding_signals.display}));
        window.dispatchEvent(new CustomEvent('wealth:startup-preferences',{detail:result.automation.startup_refresh}));
        toast('자동화 설정을 저장했습니다.');
      } catch (error) {
        if (!session.isCurrent(owner)) return;
        const message = safeMessage(error, '설정을 저장하지 못했습니다. 잠시 후 다시 시도해주세요.');
        setError('settingsAutomationError', message);
        toast(message, true);
      } finally {
        if (session.isCurrent(owner)) {
          busy(button, false);
        }
      }
    }

    async function setAutomationOwner() {
      const owner = session.capture();
      if (!session.isCurrent(owner)) return;
      const button = byId('settingsSetAutomationOwner');
      setError('settingsAutomationError');
      try {
        busy(button, true);
        const result = await api('/api/settings/system', {
          method: 'PATCH',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({automation_owner: getSystemSnapshot().current_username})
        });
        if (!session.isCurrent(owner)) return;
        renderSystem(result);
        toast('전역 자동화 실행 사용자를 설정했습니다.');
      } catch (error) {
        if (!session.isCurrent(owner)) return;
        const message = safeMessage(error, '전역 자동화 실행 사용자를 저장하지 못했습니다.');
        setError('settingsAutomationError', message);
        toast(message, true);
      } finally {
        if (session.isCurrent(owner)) {
          busy(button, false);
        }
      }
    }

    async function clearAutomationOwner() {
      const owner = session.capture();
      if (!session.isCurrent(owner)) return;
      const button = byId('settingsClearAutomationOwner');
      setError('settingsAutomationError');
      if (!window.confirm('전역 자동화 실행 사용자를 해제하시겠습니까?\n환경변수 fallback이 있으면 해당 사용자가 기준이 됩니다.')) return;
      try {
        busy(button, true);
        const result = await api('/api/settings/system', {
          method: 'PATCH',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({automation_owner: null})
        });
        if (!session.isCurrent(owner)) return;
        renderSystem(result);
        toast('전역 자동화 실행 사용자를 해제했습니다.');
      } catch (error) {
        if (!session.isCurrent(owner)) return;
        const message = safeMessage(error, '전역 자동화 실행 사용자를 해제하지 못했습니다.');
        setError('settingsAutomationError', message);
        toast(message, true);
      } finally {
        if (session.isCurrent(owner)) {
          busy(button, false);
        }
      }
    }

    function reset() {
      automationStatusSnapshot = undefined;
      templates.reset();
      byId('settingsReminderTimes')?.replaceChildren();
      byId('settingsListingReminderTimes')?.replaceChildren();
    }

    function bindEvents() {
      byId('settingsSaveAutomation')?.addEventListener('click', saveAutomation);
      byId('settingsSetAutomationOwner')?.addEventListener('click', setAutomationOwner);
      byId('settingsClearAutomationOwner')?.addEventListener('click', clearAutomationOwner);
      byId('settingsAddReminder')?.addEventListener('click', () => addReminderRow('').focus());
      byId('settingsAddListingReminder')?.addEventListener('click', () => addReminderRow('', 'settingsListingReminderTimes', '공모주 상장일 알림 시간').focus());
    }

    return Object.freeze({
      validateTime, renderAutomation, renderAutomationOwner,
      getAutomationStatus: () => session.capture() ? automationStatusSnapshot : undefined,
      reset,
      bindEvents,
    });
  }

  window.WealthSettingsAutomation = Object.freeze({ create });
})();
