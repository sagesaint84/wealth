"""Synthetic checks for shared post-import refresh."""
from tests.test_trade_journal_modules_m271 import run_js


def test_import_refresh_routes_and_invalidates():
    run_js("""
load('wealth-financial-refresh.js');
let calls=[];
window.WealthAuthSession={capture:()=>1,isCurrent:()=>true};
const app={
  invalidateStartupReads:()=>calls.push('invalidate'),
  loadRealizedPnl:()=>calls.push('pnl'),
  loadDashboard:()=>calls.push('dashboard'),
  getOwner:()=> 'a',getDividendYear:()=>2027,
  loadActualDividends:(owner,year)=>calls.push(owner+year),
  updateOverviewCardsAllTime:owner=>calls.push(owner)
};
await window.WealthFinancialRefresh.afterBrokerImport(app,'realized');
assert.deepEqual(calls,['invalidate','pnl','dashboard']);
calls=[];
await window.WealthFinancialRefresh.afterBrokerImport(app,'income');
assert.deepEqual(calls,['invalidate','a2027','a']);
""")


def test_import_refresh_stops_after_session_change():
    run_js("""
load('wealth-financial-refresh.js');
let valid=true, dashboard=false;
window.WealthAuthSession={capture:()=>1,isCurrent:()=>valid};
await window.WealthFinancialRefresh.afterBrokerImport({
  loadRealizedPnl:()=>{valid=false;},loadDashboard:()=>{dashboard=true;}
},'realized');
assert.equal(dashboard,false);
""")


def test_committed_import_refresh_failure_does_not_throw():
    run_js("""
load('wealth-financial-refresh.js');
let dashboard=false;
window.WealthAuthSession={capture:()=>1,isCurrent:()=>true};
await window.WealthFinancialRefresh.afterBrokerImport({
  loadRealizedPnl:()=>{throw Error('offline');},loadDashboard:()=>{dashboard=true;}
},'realized');
assert.equal(dashboard,true);
""")
