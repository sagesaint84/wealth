import subprocess
from pathlib import Path


def test_saved_startup_preferences_win_over_pending_read():
    script = r"""
const assert=require('node:assert/strict'), listeners={};
const session={username:'alice',signal:new AbortController().signal};
global.window={
  WealthAuthSession:{capture:()=>session,isCurrent:s=>s===session},
  addEventListener:(name,fn)=>listeners[name]=fn
};
let resolve;
global.fetch=()=>new Promise(r=>resolve=r);
require('./app/static/wealth-automation-preferences.js');
(async()=>{
  const pending=window.WealthAutomationPreferences.load();
  const saved={prices:false};
  listeners['wealth:startup-preferences']({detail:saved});
  resolve({ok:true,json:async()=>({prices:true})});
  assert.deepEqual(await pending,saved);
  assert.deepEqual(await window.WealthAutomationPreferences.load(),saved);
})().catch(e=>{console.error(e);process.exitCode=1;});
"""
    subprocess.run(["node", "-e", script], cwd=Path(__file__).resolve().parents[1], check=True)
