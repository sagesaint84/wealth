"""Updater UI uses intercepted APIs only; no host or installation is touched."""
import pytest

from tests.test_account_reorder_runtime import chrome_preview, wait_for
from tests.test_system_update_chrome import start
from tests.test_workflow_ux_chrome import click


CONTROL = r'''
const previousPermissionFetch=window.fetch;
window.fetch=async function(url,options={}) {
 const path=new URL(String(url),location.href).pathname;
 if(path==='/api/auth/me' && __u.permissionFailure) {
   __u.permissionFailuresSeen=(__u.permissionFailuresSeen||0)+1;
   if(__u.permissionFailure==='network')throw TypeError('synthetic reconnect');
   return {ok:false,status:__u.permissionFailure,json:async()=>({})};
 }
 const response=await previousPermissionFetch.apply(this,arguments);
 if(path==='/api/system-update/status' && response.ok && __u.job?.stage==='succeeded') {
   const data=await response.json();
   return {...response,json:async()=>({...data,jobs:[...data.jobs,{id:'cleanup',kind:'auto_cleanup',stage:__u.cleanupFailed?'failed':'succeeded',created_at:124}]})};
 }
 return response;
};
'''


@pytest.mark.parametrize('failure',[503,'network'])
@pytest.mark.parametrize('cleanup_failed',[False,True])
def test_permission_error_clears_after_recovery_without_hiding_cleanup_result(chrome_preview,failure,cleanup_failed):
    call,evaluate,_=start(chrome_preview,1280,CONTROL)
    click(call,evaluate,'#settingsSystemTab')
    wait_for(evaluate,"!document.getElementById('updateCheck').disabled")
    click(call,evaluate,'#updateCheck')
    wait_for(evaluate,"!document.getElementById('updateInstall').disabled")
    click(call,evaluate,'#updateInstall')
    wait_for(evaluate,"__u.job?.kind==='install'")
    import json
    evaluate(f"__u.job.stage='succeeded';__u.current='b';__u.cleanupFailed={str(cleanup_failed).lower()};__u.permissionFailure={json.dumps(failure)};window.dispatchEvent(new Event('focus'))")
    wait_for(evaluate,"!document.getElementById('updateDialogError').hidden")
    assert evaluate("document.getElementById('updateInstall').disabled")
    evaluate("__u.permissionFailure=false;window.WealthSystemUpdate.load()")
    wait_for(evaluate,"document.getElementById('updateDialogError').hidden")
    status=evaluate("document.getElementById('updateProgressStatus').textContent")
    assert ('일부 이미지 정리 실패' in status) if cleanup_failed else ('설치 및 이미지 정리 완료' in status)
    assert evaluate('__u.errors')==[]


def test_permission_recovery_does_not_clear_operation_failure(chrome_preview):
    call,evaluate,_=start(chrome_preview,1280,CONTROL)
    click(call,evaluate,'#settingsSystemTab')
    wait_for(evaluate,"!document.getElementById('updateCheck').disabled")
    evaluate('__u.fail=true')
    click(call,evaluate,'#updateCheck')
    wait_for(evaluate,"!document.getElementById('updateDialogError').hidden")
    before=evaluate("document.getElementById('updateDialogError').textContent")
    evaluate("__u.permissionFailure=503;window.dispatchEvent(new Event('focus'))")
    wait_for(evaluate,"(__u.permissionFailuresSeen||0)>0")
    checks=evaluate("__u.authChecks")
    evaluate("__u.permissionFailure=false;window.dispatchEvent(new Event('focus'))")
    wait_for(evaluate,f"__u.authChecks>{checks}")
    wait_for(evaluate,"!document.getElementById('updateDialogError').hidden")
    assert evaluate("document.getElementById('updateDialogError').textContent")==before


def test_permission_401_requires_login_and_cannot_enable_install(chrome_preview):
    call,evaluate,_=start(chrome_preview,750,CONTROL)
    click(call,evaluate,'#settingsSystemTab')
    evaluate("__u.permissionFailure=401;window.dispatchEvent(new Event('focus'))")
    wait_for(evaluate,"!document.getElementById('updateRelogin').hidden")
    assert evaluate("document.getElementById('updateInstall').disabled")
