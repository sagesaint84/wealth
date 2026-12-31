import shutil
import subprocess
from pathlib import Path

import pytest


def test_asset_records_data_contract():
    if not shutil.which("node"):
        pytest.skip("Node is required")
    source = Path(__file__).resolve().parents[1] / "app/static/wealth-asset-records-data-controller.js"
    script = r"""
const assert = require('node:assert/strict');
global.window = {};
require(process.argv[1]);
const model = window.WealthAssetRecordsDataController;
const records = [{owner:'A'}, {owner:'B'}, {owner:'모두'}];
assert.deepEqual(model.filterOwnerRecords(records, 'A'), [records[0]]);
assert.deepEqual(model.filterOwnerRecords(records, '모두'), [records[2]]);
assert.deepEqual(model.filterOwnerRecords(records.slice(0, 2), '모두'), records.slice(0, 2));
const payload = model.buildPayload({total_assets_krw:'1,200', total_debt_krw:'200', net_worth_krw:'1,000'}, 'A');
assert.equal(payload.total_value_krw, 1200);
assert.equal(payload.net_worth_krw, 1000);
assert.equal(payload.owner, 'A');
assert.equal(model.buildPayload({total_assets_krw:'1200',total_debt_krw:'200'}, 'A').net_worth_krw, 1000);
(async () => {
  let finish, stored = [], rendered = [];
  const app = {currentOwner:'A', api: () => new Promise(resolve => {finish = resolve})};
  const controller = model.create({app, getAllRecords: () => stored,
    setAllRecords: rows => {stored = rows}, renderAssetRecords: rows => rendered.push(rows)});
  const stale = controller.loadAssetRecords('A');
  app.currentOwner = 'B';
  finish({records});
  await stale;
  assert.deepEqual(stored, []);
  assert.deepEqual(rendered, []);
  const current = controller.loadAssetRecords('B');
  finish({records});
  await current;
  assert.deepEqual(rendered, [[records[1]]]);
  const saved = [{owner:'B',date:'2026-12-30'}];
  global.window.WealthHomePreview = {read: () => ({records:saved})};
  app.api = async () => {throw new Error('offline')};
  await controller.loadAssetRecords('B');
  assert.deepEqual(rendered.at(-1), saved);
})().catch(error => {console.error(error); process.exitCode = 1});
"""
    subprocess.run(["node", "-e", script, str(source)], check=True)
