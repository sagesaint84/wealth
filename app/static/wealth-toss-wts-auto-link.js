(() => {
  const status = document.getElementById('tossWtsAutoStatus');
  if (!status) return;
  const incomeStatus = document.createElement('small');
  incomeStatus.className = status.className;
  incomeStatus.setAttribute('role', 'status');
  incomeStatus.setAttribute('aria-live', 'polite');
  document.getElementById('wtsIncomeDestinationAccountDefaultNotice')?.after(incomeStatus);
  function setStatus(message) {
    status.textContent = message;
    incomeStatus.textContent = message;
  }
  const endpoint = '/api/toss-wts/auto-import-link';
  async function refresh() {
    try {
      const response = await fetch(endpoint, {cache: 'no-store'});
      if (!response.ok) return;
      const data = await response.json();
      const connection = data.enabled ? '자동 저장 연결됨' + (data.session_ready ? '' : ' · 갱신 시 WTS 세션 자동 확인') : data.needs_relink ? '연결 계좌 확인 필요 · 계좌를 다시 지정하세요' : '자동 저장 연결 안 됨 · 기본계좌로 지정 후 연결을 확인하세요';
      const last = data.last_scheduled;
      const labels = {SUCCESS:'완료', FAILED:'실패 또는 검토 필요', RUNNING:'실행 중', UNKNOWN:'상태 확인 필요', UNAVAILABLE:'기록 조회 실패'};
      const counts = last?.counts;
      const detail = last ? ' · 최근 예약 ' + (last.at ? new Date(last.at).toLocaleString('ko-KR', {timeZone:'Asia/Seoul'}) + ' ' : '') +
        (labels[last.status] || '상태 확인 필요') + (counts ? ' · 실현 ' + (counts.pnl ?? 0) + '건 · 배당·이자 ' + (counts.income ?? 0) + '건' : '') : '';
      setStatus(connection + detail);
    } catch { setStatus('자동 저장 상태 확인 실패'); }
  }
  async function update(body) {
    try {
      const response = await fetch(endpoint, {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body)});
      if (!response.ok) throw new Error('자동 저장 연결 실패 · WTS 상태와 계좌를 확인하세요');
      await refresh();
      return true;
    } catch (error) { setStatus(error.message); return false; }
  }
  async function connectAccount(accountId, name) {
    if (!accountId) { setStatus('토스 계좌를 먼저 선택하세요'); return false; }
    const approved = await window.WealthDialogShell?.confirm({
      title: '토스 자동 저장 연결',
      message: 'WTS의 실현손익과 배당·이자 전체가 선택한 단일 계좌에 속함을 확인해 주세요.\n' + name + '\n확인하면 이 계좌 연결을 유지하고 갱신 및 예약 실행 때 현재 WTS 환경을 자동 확인합니다.',
      confirmLabel: '연결',
    });
    if (!approved) return false;
    return update({enabled:true, account_id:accountId, confirm_single_account:true});
  }
  async function disconnectAccount(accountId) {
    if (!accountId) return false;
    return update({enabled:false, account_id:accountId});
  }
  window.WealthTossWtsAutoLink = {connectAccount, disconnectAccount};
  window.addEventListener('wealth:auth-session', () => void refresh());
  void refresh();
})();
