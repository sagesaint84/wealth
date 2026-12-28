from pathlib import Path
import shutil
import subprocess

import pytest


def test_refresh_stops_when_owner_changes():
    if not shutil.which('node'):
        pytest.skip('Node.js required')
    path = Path(__file__).resolve().parents[1] / 'app/static/wealth-dividend-record-mutations.js'
    script = r"""
      const assert = require('node:assert/strict');
      global.window = {WealthOperationFeedback:{createSaveGuard:()=>({})}};
      require(require('node:path').join(require('node:path').dirname(process.argv[1]),'wealth-income-record-save.js'));
      require(process.argv[1]);
      let owner='A', calls=[], finish;
      const app={get currentOwner(){return owner;},
        updateOverviewCardsAllTime:async o=>calls.push(['overview',o])};
      window.loadActualDividends=(o,y)=>{calls.push(['actual',o,y]);return new Promise(r=>{finish=r;});};
      const mutations=window.WealthDividendRecordMutations.create({app,getYear:()=> '2026',
        loadDividends:async o=>calls.push(['forecast',o])});
      (async()=>{
        const pending=mutations.refreshAfterDividendWrite();
        owner='B';finish();await pending;
        assert.deepEqual(calls,[['actual','A','2026']]);
        calls=[];window.loadActualDividends=async(o,y)=>calls.push(['actual',o,y]);
        await mutations.refreshAfterDividendWrite();
        assert.deepEqual(calls,[['actual','B','2026'],['overview','B'],['forecast','B']]);
      })().catch(e=>{console.error(e);process.exitCode=1;});
    """
    subprocess.run(['node', '-e', script, str(path)], check=True)
