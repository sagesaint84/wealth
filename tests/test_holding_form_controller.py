import shutil
import subprocess
from pathlib import Path

import pytest


def test_holding_form_contract():
    if not shutil.which("node"):
        pytest.skip("Node is required")
    source = Path(__file__).resolve().parents[1] / "app/static/wealth-holding-form-controller.js"
    script = r"""
const assert = require('node:assert/strict');
global.window = {};
require(require('node:path').join(require('node:path').dirname(process.argv[1]), 'wealth-stock-identity.js'));
require(require('node:path').join(require('node:path').dirname(process.argv[1]), 'wealth-stock-autocomplete.js'));
require(require('node:path').join(require('node:path').dirname(process.argv[1]), 'wealth-operation-feedback.js'));
require(require('node:path').join(require('node:path').dirname(process.argv[1]), 'wealth-holding-record-actions.js'));
require(require('node:path').join(require('node:path').dirname(process.argv[1]), 'wealth-form-read-scope.js'));
require(process.argv[1]);
const controller = window.WealthHoldingFormController;
const lookup = window.WealthStockAutocomplete.confirmedSearchResult;
assert.equal(lookup({found:true, code:'ABC', name:'Example'}, 'Example').code, 'ABC');
assert.equal(lookup({found:true, code:'ABC', name:'Example'}, 'Exam'), null);
assert.equal(lookup({found:false, code:'ABC', name:'Example'}, 'Example'), null);
const fields = {name:'Example', sector:'Technology', quantity:'2', avg_price:'3', current_price:'4'};
assert.equal(controller.buildPayload(fields, 'false').sector, undefined);
assert.equal(controller.buildPayload(fields, 'true').sector, 'Technology');
assert.equal(controller.buildPayload(fields, 'false').quantity, 2);
assert.equal(controller.buildPayload(fields, 'false').owner, '모두');
const handlers = {}, requests = [], notices = [];
let reloads = 0, closed = 0;
const nodes = {
  '#holdingForm': {addEventListener: (event, fn) => {handlers.holding = fn}},
  '#importForm': {addEventListener: (event, fn) => {handlers.import = fn}},
  '#importFile': {files:['synthetic-file']},
  '#importBroker': {value:'Broker'},
};
global.FormData = class {
  constructor(form) {this.fields = form?.fields || {}}
  [Symbol.iterator]() {return Object.entries(this.fields)[Symbol.iterator]()}
  append(key, value) {this.fields[key] = value}
};
const app = {$: key => nodes[key], api: async (path, options) => {
  requests.push([path, options]);
  if (path.startsWith('/api/stock-search')) return {found:true, code:'ABC', name:'Example', currency:'USD'};
  return {message:'saved'};
}, toast: (...args) => notices.push(args), loadDashboard: async () => {reloads++}};
controller.create({app, fillHoldingAccountOptions() {}}).bindForms();
const dialog = Object.assign(new EventTarget(), {open:true, close:() => {closed++}});
const form = Object.assign(new EventTarget(), {fields, isConnected:true, dataset:{recordId:'42', sectorChanged:'false'}, code:{}, currency:{},
  reportValidity:() => true, closest:() => dialog});
const event = currentTarget => ({currentTarget, preventDefault() {}});
(async () => {
  await handlers.holding(event(form));
  assert.equal(requests[0][0], '/api/stock-search?q=Example');
  assert.equal(requests[1][0], '/api/holdings/42');
  assert.equal(requests[1][1].method, 'PUT');
  const body = JSON.parse(requests[1][1].body);
  assert.equal(body.code, 'ABC');
  assert.equal(body.currency, 'USD');
  assert.equal(body.sector, undefined);
  await handlers.import(event(form));
  assert.equal(requests[2][0], '/api/import?broker=Broker');
  assert.equal(requests[2][1].body.fields.file, 'synthetic-file');
  assert.equal(reloads, 2);
  assert.equal(closed, 2);

  // A changed form must not save a lookup that began before the edit.
  let finishLookup;
  app.api = (path, options) => {
    requests.push([path, options]);
    return new Promise(resolve => {finishLookup = resolve});
  };
  const beforeLookup = requests.length;
  const pendingLookup = handlers.holding(event(form));
  form.dispatchEvent(new Event('input'));
  finishLookup({found:true, code:'ABC', name:'Example'});
  await pendingLookup;
  assert.equal(requests.length, beforeLookup + 1);

  // Concurrent submits must issue only one write.
  form.fields = {...fields, code:'ABC'};
  let finishSave;
  app.api = (path, options) => {
    requests.push([path, options]);
    return new Promise(resolve => {finishSave = resolve});
  };
  const beforeSave = requests.length;
  const first = handlers.holding(event(form));
  await handlers.holding(event(form));
  assert.equal(requests.length, beforeSave + 1);
  finishSave({message:'saved'});
  await first;
})().catch(error => {console.error(error); process.exitCode = 1});
"""
    subprocess.run(["node", "-e", script, str(source)], check=True)
