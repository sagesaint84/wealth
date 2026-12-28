from pathlib import Path
import shutil
import subprocess

import pytest


def test_shared_save_deduplicates_and_releases_guard():
    if not shutil.which('node'):
        pytest.skip('Node.js required')
    path = Path(__file__).resolve().parents[1] / 'app/static/wealth-income-record-save.js'
    script = r"""
      const assert=require('node:assert/strict');
      global.window={};require(require('node:path').join(require('node:path').dirname(process.argv[1]),'wealth-operation-feedback.js'));
      require(process.argv[1]);
      let finish, writes=0, events=[];
      global.document={getElementById:()=>({close:()=>events.push('close')})};
      const app={toast:(m,error)=>events.push(error?'error':'toast'),
        api:()=>{writes++;return new Promise(r=>{finish=r;});}};
      const api=window.WealthIncomeRecordSave;
      assert.ok(api.identityError({dateVal:'',nameVal:'A'},{dateMessage:'date'}));
      assert.ok(api.identityError({dateVal:'d',codeVal:'1'},{requireName:true,nameMessage:'name'}));
      const save=api.create(app), options={endpoint:'/test',id:'1',payload:{},dialogId:'d',
        successMessage:'ok',refresh:async()=>events.push('refresh'),restoreScroll:()=>events.push('scroll')};
      (async()=>{
        const first=save.save(options);await save.save(options);assert.equal(writes,1);
        finish({});await first;assert.deepEqual(events,['close','toast','refresh','scroll']);
        app.api=async()=>{throw Error('offline');};await save.save(options);
        assert.equal(save.pending,false);assert.equal(events.at(-1),'error');
      })().catch(e=>{console.error(e);process.exitCode=1;});
    """
    subprocess.run(['node','-e',script,str(path)],check=True)
