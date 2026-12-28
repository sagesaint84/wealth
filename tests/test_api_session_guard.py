from pathlib import Path
import subprocess


def test_late_unauthorized_response_does_not_redirect_new_session():
    source = (Path(__file__).resolve().parents[1] / "app/static/wealth-api-client.js").read_text(encoding="utf-8")
    script = r"""
const assert = require('node:assert/strict');
const vm = require('node:vm');
let owner = {};
let resolveResponse;
const location = {origin:'https://example.test', href:'/dashboard'};
const window = {location, WealthAuthSession: {capture: () => owner}};
const context = vm.createContext({window, location, URL, fetch: () => new Promise(resolve => {resolveResponse = resolve;})});
vm.runInContext(process.argv[1], context);
const api = context.WealthApiClient.create({getStartup: () => null, invalidateLedgerRead() {}});
(async () => {
  const stale = api.apiRequest('/api/dashboard');
  owner = {};
  resolveResponse({status:401});
  await assert.rejects(stale, error => error.name === 'AbortError');
  assert.equal(location.href, '/dashboard');
  const current = api.apiRequest('/api/dashboard');
  resolveResponse({status:401});
  await assert.rejects(current);
  assert.equal(location.href, '/login');
})().catch(error => {console.error(error); process.exitCode = 1;});
"""
    result = subprocess.run(["node", "-e", script, source], capture_output=True, text=True, encoding="utf-8")
    assert result.returncode == 0, result.stderr


def test_startup_reuse_is_reset_for_next_session():
    source = (Path(__file__).resolve().parents[1] / "app/static/wealth-api-client.js").read_text(encoding="utf-8")
    script = r"""
const assert = require('node:assert/strict');
const vm = require('node:vm');
const location = {origin:'https://example.test'};
const context = vm.createContext({window:{}, location, URL});
vm.runInContext(process.argv[1], context);
const api = context.WealthApiClient.create({getStartup: () => null, invalidateLedgerRead() {}});
assert.equal(api.isStartupIncomeReuseEnabled(), true);
api.finishStartupIncomeReads();
assert.equal(api.isStartupIncomeReuseEnabled(), false);
const epoch = api.getReadEpoch();
api.resetStartupSessionReads();
assert.equal(api.isStartupIncomeReuseEnabled(), true);
assert.ok(api.getReadEpoch() > epoch);
"""
    result = subprocess.run(["node", "-e", script, source], capture_output=True, text=True, encoding="utf-8")
    assert result.returncode == 0, result.stderr


def test_late_read_body_is_discarded_but_committed_write_is_reported():
    source = (Path(__file__).resolve().parents[1] / "app/static/wealth-api-client.js").read_text(encoding="utf-8")
    script = r"""
const assert = require('node:assert/strict');
const vm = require('node:vm');
let owner = {}, finishBody, bodyStarted;
const waitForBody = () => new Promise(resolve => {bodyStarted = resolve;});
const location = {origin:'https://example.test', href:'/dashboard'};
const window = {location, WealthAuthSession:{capture:() => owner}};
const fetch = async () => ({status:200, ok:true, json:() => new Promise(resolve => {
  finishBody = resolve;
  bodyStarted();
})});
const context = vm.createContext({window, location, URL, fetch});
vm.runInContext(process.argv[1], context);
const api = context.WealthApiClient.create({getStartup:() => null, invalidateLedgerRead() {}});
(async () => {
  const readStarted = waitForBody();
  const read = api.apiRequest('/api/dashboard');
  await readStarted;
  owner = {};
  finishBody({value:1});
  await assert.rejects(read, error => error.name === 'AbortError');
  const writeStarted = waitForBody();
  const write = api.apiRequest('/api/record', {method:'POST'});
  await writeStarted;
  owner = {};
  finishBody({saved:true});
  assert.equal((await write).saved, true);
  assert.equal(location.href, '/dashboard');
})().catch(error => {console.error(error); process.exitCode = 1;});
"""
    result = subprocess.run(["node", "-e", script, source], capture_output=True, text=True, encoding="utf-8")
    assert result.returncode == 0, result.stderr


def test_explicit_fresh_read_does_not_join_pending_cached_read():
    source = (Path(__file__).resolve().parents[1] / "app/static/wealth-api-client.js").read_text(encoding="utf-8")
    script = r"""
const assert = require('node:assert/strict');
const vm = require('node:vm');
let calls = 0, release;
const location = {origin:'https://example.test'};
const fetch = async () => {
  const n = ++calls;
  if (n === 1) await new Promise(resolve => {release = resolve;});
  return {status:200, ok:true, json:async () => ({n})};
};
const context = vm.createContext({window:{}, location, URL, fetch});
vm.runInContext(process.argv[1], context);
const api = context.WealthApiClient.create({getStartup:() => null, invalidateLedgerRead() {}});
(async () => {
  const url = '/api/actual-dividends?year=all';
  const old = api.api(url);
  const fresh = await api.api(url, {cache:'no-store', freshRead:true});
  assert.equal(fresh.n, 2);
  release();
  assert.equal((await old).n, 1);
  assert.equal((await api.api(url)).n, 3);
  assert.equal(calls, 3);
})().catch(error => {console.error(error); process.exitCode = 1;});
"""
    result = subprocess.run(["node", "-e", script, source], capture_output=True, text=True, encoding="utf-8")
    assert result.returncode == 0, result.stderr
