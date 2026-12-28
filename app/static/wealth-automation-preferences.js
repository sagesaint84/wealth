/* Session-scoped optional startup refresh settings. */
(() => {
  let owner=null, value=null, pending=null, revision=0;
  const session=()=>window.WealthAuthSession?.capture();
  async function load() {
    const captured=session();
    if(!captured || captured.username==='admin')return null;
    if(owner===captured && value)return value;
    if(pending?.owner===captured)return pending.promise;
    const readRevision=revision;
    const promise=(async()=>{
      try {
        const response=await fetch('/api/settings/automation/startup',{signal:captured.signal});
        if(!response.ok)return null;
        const result=await response.json();
        if(!window.WealthAuthSession.isCurrent(captured))return null;
        if(readRevision!==revision)return owner===captured ? value : null;
        owner=captured;value=result;return value;
      } catch(_) {return null;}
    })();
    pending={owner:captured,promise};
    try{return await promise;}finally{if(pending?.promise===promise)pending=null;}
  }
  window.addEventListener('wealth:auth-session',()=>{revision++;owner=value=pending=null;});
  window.addEventListener('wealth:startup-preferences',event=>{
    const captured=session();
    if(captured){revision++;owner=captured;value=event.detail;}
  });
  window.WealthAutomationPreferences=Object.freeze({load});
})();
