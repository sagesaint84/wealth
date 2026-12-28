from pathlib import Path
import shutil
import subprocess

import pytest


def test_controls_bind_once_and_discard_edited_stock_lookup():
    if not shutil.which('node'):
        pytest.skip('Node.js required')
    path = Path(__file__).resolve().parents[1] / 'app/static/wealth-income-record-controls.js'
    script = r"""
      const assert=require('node:assert/strict');global.window={};
      const path=require('node:path');
      for(const name of ['wealth-account-selection.js','wealth-income-account-controls.js',
        'wealth-form-read-scope.js','wealth-income-stock-resolution.js']) require(path.join(path.dirname(process.argv[1]),name));
      require(process.argv[1]);
      let resolve, binds=0;
      window.WealthStockAutocomplete={lookupConfirmed:()=>new Promise(r=>{resolve=r;})};
      const select={addEventListener:()=>binds++};
      const app={$:()=>select,api:()=>{},toast:()=>{throw Error('unexpected toast');}};
      const controls=window.WealthIncomeRecordControls.create(app);
      controls.bindAccountSelect('#account','#form');controls.bindAccountSelect('#account','#form');
      assert.equal(binds,1);
      const form=new EventTarget();form.elements=[];form.dataset={recordId:'1'};form.isConnected=true;
      form.closest=()=>null;form.querySelector=()=>null;
      (async()=>{
        const pending=controls.resolveIncomeRecordStock(form,'1','A','KRW');
        form.dispatchEvent(new Event('input'));resolve({code:'005930',currency:'KRW'});
        const apply=await pending;assert.equal(apply(),null);
      })().catch(e=>{console.error(e);process.exitCode=1;});
    """
    subprocess.run(['node','-e',script,str(path)],check=True)
