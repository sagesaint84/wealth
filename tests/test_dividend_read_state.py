from pathlib import Path
import shutil
import subprocess

import pytest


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
