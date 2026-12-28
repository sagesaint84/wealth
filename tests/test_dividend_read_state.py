from pathlib import Path
import shutil
import subprocess

import pytest


def test_estimated_loader_refresh_bypasses_cache_and_ignores_stale_wts():
    if not shutil.which('node'):
        pytest.skip('Node.js required')
    path = Path(__file__).resolve().parents[1] / 'app/static/wealth-estimated-dividend-loader.js'
    script = r"""
      const assert = require('node:assert/strict');
      global.window = {renderDividends:()=>{}};
      require(process.argv[1]);
      let finish, started, calls = [], owner = 'A';
      const ready = new Promise(r=>{started=r;});
      const app = {get currentOwner(){return owner;}, startupReadEpoch:1,
        api:async (url,opts)=>{calls.push([url,opts]); return {records:[]};}};
      const state = {dividendData:{old:true},dividendDataOwner:'A',dividendDataEpoch:1};
      const load = window.WealthEstimatedDividendLoader.create({app,state,getMode:()=> 'estimated',
        dividendReads:{loadReceipts:async()=>{}}, beginIncomeRead:()=>1,
        isCurrentIncomeRead:(loader,g,o,p,scope)=>o===owner && scope(),
        loadWtsReports:()=>{started();return new Promise(r=>{finish=r;});}});
      (async()=>{
        await load('A',{reuse:true}); assert.equal(calls.length,0);
        const pending=load('A',{reuse:true,forceRefresh:true});
        await ready; assert.match(calls[0][0],/refresh=true/);
        assert.equal(calls[0][1].freshRead,true);
        owner='B'; finish([{status:'ok'}]);
        assert.equal(await pending,undefined);
        assert.equal(state.lastWtsRefresh,null);
      })().catch(e=>{console.error(e);process.exitCode=1;});
    """
    subprocess.run(['node', '-e', script, str(path)], check=True)


def test_actual_loader_rejects_late_period_response():
    if not shutil.which('node'):
        pytest.skip('Node.js required')
    path = Path(__file__).resolve().parents[1] / 'app/static/wealth-actual-dividend-loader.js'
    script = r"""
      const assert = require('node:assert/strict');
      global.window = {};
      require(process.argv[1]);
      let year = '2026', mode = 'actual', resolve, writes = 0;
      const app = {currentOwner:'A', api:() => new Promise(r => { resolve = r; })};
      const load = window.WealthActualDividendLoader.create({app, getYear:()=>year, getMode:()=>mode,
        beginIncomeRead:()=>1, isCurrentIncomeRead:(loader,g,owner,panel,scope)=>scope(),
        preparedActualDividendResponse:()=>null, setData:()=>writes++,
        renderActualDividends:()=>writes++, updateDividendYearOptions:()=>writes++});
      (async () => {
        const pending = load();
        year = '2025';
        resolve({records:[]});
        await pending;
        assert.equal(writes, 0);
        const current = load();
        resolve({records:[]});
        await current;
        assert.equal(writes, 3);
        mode = 'estimated';
        await load();
        assert.equal(writes, 3);
      })().catch(e => { console.error(e); process.exitCode=1; });
    """
    subprocess.run(['node', '-e', script, str(path)], check=True)


def test_estimated_loader_rejects_older_receipt_wait():
    if not shutil.which('node'):
        pytest.skip('Node.js required')
    path = Path(__file__).resolve().parents[1] / 'app/static/wealth-estimated-dividend-loader.js'
    script = r"""
      const assert = require('node:assert/strict');
      global.window = {renderDividends:()=>{}};
      require(process.argv[1]);
      const receipts = [], calls = [], state = {};
      const app = {currentOwner:'A', startupReadEpoch:1,
        api:async url=>{calls.push(url);return {records:[]};}};
      const load = window.WealthEstimatedDividendLoader.create({app,state,getMode:()=> 'estimated',
        dividendReads:{loadReceipts:()=>new Promise(resolve=>receipts.push(resolve))},
        beginIncomeRead:loader=>(loader.generation || 0)+1,
        isCurrentIncomeRead:(loader,g,owner,panel,scope)=>g===loader.generation && owner===app.currentOwner && scope(),
        loadWtsReports:async()=>[]});
      (async()=>{
        const older=load('A',{forceRefresh:true});
        const newer=load('A');
        receipts[1](); await newer;
        receipts[0](); await older;
        assert.equal(calls.length,1);
        assert.doesNotMatch(calls[0],/refresh=true/);
        assert.equal(state.dividendDataOwner,'A');
      })().catch(e=>{console.error(e);process.exitCode=1;});
    """
    subprocess.run(['node', '-e', script, str(path)], check=True)


def test_dividend_read_state_isolates_owner_epoch_and_retries():
    if not shutil.which("node"):
        pytest.skip("Node.js required")
    path = Path(__file__).resolve().parents[1] / "app/static/wealth-dividend-read-state.js"
    script = r"""
      const assert = require('node:assert/strict');
      global.window = {};
      require(process.argv[1]);
      let owner = 'A', epoch = 1, changes = 0, resolveOld;
      const pending = new Promise(resolve => { resolveOld = resolve; });
      let calls = 0, ready = false;
      const state = window.WealthDividendReadState.create({
        getOwner: () => owner, getEpoch: () => epoch, today: () => '2026-12-25',
        ensureWtsReady: async () => ({confirmed:ready}),
        api: async url => {
          calls++;
          if (url.includes('owner=A')) return pending;
          if (url.includes('actual-dividends')) return {records:['B']};
          return {status:'ok'};
        },
        onChange: () => changes++
      });
      (async () => {
        const old = state.loadReceipts();
        owner = 'B'; epoch++;
        await state.loadReceipts();
        resolveOld({records:['A']});
        await old;
        assert.deepEqual(state.receiptsFor('B'), ['B']);
        assert.deepEqual(state.receiptsFor('A'), []);
        assert.equal(changes, 1);
        await state.loadReceipts();
        assert.equal(calls, 2);
        // Normal navigation reads the server cache without opening a WTS session.
        await state.loadReports();
        assert.equal(state.reportsFor('B').length, 2);
        // Explicit refresh requires WTS readiness; a failed attempt may be retried.
        const failed = await state.loadReports({force:true});
        assert.equal(failed[0].status, 'runtime_confirmation_required');
        assert.equal(state.reportsFor('B').length, 2);
        ready = true;
        const reports = await state.loadReports({force:true});
        assert.equal(reports.length, 2);
        assert.equal(state.reportsFor('B').length, 2);
        owner = 'C';
        assert.deepEqual(state.reportsFor('B'), []);
        assert.deepEqual(state.receiptsFor('B'), []);
        owner = 'B';
        epoch++;
        assert.deepEqual(state.reportsFor('B'), []);
        assert.deepEqual(state.receiptsFor('B'), []);
      })().catch(error => { console.error(error); process.exitCode = 1; });
    """
    subprocess.run(["node", "-e", script, str(path)], check=True)
