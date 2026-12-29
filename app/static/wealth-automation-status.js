(() => {
  'use strict';

  const HEALTH = {
    success: ['정상', 'success'],
    partial: ['부분 성공', 'partial'],
    failed: ['실패', 'failed'],
    running: ['실행 중', 'running'],
    stale: ['멈춤 의심', 'failed'],
    missed: ['실행 누락', 'failed'],
    never_run: ['실행 이력 없음', 'neutral'],
    disabled: ['사용 안 함', 'neutral'],
    unconfigured: ['미설정', 'neutral'],
    unknown: ['확인 필요', 'neutral'],
  };

  const DETAIL_LABELS = {
    pnl: '손익', income: '배당·이자', review: '검토',
    created_count: '생성', skipped_count: '건너뜀',
    total_ipos: 'IPO 수',
    notifications_sent_count: '전송',
    eligible_ipos: '대상 IPO',
    all_applied_count: '전체 신청',
    notification_status: '알림',
    notification_dispatch_status: '채널 결과',
    stock_record_saved: '주식 기록',
    net_record_saved: '순자산 기록',
    action: '세션 작업',
    active: '세션 활성',
    valid: '세션 유효',
    hours_remaining: '남은 시간',
    extension_attempted: '연장 시도',
    extension_succeeded: '연장 성공',
  };

  const byId = (id) => document.getElementById(id);

  async function getJson(path) {
    const signal = window.WealthAuthSession.capture()?.signal;
    const response = await fetch(path, {
      method: 'GET',
      credentials: 'same-origin',
      signal,
      headers: {'Accept': 'application/json'},
    });
    if (!response.ok) throw new Error('AUTOMATION_STATUS_REQUEST_FAILED');
    return response.json();
  }

  function addStyles() {
    if (byId('wealthAutomationStatusStyles')) return;
    const style = document.createElement('style');
    style.id = 'wealthAutomationStatusStyles';
    style.textContent = `
      .automation-status-panel{margin-top:14px;padding:13px;border:1px solid #2a3859;border-radius:9px;background:#0a1226}
      .automation-status-head{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;flex-wrap:wrap}
      .automation-status-head h4{margin:0;font-size:calc(13px * var(--wealth-font-scale,1))}.automation-status-head p{margin:4px 0 0;color:#91a0c1;font-size:calc(11px * var(--wealth-font-scale,1));line-height:1.5}
      .automation-status-summary{display:flex;gap:6px;flex-wrap:wrap;margin:10px 0}
      .automation-status-summary span,.automation-status-badge{display:inline-flex;align-items:center;border:1px solid #334155;border-radius:999px;padding:3px 7px;font-size:calc(10.5px * var(--wealth-font-scale,1));color:#cbd5e1;background:#111b31}
      .automation-status-badge.success{border-color:#166534;color:#86efac}.automation-status-badge.failed{border-color:#9f1239;color:#fda4af}.automation-status-badge.running{border-color:#1d4ed8;color:#93c5fd}
      .automation-status-group-title{grid-column:1/-1;color:inherit;font-weight:700;font-size:calc(12px * var(--wealth-font-scale,1));margin-top:8px}
      .automation-status-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
      .automation-status-card{display:grid;gap:7px;padding:10px;border:1px solid #263558;border-radius:8px;background:#081022;min-width:0}
      .automation-status-card-head{display:flex;align-items:flex-start;justify-content:space-between;gap:8px}.automation-status-card-title{font-size:calc(11.5px * var(--wealth-font-scale,1));font-weight:700;color:#e2e8f0;min-width:0}
      .automation-status-meta{display:grid;gap:3px;font-size:calc(10.5px * var(--wealth-font-scale,1));color:#94a3b8}.automation-status-meta-row{display:flex;justify-content:space-between;gap:10px}.automation-status-meta-row strong{font-weight:500;color:#cbd5e1;text-align:right;overflow-wrap:anywhere}
      .automation-status-details{display:flex;gap:5px;flex-wrap:wrap}.automation-status-detail{font-size:calc(10px * var(--wealth-font-scale,1));padding:2px 5px;border-radius:5px;background:#111b31;color:#94a3b8}
      .automation-status-error{font-size:calc(10px * var(--wealth-font-scale,1));color:#fda4af;overflow-wrap:anywhere}
      .automation-status-recent{margin-top:10px;border-top:1px solid #263558;padding-top:9px}.automation-status-recent summary{cursor:pointer;font-size:calc(11px * var(--wealth-font-scale,1));color:#cbd5e1;font-weight:600}
      .automation-status-recent-list{display:grid;gap:5px;margin-top:7px}.automation-status-recent-item{display:flex;align-items:flex-start;justify-content:space-between;gap:8px;padding:6px 7px;border-radius:6px;background:#111b31;font-size:calc(10.5px * var(--wealth-font-scale,1))}.automation-status-recent-main{display:grid;gap:2px;min-width:0}.automation-status-recent-main strong{font-size:calc(10.5px * var(--wealth-font-scale,1));color:#cbd5e1}.automation-status-recent-main span{color:#94a3b8}
      .automation-status-empty{padding:12px;border:1px dashed #31415f;border-radius:7px;text-align:center;color:#94a3b8;font-size:calc(11px * var(--wealth-font-scale,1))}
      [data-theme="white"] .automation-status-panel,[data-theme="white"] .automation-status-card{background:#f8fafc}[data-theme="white"] .automation-status-card-title{color:#1e293b}[data-theme="white"] .automation-status-meta-row strong{color:#334155}[data-theme="white"] .automation-status-summary span,[data-theme="white"] .automation-status-badge,[data-theme="white"] .automation-status-detail,[data-theme="white"] .automation-status-recent-item{background:#eef2f7;color:#475569}
      @media(max-width:620px){.automation-status-grid{grid-template-columns:1fr}.automation-status-head .button{width:auto}.automation-status-meta-row{align-items:flex-start}}
    `;
    document.head.append(style);
  }

  function getPanel() {
    return byId('settingsAutomationStatusPanel');
  }

  function formatTime(value) {
    if (!value) return '없음';
    return window.WealthDateHelper.formatKstTimestamp(value, { invalid: '확인 불가' });
  }

  function formatDuration(value) {
    const seconds = Number(value);
    if (!Number.isFinite(seconds)) return null;
    if (seconds < 60) return seconds.toFixed(seconds < 10 ? 1 : 0) + '초';
    return (seconds / 60).toFixed(1) + '분';
  }

  function formatDetail(key, value) {
    if (typeof value === 'boolean') return value ? '예' : '아니오';
    if (key === 'hours_remaining' && Number.isFinite(Number(value))) return Number(value).toFixed(1) + '시간';
    if (value === null || value === undefined || value === '') return '없음';
    return String(value);
  }

  const healthInfo = (value) => HEALTH[value] || HEALTH.unknown;

  function makeBadge(health) {
    const info = healthInfo(health);
    const badge = document.createElement('span');
    badge.className = 'automation-status-badge ' + info[1];
    badge.textContent = info[0];
    return badge;
  }

  function addMeta(container, label, value) {
    const row = document.createElement('div');
    row.className = 'automation-status-meta-row';
    const left = document.createElement('span');
    left.textContent = label;
    const right = document.createElement('strong');
    right.textContent = value;
    row.append(left, right);
    container.append(row);
  }

  function renderJob(job) {
    const card = document.createElement('div');
    card.className = 'automation-status-card';
    const head = document.createElement('div');
    head.className = 'automation-status-card-head';
    const title = document.createElement('div');
    title.className = 'automation-status-card-title';
    title.textContent = job.label || job.job || '자동화';
    if (job.kind === 'event') {
      const badge = document.createElement('span');
      badge.className = 'automation-status-badge';
      badge.textContent = job.enabled ? '조건부 켜짐' : '사용 안 함';
      head.append(title, badge);
    } else head.append(title, makeBadge(job.health));
    card.append(head);

    if (job.description) {
      const description = document.createElement('div');
      description.className = 'automation-status-meta';
      description.textContent = job.description;
      card.append(description);
    }
    const meta = document.createElement('div');
    meta.className = 'automation-status-meta';
    if (job.control) addMeta(meta, '관리 위치', job.control);
    if (job.kind === 'event') {
      addMeta(meta, '실행 방식', '이벤트 발생 시');
      card.append(meta);
      return card;
    }
    const schedule = Array.isArray(job.schedules) && job.schedules.length ? job.schedules.join(', ') : '없음';
    addMeta(meta, '설정 시간', schedule);
    addMeta(meta, '마지막 결과', job.last_execution ? formatTime(job.last_execution.completed_at || job.last_execution.last_attempt_at) : '실행 이력 없음');
    addMeta(meta, '다음 예정', job.next_run_at ? formatTime(job.next_run_at) : '없음');
    if (job.last_execution) {
      const duration = formatDuration(job.last_execution.duration_seconds);
      if (duration) addMeta(meta, '소요 시간', duration);
      addMeta(meta, '시도 횟수', String(job.last_execution.attempt_count || 0));
    }
    card.append(meta);

    const details = job.last_execution && job.last_execution.details;
    if (details && typeof details === 'object') {
      const detailRow = document.createElement('div');
      detailRow.className = 'automation-status-details';
      for (const [key, value] of Object.entries(details)) {
        if (!(key in DETAIL_LABELS)) continue;
        const item = document.createElement('span');
        item.className = 'automation-status-detail';
        item.textContent = DETAIL_LABELS[key] + ' ' + formatDetail(key, value);
        detailRow.append(item);
      }
      if (detailRow.children.length) card.append(detailRow);
    }

    const errorCode = job.last_execution && job.last_execution.error_code;
    if (errorCode) {
      const error = document.createElement('div');
      error.className = 'automation-status-error';
      error.textContent = '오류 코드 · ' + errorCode;
      card.append(error);
    } else if (job.reason) {
      const reason = document.createElement('div');
      reason.className = 'automation-status-error';
      reason.textContent = '상태 코드 · ' + job.reason;
      card.append(reason);
    }
    return card;
  }

  function renderRecent(items) {
    const list = byId('settingsAutomationStatusRecent');
    if (!list) return;
    list.replaceChildren();
    const records = Array.isArray(items) ? items.slice(0, 10) : [];
    if (!records.length) {
      const empty = document.createElement('div');
      empty.className = 'automation-status-empty';
      empty.textContent = '아직 기록된 자동화 실행이 없습니다.';
      list.append(empty);
      return;
    }
    for (const item of records) {
      const row = document.createElement('div');
      row.className = 'automation-status-recent-item';
      const main = document.createElement('div');
      main.className = 'automation-status-recent-main';
      const title = document.createElement('strong');
      title.textContent = item.label || item.job || '자동화';
      const meta = document.createElement('span');
      const duration = formatDuration(item.duration_seconds);
      meta.textContent = formatTime(item.completed_at || item.last_attempt_at || item.scheduled_at) + (duration ? ' · ' + duration : '') + ' · 시도 ' + String(item.attempt_count || 0) + '회';
      main.append(title, meta);
      let health = item.status === 'SUCCESS' ? 'success' : item.status === 'RUNNING' ? 'running' : item.status === 'FAILED' ? 'failed' : 'unknown';
      if (health === 'success' && (item.job === 'ipo_refresh_morning' || item.job === 'ipo_refresh_evening')) {
        if (item.details?.status === 'partial') health = 'partial';
        if (item.details?.status === 'preserved') health = 'failed';
      }
      row.append(main, makeBadge(health));
      list.append(row);
    }
  }

  function renderStatus(status) {
    getPanel();
    const summary = byId('settingsAutomationStatusSummary');
    const grid = byId('settingsAutomationStatusGrid');
    const error = byId('settingsAutomationStatusError');
    if (!summary || !grid || !error) return;
    error.hidden = true;
    error.textContent = '';
    summary.replaceChildren();
    grid.replaceChildren();

    if (!status || status.unavailable) {
      const empty = document.createElement('div');
      empty.className = 'automation-status-empty';
      empty.textContent = '자동화 실행 상태를 확인할 수 없습니다.';
      grid.append(empty);
      error.textContent = '상태 코드 · ' + (status && status.code ? status.code : 'AUTOMATION_STATUS_UNAVAILABLE');
      error.hidden = false;
      renderRecent([]);
      return;
    }

    const counts = status.counts || {};
    for (const text of [
      '기본 예약 사용 ' + String(counts.enabled || 0),
      '정상 ' + String(counts.success || 0),
      '주의 ' + String(counts.warning || 0),
      '실행 중 ' + String(counts.running || 0),
    ]) {
      const item = document.createElement('span');
      item.textContent = text;
      summary.append(item);
    }
    const jobs = Array.isArray(status.jobs) ? status.jobs : [];
    const groups = [
      ['시장 데이터', ['ipo_refresh_morning', 'ipo_refresh_evening']],
      ['보유종목 기술적 신호', ['holding_signals_kr', 'holding_signals_us']],
      ['공모주 알림', ['ipo_reminder', 'ipo_listing_reminder']],
      ['계좌 및 자산 기록', ['daily_close']],
      ['연결 상태 관리', ['toss_session_maintenance']],
    ];
    function groupTitle(label) {
      const heading = document.createElement('div');
      heading.className = 'automation-status-group-title';
      heading.textContent = label;
      grid.append(heading);
    }
    for (const [label, keys] of groups) {
      const members = jobs.filter(job => keys.includes(job.job));
      if (members.length) { groupTitle(label); members.forEach(job => grid.append(renderJob(job))); }
    }
    const known = groups.flatMap(([, keys]) => keys);
    jobs.filter(job => !known.includes(job.job)).forEach(job => grid.append(renderJob(job)));
    const inventory = Array.isArray(status.inventory) ? status.inventory : [];
    const inventoryGroups = [
      ['계좌 및 자산 기록 · 연동', ['account_pre_sync', 'savings_auto_contribution']],
      ['거래내역 수집', ['journal_kr', 'journal_us', 'toss_wts_auto_import']],
      ['배당·세금 알림', ['dividend_financial_alerts']],
    ];
    for (const [label, keys] of inventoryGroups) {
      const members = inventory.filter(job => keys.includes(job.job));
      if (members.length) { groupTitle(label); members.forEach(job => grid.append(renderJob(job))); }
    }
    const inventoryKeys = inventoryGroups.flatMap(([, keys]) => keys);
    inventory.filter(job => !inventoryKeys.includes(job.job)).forEach(job => grid.append(renderJob(job)));
    if (!jobs.length && !inventory.length) {
      const empty = document.createElement('div');
      empty.className = 'automation-status-empty';
      empty.textContent = '표시할 자동화 작업이 없습니다.';
      grid.append(empty);
    }
    renderRecent(status.recent);
  }

  async function refreshStatus(showError) {
    const session = window.WealthAuthSession;
    const owner = session?.capture();
    if (!session?.isCurrent(owner)) return;
    const panel = getPanel();
    if (!panel) return;
    const button = byId('settingsAutomationStatusRefresh');
    const error = byId('settingsAutomationStatusError');
    if (button) button.disabled = true;
    try {
      const result = await getJson('/api/settings/automation');
      if (!session.isCurrent(owner)) return;
      renderStatus(result && result.automation && result.automation._status);
    } catch (_error) {
      if (!session.isCurrent(owner)) return;
      if (showError && error) {
        error.textContent = '자동화 실행 상태를 새로고침하지 못했습니다.';
        error.hidden = false;
      }
    } finally {
      if (session.isCurrent(owner)) {
        if (button) button.disabled = false;
      }
    }
  }

  function connectSettingsSurface() {
    addStyles();
    byId('settingsAutomationStatusRefresh')?.addEventListener('click', () => refreshStatus(true));
    window.addEventListener('wealth:automation-settings', event => renderStatus(event.detail));
    window.addEventListener('wealth:auth-session', ({ detail }) => {
      if (detail.authenticated) return;
      byId('settingsAutomationStatusSummary')?.replaceChildren();
      byId('settingsAutomationStatusGrid')?.replaceChildren();
      byId('settingsAutomationStatusRecent')?.replaceChildren();
      const refresh = byId('settingsAutomationStatusRefresh');
      if (refresh) refresh.disabled = false;
    });
    const snapshot = window.WealthSettings?.getAutomationStatus();
    if (snapshot !== undefined) renderStatus(snapshot);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', connectSettingsSurface, {once: true});
  } else {
    connectSettingsSurface();
  }

  window.WealthAutomationStatus = {renderStatus, refreshStatus};
})();
