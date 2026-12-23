(() => {
  const link = document.getElementById('tossWtsAutoLink');
  const unlink = document.getElementById('tossWtsAutoUnlink');
  const status = document.getElementById('tossWtsAutoStatus');
  if (!link || !unlink || !status) return;
  const endpoint = '/api/toss-wts/auto-import-link';
  async function refresh() {
    try {
      const response = await fetch(endpoint, {cache: 'no-store'});
      if (!response.ok) return;
      const data = await response.json();
      const connection = data.enabled ? '자동 저장 연결됨' : data.needs_relink ? 'WTS 세션 변경 · 다시 연결하세요' : '자동 저장 연결 안 됨';
      const last = data.last_scheduled;
      const labels = {SUCCESS:'완료', FAILED:'실패 또는 검토 필요', RUNNING:'실행 중', UNKNOWN:'상태 확인 필요', UNAVAILABLE:'기록 조회 실패'};
      const counts = last?.counts;
      const detail = last ? ' · 최근 예약 ' + (last.at ? new Date(last.at).toLocaleString('ko-KR', {timeZone:'Asia/Seoul'}) + ' ' : '') +
        (labels[last.status] || '상태 확인 필요') + (counts ? ' · 실현 ' + (counts.pnl ?? 0) + '건 · 배당·이자 ' + (counts.income ?? 0) + '건' : '') : '';
      status.textContent = connection + detail;
    } catch { status.textContent = '자동 저장 상태 확인 실패'; }
  }
  async function update(body) {
    link.disabled = unlink.disabled = true;
    try {
      const response = await fetch(endpoint, {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body)});
      if (!response.ok) throw new Error('자동 저장 연결 실패 · WTS 상태와 계좌를 확인하세요');
      await refresh();
      return true;
    } catch (error) { status.textContent = error.message; return false; }
    finally { link.disabled = unlink.disabled = false; }
  }
  async function connectAccount(accountId, name) {
    if (!accountId) { status.textContent = '토스 계좌를 먼저 선택하세요'; return false; }
    if (!confirm('WTS의 실현손익과 배당·이자 전체가 선택한 단일 계좌에 속함을 확인합니다.\n' + name + '\n자동 저장을 연결할까요?')) return false;
    return update({enabled:true, account_id:accountId, confirm_single_account:true});
  }
  window.WealthTossWtsAutoLink = {connectAccount};
  link.addEventListener('click', () => {
    const select = document.getElementById('wtsDestinationAccount');
    void connectAccount(select?.value, select?.selectedOptions[0]?.textContent || '');
  });
  unlink.addEventListener('click', () => void update({enabled:false}));
  window.addEventListener('wealth:auth-session', () => void refresh());
  void refresh();
})();
