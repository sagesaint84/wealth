"""Bootstrap request ordering with synthetic responses and no user data."""

from tests.static_asset_source import read_static_bundle

import subprocess
import json
from pathlib import Path

from tests.test_startup_performance_p0 import dashboard_controller_source


STATIC = Path(__file__).resolve().parents[1] / "app/static"
ACCESS = (STATIC / "wealth-financial-refresh.js").read_text(encoding="utf-8") + "\n" + (STATIC / "wealth-user-access-feature-controller.js").read_text(encoding="utf-8")
ACCESS_SETUP = """
globalThis.document ||= {body:{classList:{add(){},remove(){}}},getElementById(){return null;},querySelector(){return null;},querySelectorAll(){return [];}};
window.WealthAdminUsersView = {create: () => ({})};
globalThis.renderInvestmentView ||= () => {};
window.WealthAutomationPreferences = {load: async () => ({prices:true, stock_record:true, snapshot:true})};
Object.assign(globalThis, window.WealthUserAccessFeatureController.create({
  window, document: globalThis.document, api, html: String, toast, loadFamilyMembers,
  loadDashboard, finishStartupIncomeReads,
}).actions);
"""


def run_node(script, code):
    bootstrap = ("const p=JSON.parse(require('node:fs').readFileSync(0,'utf8'));"
                 "process.argv.splice(1,process.argv.length-1,...p.args);eval(p.script);")
    return subprocess.run(['node', '-e', bootstrap], input=json.dumps({'script': script, 'args': [code]}),
                          capture_output=True, text=True, encoding='utf-8')


def test_initial_dashboard_renders_without_waiting_for_asset_records():
    script = r"""
const assert = require('node:assert/strict');
const vm = require('node:vm');
const source = process.argv[1];
const requests = [];
let releaseRecords;
const recordsPending = new Promise(resolve => { releaseRecords = resolve; });
let rendered = false;
let estimatedLoads = 0;
let familyReleased;
const familyPending = new Promise(resolve => { familyReleased = resolve; });
const context = {
  currentDividendMode: 'actual',
  currentOwner: '모두', selectedDividendYear: 'all', selectedPnlYear: 'all',
  currentPnlTradeType: 'all', rawDashboard: null, dashboard: null,
  allAssetRecords: [], window: {dispatchEvent() {}}, CustomEvent: class {},
  document:{body:{classList:{add(){},remove(){}}},getElementById(){return null;},querySelector(){return null;},querySelectorAll(){return [];},},
  html: String,
  toast(error) { throw Error(error); },
  api(path) {
    requests.push(path);
    if (path === '/api/auth/me') return Promise.resolve({username:'synthetic',role:'user'});
    if (path === '/api/dashboard?record_snapshots=true') return Promise.resolve({summary: {}});
    if (path === '/api/asset-records') return recordsPending;
    return Promise.resolve({});
  },
  renderWithOwner() { rendered = true; void context.loadAssetRecords('모두'); },
  loadFamilyMembers() { return familyPending; },
  loadMarkets: async () => {}, loadDividends: async () => { estimatedLoads++; },
  loadActualDividends: async () => {}, loadRealizedPnl: async () => {},
  updateOverviewCardsAllTime: async () => {},
  finishStartupIncomeReads() {},
};
vm.createContext(Object.assign(context,{AbortController,AbortSignal,Event}, (()=>{const w=context.window||context;if(!w.addEventListener)require('./tests/vm-browser-events.cjs').attach(w);return {window:w};})()));
vm.runInContext(source, context);
(async () => {
  const loading = context.initAuthSession();
  for(let i=0;i<8&&!requests.includes('/api/refresh-prices');i++)await Promise.resolve();
  assert(requests.includes('/api/dashboard'), 'dashboard must start before family response');
  for (let i = 0; i < 8; i++) await Promise.resolve();
  assert(rendered, 'dashboard must render before asset records respond');
  familyReleased();
  assert.equal(requests.filter(path => path === '/api/asset-records').length, 1);
  releaseRecords({records: []});
  await loading;
  assert.equal(estimatedLoads, 0);
  assert(requests.indexOf('/api/refresh-prices') < requests.indexOf('/api/planning/snapshot-all'));
  assert.equal(requests.filter(path => path === '/api/asset-records').length, 1);
})().catch(error => { console.error(error); process.exitCode = 1; });
"""
    functions = (
        dashboard_controller_source("loadDashboard")
        + "\nasync function loadAssetRecords(owner) {\n"
        + "  globalThis.recordsRead ||= api('/api/asset-records'); const allRes = await globalThis.recordsRead; allAssetRecords = allRes.records || [];\n}\n"
        + ACCESS + ACCESS_SETUP
    )
    result = run_node(script, functions)
    assert result.returncode == 0, result.stderr


