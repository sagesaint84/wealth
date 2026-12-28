from pathlib import Path
import shutil
import subprocess

import pytest


def test_fx_latest_request_and_dialog_lifecycle():
    if not shutil.which('node'):
        pytest.skip('Node.js required')
    path = Path(__file__).resolve().parents[1] / 'app/static/wealth-dividend-form-async.js'
    script = r"""
      const assert=require('node:assert/strict');
      global.window={};require(require('node:path').join(require('node:path').dirname(process.argv[1]),'wealth-income-form-lifecycle.js'));require(process.argv[1]);
      const work=window.WealthDividendFormAsync.create({});
      const shared=window.WealthIncomeFormLifecycle;
      assert.equal(shared.normalizeDate('20261225'),'2026-12-25');
      assert.equal(shared.normalizeDate('2026-12-25'),'2026-12-25');
      let resets=0;const form={dataset:{},reset:()=>resets++};
      const first=shared.beginForm(form,{id:'a'},work);
      shared.beginForm(form,null,work);
      assert.equal(resets,2);assert.equal(form.dataset.recordId,'');
      assert.equal(work.isOpenCurrent(first),false);
      const requests=[], applied=[];
      const fetchRate=(date,input,current)=>new Promise(resolve=>requests.push({resolve,current}));
      (async()=>{
        const opening=work.beginOpen();
        const old=work.requestFx('old',null,fetchRate,()=>true,r=>applied.push(r));
        const latest=work.requestFx('new',null,fetchRate,()=>true,r=>applied.push(r));
        assert.equal(requests[0].current(),false);
        requests[1].resolve(1400);await latest;
        requests[0].resolve(1300);await old;
        assert.deepEqual(applied,[1400]);
        const manual=work.requestFx('date',null,fetchRate,()=>true,r=>applied.push(r));
        work.cancelFx();requests[2].resolve(1200);await manual;
        work.close();assert.equal(work.isOpenCurrent(opening),false);
        assert.deepEqual(applied,[1400]);
      })().catch(e=>{console.error(e);process.exitCode=1;});
    """
    subprocess.run(['node', '-e', script, str(path)], check=True)
