(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const stages = {queued:'대기',checking:'사전 검사',pulling:'이미지 다운로드',replacing:'컨테이너 교체',verifying:'서버 검증',succeeded:'완료',failed:'실패',rolling_back:'자동 롤백 중',rolled_back:'이전 이미지 복구 확인',rollback_failed:'자동 복구 실패 · 운영자 확인 필요',interrupted:'재시작으로 중단',cleaning:'선별 이미지 정리'};
  const errors = {UPDATE_PERMISSION_LOOKUP_FAILED:'권한 정보를 확인하지 못했습니다. 연결이 복구되면 다시 확인합니다.',UPDATER_UNAVAILABLE:'호스트 실행기에 연결할 수 없습니다. 기존 서버 연결 상태를 확인해 주세요.',UPDATER_NOT_INSTALLED:'기존 호스트 실행기의 연결 상태를 확인해 주세요.',BUILD_NOT_READY:'최신 main 이미지가 아직 준비되지 않았습니다.',BUILD_NOT_SUCCESSFUL:'최신 main 빌드가 성공하지 않아 설치할 수 없습니다.',BUILD_EVIDENCE_UNAVAILABLE:'빌드 증거에 접근할 수 없습니다. 호스트의 GitHub 읽기 권한을 확인해 주세요.',RELEASE_UNAVAILABLE:'최신 배포 정보를 확인하지 못했습니다. 현재 운영은 유지됩니다.',UPDATE_REAUTH_FAILED:'본인 비밀번호를 다시 확인해 주세요.',UPDATE_APPROVAL_INVALID:'작업 승인이 만료되었거나 이미 사용되었습니다. 실행 상태를 새로고침해 주세요.',UPDATE_CSRF_INVALID:'보안 확인이 만료됐습니다. 실행 상태를 새로고침해 주세요.',UPDATE_ORIGIN_FORBIDDEN:'설정의 공개 주소와 현재 접속 주소가 일치하는지 확인해 주세요.',UPDATE_RATE_LIMIT:'요청이 많습니다. 잠시 후 다시 시도해 주세요.',INSUFFICIENT_SPACE:'안전한 설치에 필요한 디스크 여유가 부족합니다.',RELEASE_CHANGED_RECHECK:'배포본이 변경됐습니다. 업데이트 확인을 다시 눌러 주세요.',UPDATE_LOCKED:'다른 작업이 진행 중이거나 복구 확인이 필요합니다.',USER_CONFIRMATION_REQUIRED:'실제 화면의 정상 동작을 먼저 확인해 주세요.'};
  let snapshot = null, latest = null, preview = null, csrf = '', operationToken = '', pending = false, timer = null, loading = null, reconnect = false;
  let sessionExpired = false, metadataPending = null, grant = null, grantPending = false;
  let grantRequest = null, progressTarget = null;
  let permissionRetry=false, permissionVerified=false;
  const feedbackState=window.WealthUpdateFeedbackState.create();
  const capture = () => window.WealthAuthSession?.capture();
  const isCurrent = owner => !!owner && window.WealthAuthSession.isCurrent(owner);
  function requireCurrent(owner) {
    if (!isCurrent(owner)) throw Error('UPDATE_SESSION_CHANGED');
  }
  const profile = () => typeof currentUserProfile !== 'undefined' ? currentUserProfile : null;
  const consoleAdmin = () => !!capture() && profile()?.username === 'admin' && profile()?.role === 'admin' && !profile()?.must_change_password;
  const allowed = () => !!capture() && profile()?.can_system_update === true && !profile()?.must_change_password;
  const active = () => !document.hidden && !sessionExpired && allowed() && !byId('settingsSystemPanel')?.hidden &&
    (consoleAdmin() ? byId('adminMainPanel')?.style.display !== 'none' : document.querySelector('.wealth-workspace')?.dataset.activeView === 'settings' && byId('userAssetDashboardWrapper')?.style.display !== 'none');
  const text = (id, value) => { if (byId(id)) byId(id).textContent = value ?? '확인 전'; };
  function paintError() {
    const message=feedbackState.value();
    for (const id of ['updateError','updateDialogError']) {
      text(id,message);if(byId(id))byId(id).hidden=!message;
    }
  }
  const error=(message,kind='operation')=>{feedbackState.set(kind,message);paintError();};
  const clearError=kind=>{feedbackState.clear(kind);paintError();};
  const message = code => errors[code] || `작업을 완료하지 못했습니다 (${String(code).replace(/[^A-Z0-9_]/g, '').slice(0,80)}). 현재 상태를 확인해 주세요.`;
  async function api(owner, path, body, authorization = {csrf, operationToken}) {
    requireCurrent(owner);
    const response = await fetch('/api/system-update/' + path, {credentials:'same-origin', cache:'no-store', ...(body ? {method:'POST', headers:{'Content-Type':'application/json','X-Wealth-Update-CSRF':authorization.csrf,'X-Wealth-Update-Approval':authorization.operationToken}, body:JSON.stringify(body)} : {signal:owner.signal})});
    requireCurrent(owner);
    if (response.status === 401) {
      sessionExpired = true; reconnect = false; clearTimeout(timer);
      byId('updateRelogin').hidden = false;
      throw Error('UPDATE_SESSION_REFRESH_REQUIRED');
    }
    const data = await response.json();
    requireCurrent(owner);
    if (!response.ok) {
      const code = data.detail?.code || 'UPDATER_UNAVAILABLE';
      if (response.status === 403 && code === 'SYSTEM_UPDATE_FORBIDDEN') {
        if (profile()) profile().can_system_update = false;
        role();
      }
      throw Error(code);
    }
    return data;
  }
  function list(id, items) {
    const node = byId(id); node.replaceChildren();
    for (const value of items) { const li = document.createElement('li'); li.textContent = value; node.append(li); }
  }
  function render() {
    const authorized = allowed() && permissionVerified && !sessionExpired && !!csrf && !!operationToken;
    byId('updateInstall').disabled = true;
    if (!snapshot) return;
    text('updateVersion', 'v' + snapshot.app_version);
    text('updateCurrentSha', snapshot.current?.sha);
    text('updateCurrentDigest', snapshot.current?.digest);
    const rollbackRow = byId('updateRollbackRow');
    const rollbackAvailable = snapshot.rollback_available === true && !!snapshot.rollback?.digest;
    if (rollbackRow) rollbackRow.hidden = !rollbackAvailable;
    text('updateRollback', rollbackAvailable ? snapshot.rollback.digest : '');
    const progress = byId('updateProgressDialog');
    if (progress?.open) {
      const install = snapshot.jobs?.findLast(j => j.kind === 'install' && j.digest === progressTarget);
      let status = reconnect ? '서버 재연결 대기 중…' : !install ? '설치 요청 확인 중…' :
        stages[install.stage] || install.stage;
      const cleanup = snapshot.jobs?.findLast(j => j.kind === 'auto_cleanup' && j.created_at >= install?.created_at);
      if (install?.stage === 'succeeded' && cleanup) {
        status = ['queued','cleaning'].includes(cleanup.stage) ? '설치 완료 · 이전 이미지 정리 중…' :
          cleanup.stage === 'succeeded' ? '설치 및 이미지 정리 완료' : '설치 완료 · 일부 이미지 정리 실패 또는 보호됨';
      }
      if (install?.error) status += ' · ' + message(install.error);
      if (progressTarget) text('updateProgressStatus',status);
    }
    const busy = pending || snapshot.busy || reconnect || sessionExpired;
    byId('updateCheck').disabled = busy || !snapshot.host_available;
    byId('updateInstall').disabled = !authorized || busy || !snapshot.host_available || !latest?.available || latest.free_bytes < latest.required_bytes;
  }
  function schedule() {
    clearTimeout(timer); timer = null;
    const owner = capture();
    const install = snapshot?.jobs?.findLast(j => j.kind === 'install' && j.digest === progressTarget);
    const awaiting = progressTarget && (!install || ['queued','checking','pulling','replacing','verifying','rolling_back'].includes(install.stage));
    if (active() && (snapshot?.busy || reconnect || awaiting)) {
      timer = setTimeout(() => { if (isCurrent(owner)) void load(); }, 3000);
    }
  }
  async function load() {
    const owner = capture();
    if (!isCurrent(owner) || !active()) return;
    if (loading?.owner === owner) return loading.promise;
    const entry = {owner};
    loading = entry;
    entry.promise = (async()=>{
      try {
        const result = await api(owner, 'status');
        if (!isCurrent(owner)) return;
        snapshot = result; csrf = result.csrf_token; operationToken = result.operation_token;
        reconnect = !snapshot.host_available && !!progressTarget;
        const running = snapshot.jobs?.findLast(j => j.kind === 'install' &&
          ['queued','checking','pulling','replacing','verifying','rolling_back'].includes(j.stage));
        if (running && !progressTarget && !pending) {
          progressTarget = running.digest;
          byId('updateRelease').hidden = true;
          if (!byId('updateProgressDialog').open) byId('updateProgressDialog').showModal();
        }
        clearError('status');
        if (!permissionVerified || permissionRetry) await refreshPermission();
        render();
      } catch (e) {
        if (!isCurrent(owner)) return;
        csrf = ''; operationToken = '';
        if (sessionExpired) error('로그인 상태가 변경되었습니다. 다시 로그인해 주세요.','session');
        else if (allowed()) { reconnect = true; if (progressTarget) text('updateProgressStatus','서버 재연결 대기 중…'); }
      } finally {
        if (isCurrent(owner) && loading === entry) {
          loading = null; render(); schedule();
        }
      }
    })();
    return entry.promise;
  }
  function refreshActivePanel() {
    schedule();
    if (active()) void load();
  }
  function resetSession() {
    snapshot = latest = preview = null;
    feedbackState.reset();permissionRetry=permissionVerified=false;
    csrf = operationToken = '';
    loading = metadataPending = null;
    pending = reconnect = sessionExpired = grantPending = false;
    clearTimeout(timer); timer = null;
    window.WealthDialogShell.close('updateProgressDialog');
    progressTarget = null;
    cancelGrant();
    text('updateVersion','확인 중');
    if (byId('updateRollbackRow')) byId('updateRollbackRow').hidden = true;
    for (const id of ['updateCurrentSha','updateCurrentDigest','updateRollback']) text(id);
    for (const id of ['updateLatestSha','updateLatestDigest','updateChecked','updateSpace',
      'updateProgressStatus','updateDialogError','adminUpdatePermissionMessage']) text(id,'');
    for (const id of ['updateChanges']) list(id,[]);
    for (const id of ['updateRelease','updateRelogin','adminUpdatePermissionRelogin']) byId(id).hidden = true;
    byId('updateCheck').disabled = true;
    byId('adminUpdatePermissionSave').disabled = false;
    byId('updateBuild').removeAttribute('href');
    error('');
    render();
  }
  function role() {
    const panel = byId('settingsSystemPanel');
    if (!panel) return;
    if (consoleAdmin()) {
      byId('settingsSystemTab').hidden = true;
      if (panel.parentElement !== byId('adminSystemUpdateSlot')) byId('adminSystemUpdateSlot').append(panel);
      panel.setAttribute('aria-labelledby','adminSystemTab');
      adminView(location.hash === '#settings');
    } else {
      if (panel.parentElement !== byId('settingsSurface')) {
        byId('settingsSurface').append(panel);
        panel.hidden = byId('settingsSystemTab').getAttribute('aria-selected') !== 'true';
      }
      panel.setAttribute('aria-labelledby','settingsSystemTab');
      byId('settingsSystemTab').hidden = !allowed();
      if (!allowed() && !panel.hidden) window.WealthSettings.selectSettingsTab('api');
    }
    if (!allowed()) {
      latest = null; preview = null; csrf = ''; operationToken = ''; snapshot = null; reconnect = false;
      progressTarget = null;
      window.WealthDialogShell.close('updateProgressDialog');
      clearTimeout(timer);
    }
  }
  function adminView(system) {
    if (!consoleAdmin()) return;
    byId('adminUsersView').hidden = system;
    byId('settingsSystemPanel').hidden = !system;
    for (const [id,on] of [['adminUsersTab',!system],['adminSystemTab',system]]) {
      byId(id).setAttribute('aria-selected',String(on)); byId(id).tabIndex = on ? 0 : -1;
    }
    requestPanelRefresh();
  }
  function requestPanelRefresh() {
    const owner = capture();
    requestAnimationFrame(()=>{ if (isCurrent(owner)) refreshActivePanel(); });
  }
  async function refreshPermission() {
    const owner = capture();
    if (!isCurrent(owner) || !profile() || sessionExpired) return false;
    if (metadataPending?.owner === owner) return metadataPending.promise;
    const entry = {owner};
    metadataPending = entry;
    entry.promise = (async()=>{
      try {
        const response = await fetch('/api/auth/me',{credentials:'same-origin',cache:'no-store',signal:owner.signal});
        if (!isCurrent(owner)) return false;
        if (response.status === 401) {
          sessionExpired = true; reconnect = false; clearTimeout(timer);
          csrf = ''; operationToken = ''; byId('updateRelogin').hidden = false;
          throw Error('UPDATE_SESSION_REFRESH_REQUIRED');
        }
        if (!response.ok) throw Error('UPDATE_PERMISSION_LOOKUP_FAILED');
        const me = await response.json();
        if (!isCurrent(owner)) return false;
        if (me.username !== profile()?.username) {
          sessionExpired = true; reconnect = false; clearTimeout(timer);
          csrf = ''; operationToken = ''; byId('updateRelogin').hidden = false;
          throw Error('UPDATE_SESSION_REFRESH_REQUIRED');
        }
        const recovered=permissionRetry;
        permissionVerified=true;permissionRetry=false;clearError('permission');
        profile().can_system_update = me.can_system_update === true;
        profile().must_change_password = !!me.must_change_password;
        role();
        if (recovered && !loading) requestPanelRefresh();
        return allowed();
      } catch (e) {
        if (!isCurrent(owner)) return false;
        csrf = ''; operationToken = '';
        permissionVerified=false;permissionRetry=!sessionExpired;
        error(sessionExpired ? '로그인 상태가 변경되었습니다. 다시 로그인해 주세요.' : message('UPDATE_PERMISSION_LOOKUP_FAILED'),sessionExpired?'session':'permission');
        if (permissionRetry) { reconnect=true;schedule(); }
        return false;
      } finally {
        if (isCurrent(owner) && metadataPending === entry) {
          metadataPending = null; render();
        }
      }
    })();
    return entry.promise;
  }
  async function permissionApi(owner, path, body, token) {
    requireCurrent(owner);
    const response = await fetch(path,{credentials:'same-origin',cache:'no-store',...(body ?
      {method:'POST',headers:{'Content-Type':'application/json','X-Wealth-Update-CSRF':token},body:JSON.stringify(body)} : {signal:owner.signal})});
    requireCurrent(owner);
    const data = await response.json();
    requireCurrent(owner);
    if (!response.ok) {
      if (response.status === 401) byId('adminUpdatePermissionRelogin').hidden = false;
      throw Error(data.detail?.code || 'PERMISSION_CHANGE_FAILED');
    }
    return data;
  }
  function cancelGrant() {
    grant = grantRequest = null;
    byId('adminUpdatePermissionApproval').hidden = true;
    text('adminUpdatePermissionTarget','');
    byId('adminUpdatePermissionPassword').value = ''; byId('adminUpdatePermissionConsent').checked = false;
  }
  document.addEventListener('DOMContentLoaded', () => {
    role();
    document.addEventListener('change',async event=>{
      const toggle = event.target.closest('input[data-update-user]');
      if (!toggle) return;
      const enabled = toggle.checked;toggle.checked = toggle.dataset.updateStored === 'true';
      const owner = capture();
      if (!isCurrent(owner) || !consoleAdmin() || grantPending) return;
      cancelGrant();
      const request = {};
      grantRequest = request;
      text('adminUpdatePermissionMessage','권한 변경 확인을 준비 중입니다.');
      try {
        const challenge = await permissionApi(owner, '/api/admin/system-update-permissions/challenge?target_id='+encodeURIComponent(toggle.dataset.updateUser)+'&enabled='+enabled);
        if (!isCurrent(owner) || grantRequest !== request) return;
        grant = {id:toggle.dataset.updateUser,enabled,name:toggle.dataset.updateName,...challenge,owner};
        text('adminUpdatePermissionTarget',`${grant.name} 계정의 업데이트·이미지 정리 권한을 ${enabled?'부여':'회수'}합니다. 사용자 관리 권한은 변경하지 않습니다.`);
        const modal=toggle.closest('dialog');if(modal?.open)modal.close();
        byId('adminUpdatePermissionApproval').hidden = false;
        byId('adminUpdatePermissionApproval').scrollIntoView({block:'center',behavior:'instant'});
        byId('adminUpdatePermissionPassword').focus();
        text('adminUpdatePermissionMessage','');
      } catch(e) {
        if (isCurrent(owner) && grantRequest === request) text('adminUpdatePermissionMessage',e.message==='UPDATE_SESSION_REFRESH_REQUIRED'?'권한을 변경하려면 다시 로그인해 주세요.':message(e.message));
      }
    });
    byId('adminUpdatePermissionCancel').addEventListener('click',cancelGrant);
    byId('adminUpdatePermissionApproval').addEventListener('submit',async event=>{
      event.preventDefault();
      const owner = grant?.owner;
      if (!isCurrent(owner) || !consoleAdmin() || grantPending) return;
      const password=byId('adminUpdatePermissionPassword').value;
      const consent=byId('adminUpdatePermissionConsent').checked;
      byId('adminUpdatePermissionPassword').value='';byId('adminUpdatePermissionConsent').checked=false;
      if(!password || !consent){text('adminUpdatePermissionMessage','관리자 본인 비밀번호와 변경 확인이 필요합니다.');return;}
      const selected=grant;grantPending=true;byId('adminUpdatePermissionSave').disabled=true;
      try {
        await permissionApi(owner, '/api/admin/users/'+encodeURIComponent(selected.id)+'/system-update',
          {enabled:selected.enabled,intent_token:selected.intent_token,password,confirm:true},selected.csrf_token);
        if (!isCurrent(owner)) return;
        await refreshAdminUserList();
        if (!isCurrent(owner)) return;
        cancelGrant();
        text('adminUpdatePermissionMessage','저장된 시스템 업데이트 권한을 반영했습니다.');
      } catch(e) {
        if (isCurrent(owner)) {
          cancelGrant();
          text('adminUpdatePermissionMessage',message(e.message)+' 권한 토글에서 다시 시작해 주세요.');
        }
      } finally {
        if (isCurrent(owner)) {
          grantPending=false;byId('adminUpdatePermissionSave').disabled=false;
        }
      }
    });
    byId('updateCheck').addEventListener('click', async()=>{
      const owner = capture();
      if (!isCurrent(owner) || pending || !active()) return;
      progressTarget = null;
      text('updateProgressStatus','');
      text('updateDialogError',''); byId('updateDialogError').hidden = true;
      if (!byId('updateProgressDialog').open) byId('updateProgressDialog').showModal();
      pending = true; error(''); render();
      latest = null; byId('updateRelease').hidden = true;
      try {
        const result = await api(owner, 'check');
        if (!isCurrent(owner)) return;
        latest = result;
        text('updateLatestSha',latest.sha); text('updateLatestDigest',latest.digest);
        const link=byId('updateBuild'); link.href=latest.url;
        text('updateChecked',' · '+new Date(latest.checked_at*1000).toLocaleString());
        const mb=v=>(v/1048576).toFixed(0)+' MiB';
        text('updateSpace',[latest.compressed_bytes,latest.required_bytes,latest.free_bytes].map(mb).join(' / '));
        list('updateChanges',latest.changes?.map(c=>c.message) || []);
        byId('updateRelease').hidden=false;
        text('updateProgressStatus',latest.available ? '' : '현재 최신 버전입니다.');
      } catch(e) { if (isCurrent(owner)) error(message(e.message)); }
      finally { if (isCurrent(owner)) { pending=false; render(); } }
    });
    byId('updateInstall').addEventListener('click',async()=>{
      const owner = capture(), target = latest, baseline = snapshot?.current?.digest;
      if (!isCurrent(owner) || pending || !active() || !target?.available) return;
      pending = true; error(''); render();
      try {
        if (!await refreshPermission() || !isCurrent(owner)) return;
        await load();
        if (!isCurrent(owner)) return;
        if (!active() || !snapshot?.host_available || snapshot.busy || reconnect || snapshot.current?.digest !== baseline ||
            !csrf || !operationToken || latest !== target || target.free_bytes < target.required_bytes) {
          error('설치 상태가 변경되었습니다. 업데이트를 다시 확인해 주세요.');
          return;
        }
        progressTarget = target.digest;
        text('updateProgressStatus','설치 요청 확인 중…');
        const authorization = {csrf, operationToken};
        const request = api(owner,'install',{sha:target.sha,digest:target.digest,confirm:true},authorization);
        operationToken = '';
        await request;
        if (!isCurrent(owner)) return;
        latest = null; byId('updateRelease').hidden = true;
        await load();
      } catch(e) {
        if (!isCurrent(owner)) return;
        if (progressTarget && (e instanceof TypeError || e instanceof SyntaxError)) {
          reconnect = true;
          text('updateProgressStatus','서버 재연결 대기 중…');
        } else {
          progressTarget = null;
          text('updateProgressStatus','');
          error(sessionExpired ? '로그인 상태가 변경되었습니다. 다시 로그인해 주세요.' : message(e.message));
        }
      } finally {
        if (isCurrent(owner)) { pending = false; render(); schedule(); }
      }
    });
    byId('updateProgressClose').addEventListener('click',()=>byId('updateProgressDialog').close());
    for (const [id,system] of [['adminUsersTab',false],['adminSystemTab',true]]) {
      byId(id).addEventListener('click',()=>{location.hash=system?'#settings':'#home';adminView(system);});
      byId(id).addEventListener('keydown',e=>{
        if (!['ArrowLeft','ArrowRight','Home','End'].includes(e.key)) return;
        e.preventDefault();const on=e.key==='End' || e.key!=='Home' && !system;
        byId(on?'adminSystemTab':'adminUsersTab').click();byId(on?'adminSystemTab':'adminUsersTab').focus();
      });
    }
    window.addEventListener('wealth:auth-session',({detail})=>{
      if (!detail.authenticated) resetSession();
      else requestPanelRefresh();
    });
    window.addEventListener('wealth:role',role);
    window.addEventListener('hashchange',()=>{if(consoleAdmin())adminView(location.hash==='#settings');});
    for (const name of ['wealth:view','wealth:settings-tab']) window.addEventListener(name,refreshActivePanel);
    window.addEventListener('wealth:view',({detail})=>{if(detail==='settings')void refreshPermission().catch(()=>{});});
    window.addEventListener('focus',()=>void refreshPermission().catch(()=>{}));
    document.addEventListener('visibilitychange',refreshActivePanel);
  });
  window.WealthSystemUpdate={load};
})();
