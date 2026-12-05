"""Bootstrap request ordering with synthetic responses and no user data."""

import subprocess
from pathlib import Path

from tests.test_startup_performance_p0 import dashboard_controller_source


STATIC = Path(__file__).resolve().parents[1] / "app/static"
ACCESS = (STATIC / "wealth-user-access-feature-controller.js").read_text(encoding="utf-8")
ACCESS_SETUP = """
window.WealthAdminUsersView = {create: () => ({})};
Object.assign(globalThis, window.WealthUserAccessFeatureController.create({
  window, document: globalThis.document, api, html: String, toast, loadFamilyMembers,
  loadDashboard, finishStartupIncomeReads,
}).actions);
"""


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
  html: String,
  toast(error) { throw Error(error); },
  api(path) {
    requests.push(path);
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
vm.createContext(context);
vm.runInContext(source, context);
(async () => {
  const loading = context.loadAssetDataForUser();
  await Promise.resolve();
  assert(requests.includes('/api/refresh-prices'), 'refresh must start before family response');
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
        + "  const allRes = await api('/api/asset-records'); allAssetRecords = allRes.records || [];\n}\n"
        + ACCESS + ACCESS_SETUP
    )
    result = subprocess.run(["node", "-e", script, functions], capture_output=True, text=True)
    assert result.returncode == 0, result.stderr


def test_hidden_invest_heatmap_does_not_render_during_home_bootstrap():
    source = (STATIC / "wealth-investment-feature-controller.js").read_text(encoding="utf-8")
    heatmap_source = source[source.index("    const heatmapView = "):source.index("    function openHeatmapHolding")]
    modules = [
        (STATIC / name).read_text(encoding="utf-8")
        for name in ("wealth-operation-feedback.js", "wealth-heatmap-view.js")
    ]
    script = r"""
const assert = require('node:assert/strict');
const vm = require('node:vm');
let writes = 0;
let children = [];
const page = {hidden: true};
const document = {createElement(tagName) { return {tagName, dataset: {}}; }};
const container = {
  ownerDocument: document,
  closest() { return page; },
  set innerHTML(value) { writes++; },
  replaceChildren(...nodes) { writes++; children = nodes; },
};
const context = {window: {}, document, $() { return container; }};
vm.createContext(context);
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
    functions = "\n".join([*modules, "const app = globalThis;", heatmap_source])
    result = subprocess.run(["node", "-e", script, functions], capture_output=True, text=True)
    assert result.returncode == 0, result.stderr


def test_price_refresh_success_and_failure_preserve_snapshot_order():
    code = ACCESS + ACCESS_SETUP
    script=r"""
const assert=require('node:assert/strict'),vm=require('node:vm');
(async()=>{for(const fail of [false,true]){
 const events=[];const c={currentOwner:'모두',currentDividendMode:'actual',selectedDividendYear:'all',selectedPnlYear:'all',currentPnlTradeType:'all',
  api:async p=>{events.push(p);if(fail&&p==='/api/refresh-prices')throw Error('synthetic refresh failure');return{};},
  loadFamilyMembers:async()=>{events.push('family');},loadDashboard:async flag=>{events.push(flag?'dashboard-with-snapshot':'dashboard-without-snapshot');},
  toast:()=>events.push('warning'),window:{dispatchEvent:event=>events.push(event.type==='wealth:planning-refresh'?'planning-refresh':event.type)},CustomEvent:class{constructor(type){this.type=type;}},
  loadMarkets:async()=>events.push('markets'),loadActualDividends:async()=>events.push('dividends'),loadRealizedPnl:async()=>events.push('pnl'),updateOverviewCardsAllTime:async()=>events.push('overview'),finishStartupIncomeReads:()=>events.push('finished')};
 vm.createContext(c);vm.runInContext(process.argv[1],c);await c.loadAssetDataForUser();await c.loadAssetDataForUser.supplementary;
 const snaps=events.filter(x=>x==='/api/planning/snapshot-all');assert.equal(snaps.length,fail?0:1);
 assert(events.indexOf('/api/refresh-prices')<events.indexOf(fail?'dashboard-without-snapshot':'dashboard-with-snapshot'));
 if(!fail)assert(events.indexOf('dashboard-with-snapshot')<events.indexOf('/api/planning/snapshot-all'));
 assert.equal(events.filter(x=>x==='wealth:assets-ready').length,1);
 assert(events.indexOf(fail?'dashboard-without-snapshot':'/api/planning/snapshot-all')<events.indexOf('wealth:assets-ready'));
 assert.equal(events.filter(x=>x==='planning-refresh').length,fail?0:1);assert.equal(events.at(-1),'finished');
}})().catch(e=>{console.error(e);process.exitCode=1});
"""
    result=subprocess.run(['node','-e',script,code],capture_output=True,text=True,encoding='utf-8')
    assert result.returncode==0,result.stderr
