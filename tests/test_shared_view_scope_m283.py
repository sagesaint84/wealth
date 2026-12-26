"""Synthetic contracts for shared account scope and view tabs."""
from tests.test_trade_journal_modules_m271 import run_js


def test_ledger_unassigned_scope_is_explicit():
    run_js("""
load('wealth-dashboard-account-scope.js');
const scope=window.WealthDashboardAccountScope.selectOwnedAccounts;
const all='모두';
const rows=[{id:1,owner:'a'},{id:2,owner:'b'},{id:3},{id:4,owner:all}];
assert.deepEqual(scope(rows,'a').map(r=>r.id),[1]);
assert.deepEqual(scope(rows,'a',{includeUnassigned:true}).map(r=>r.id),[1,3,4]);
assert.equal(scope(rows,all).length,4);
""")


def test_tab_binding_uses_shared_selection():
    run_js("""
load('wealth-income-tabs-controller.js');
let listener, selected, active;
const tab={dataset:{view:'cards'},classList:{toggle:(_,value)=>{active=value;}}};
const root={addEventListener:(_,fn)=>{listener=fn;},contains:node=>node===tab,
  querySelectorAll:()=>[tab]};
window.WealthIncomeTabsController.bindViewTabs(root,{key:'view',onSelect:value=>{selected=value;}});
listener({target:{closest:()=>tab}});
assert.equal(selected,'cards');
assert.equal(active,true);
""")

def test_history_rebinding_keeps_one_toggle_listener():
    run_js("""
globalThis.localStorage={getItem:()=>null,setItem:()=>{}};
load('wealth-settings-notification-history.js');
const button=new EventTarget();
button.setAttribute=(key,value)=>{button[key]=value;};
const list={hidden:false};
const nodes={settingsNotificationHistoryToggle:button,settingsNotificationHistoryList:list};
const history=window.WealthSettingsNotificationHistory.create({byId:id=>nodes[id]});
history.bindEvents();
history.bindEvents();
button.dispatchEvent(new Event('click'));
assert.equal(list.hidden,false);
assert.equal(button['aria-expanded'],'true');
""")


def test_balance_preview_rebinding_calls_latest_handler_once():
    run_js("""
load('wealth-ledger-form-view.js');
const input=new EventTarget(), form={querySelector:()=>input};
let old=0,current=0;
window.WealthLedgerFormView.bindBalancePreview(form,()=>old++);
window.WealthLedgerFormView.bindBalancePreview(form,()=>current++);
input.dispatchEvent(new Event('input'));
assert.equal(old,0);
assert.equal(current,1);
""")
