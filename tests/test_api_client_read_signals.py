import shutil
import subprocess
from pathlib import Path

import pytest


def test_signal_reads_do_not_share_or_populate_cache():
    if not shutil.which("node"):
        pytest.skip("Node is required")
    source = Path(__file__).resolve().parents[1] / "app/static/wealth-api-client.js"
    script = r"""
const assert = require('node:assert/strict');
global.window = {};
global.location = {origin:'http://synthetic.invalid'};
require(process.argv[1]);
const calls = [];
global.fetch = (url, options) => new Promise(resolve => calls.push({options, resolve}));
const client = global.WealthApiClient.create({getStartup:()=>null, invalidateLedgerRead:()=>{}});
const response = {ok:true, status:200, json:async()=>({records:[]})};
(async () => {
  const a = new AbortController(), b = new AbortController();
  const first = client.api('/api/actual-dividends?year=all', {signal:a.signal});
  const second = client.api('/api/actual-dividends?year=all', {signal:b.signal});
  const shared = client.api('/api/actual-dividends?year=all');
  assert.equal(calls.length, 3);
  assert.equal(calls[0].options.signal, a.signal);
  assert.equal(calls[1].options.signal, b.signal);
  calls.forEach(call => call.resolve(response));
  await Promise.all([first, second, shared]);
  await client.api('/api/actual-dividends?year=all');
  assert.equal(calls.length, 3);
})().catch(error => {console.error(error); process.exitCode=1});
"""
    subprocess.run(["node", "-e", script, str(source)], check=True)
