from pathlib import Path
import shutil
import subprocess

import pytest


def test_import_does_not_bind_or_submit_twice():
    if not shutil.which('node'):
        pytest.skip('Node.js required')
    path = Path(__file__).resolve().parents[1] / 'app/static/wealth-income-bulk-actions.js'
    script = r"""
      const assert=require('node:assert/strict');global.window={};require(process.argv[1]);
      let handler, binds=0, writes=0, finish, reloads=0;
      const form={addEventListener:(type,fn)=>{binds++;handler=fn;},closest:()=>({close:()=>{}})};
      const input={files:['file'],value:'file'};
      global.document={getElementById:id=>id==='form'?form:input};
      global.FormData=class {append(){}};
      const app={currentOwner:'A',toast:()=>{},updateOverviewCardsAllTime:async()=>{},
        api:()=>{writes++;return new Promise(r=>{finish=r;});}};
      const bulk=window.WealthIncomeBulkActions.create({app,refreshClearedIncome:()=>{}});
      const config={formId:'form',inputId:'file',endpoint:'/import',reload:async()=>reloads++};
      bulk.bindIncomeImport(config);bulk.bindIncomeImport(config);
      (async()=>{
        assert.equal(binds,1);
        const event={preventDefault:()=>{}};
        const first=handler(event);await handler(event);assert.equal(writes,1);
        finish({});await first;assert.equal(reloads,1);assert.equal(input.value,'');
      })().catch(e=>{console.error(e);process.exitCode=1;});
    """
    subprocess.run(['node','-e',script,str(path)],check=True)