def test_hidden_invest_heatmap_does_not_render_during_home_bootstrap():
    source = read_static_bundle(STATIC / "wealth-investment-feature-controller.js")
    heatmap_source = source[source.index("    function renderHeatmaps("):source.index("    function openHeatmapHolding")]
    modules = [
        read_static_bundle(STATIC / name)
        for name in ("wealth-operation-feedback.js", "wealth-heatmap-model.js", "wealth-heatmap-view.js")
    ]
    script = r"""
const assert = require('node:assert/strict');
const vm = require('node:vm');
let writes = 0;
let children = [];
const page = {hidden: true};
const document = {getElementById(){return null;},createElement(tagName) { return {tagName, dataset: {},setAttribute(){}}; }};
const container = {
  ownerDocument: document,
  after(){},
  classList: {remove() {}, toggle() {}},
  closest() { return page; },
  set innerHTML(value) { writes++; },
  replaceChildren(...nodes) { writes++; children = nodes; },
};
const context = {window: {}, document, $() { return container; }};
vm.createContext(Object.assign(context,{AbortController,AbortSignal}, (()=>{const w=context.window||context;if(!w.addEventListener)require('./tests/vm-browser-events.cjs').attach(w);return {window:w};})()));
vm.runInContext(process.argv[1], context);
context.renderHeatmaps({holdings: []});
assert.equal(writes, 0);
page.hidden = false;
context.renderHeatmaps({holdings: []});
assert.equal(writes, 1);
assert.equal(children.length, 1);
assert.equal(children[0].tagName, 'div');
assert.equal(children[0].className, 'empty');
assert.equal(children[0].textContent, '보유종목이 없습니다. 증권사 동기화 후 히트맵이 표시됩니다.');
"""
    functions = "\n".join([*modules, "const app = globalThis; const heatmapView = window.WealthHeatmapView.create({document});", heatmap_source, "globalThis.renderHeatmaps = renderHeatmaps;"])
    result = run_node(script, functions)
    assert result.returncode == 0, result.stderr


def test_price_refresh_success_and_failure_preserve_snapshot_order():
    code = ACCESS + ACCESS_SETUP
    script=r"""
const assert=require('node:assert/strict'),vm=require('node:vm');
(async()=>{for(const fail of [false,true]){
 const events=[];const c={currentOwner:'모두',currentDividendMode:'actual',selectedDividendYear:'all',selectedPnlYear:'all',currentPnlTradeType:'all',
  api:async p=>{events.push(p);if(p==='/api/auth/me')return {username:'synthetic',role:'user'};if(fail&&p==='/api/refresh-prices')throw Error('synthetic refresh failure');return{};},
  loadFamilyMembers:async()=>{events.push('family');},loadDashboard:async flag=>{events.push(flag?'dashboard-with-snapshot':'dashboard-without-snapshot');},
  toast:()=>events.push('warning'),window:{dispatchEvent:event=>events.push(event.type==='wealth:planning-refresh'?'planning-refresh':event.type)},CustomEvent:class{constructor(type){this.type=type;}},
  loadMarkets:async()=>events.push('markets'),loadActualDividends:async()=>events.push('dividends'),loadRealizedPnl:async()=>events.push('pnl'),updateOverviewCardsAllTime:async()=>events.push('overview'),finishStartupIncomeReads:()=>events.push('finished')};
 vm.createContext(Object.assign(c,{AbortController,AbortSignal,Event}, (()=>{const w=c.window||c;if(!w.addEventListener)require('./tests/vm-browser-events.cjs').attach(w);return {window:w};})()));vm.runInContext(process.argv[1],c);await c.initAuthSession();await c.loadAssetDataForUser.supplementary;
 const snaps=events.filter(x=>x==='/api/planning/snapshot-all');assert.equal(snaps.length,fail?0:1);
 assert(events.indexOf('dashboard-without-snapshot')<events.indexOf('/api/refresh-prices'),'initial display precedes refresh');
 assert(events.indexOf('/api/refresh-prices')<events.lastIndexOf(fail?'dashboard-without-snapshot':'dashboard-with-snapshot'));
 if(!fail)assert(events.indexOf('dashboard-with-snapshot')<events.indexOf('/api/planning/snapshot-all'));
 assert.equal(events.filter(x=>x==='wealth:assets-ready').length,1);
 assert(events.indexOf(fail?'dashboard-without-snapshot':'/api/planning/snapshot-all')<events.indexOf('wealth:assets-ready'));
 assert.equal(events.filter(x=>x==='planning-refresh').length,fail?0:1);assert.equal(events.at(-1),'finished');
}})().catch(e=>{console.error(e);process.exitCode=1});
"""
    result=run_node(script, code)
    assert result.returncode==0,result.stderr
