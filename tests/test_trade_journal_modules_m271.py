"""Synthetic contracts for the trade journal module boundaries."""
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def run_js(source):
    prelude = """
const assert = require('node:assert/strict');
globalThis.window = {};
function load(name) {
  (0,eval)(require('node:fs').readFileSync('app/static/' + name,'utf8'));
}
"""
    result = subprocess.run(['node'], input=prelude + '\n(async()=>{\n' + source +
                            '\n})().catch(e=>{console.error(e);process.exitCode=1;});',
                            text=True, encoding='utf-8', capture_output=True, cwd=ROOT, timeout=20)
    assert result.returncode == 0, result.stderr


def test_read_generation_owner_and_session():
    run_js("""
load('wealth-trade-journal-read-state.js');
let owner='a', valid=true;
const state=window.WealthTradeJournalReadState.create({family:()=>owner,isCurrent:()=>valid});
const first=state.begin({});
assert.equal(first.current(),true);
const second=state.begin({});
assert.equal(first.signal.aborted,true);
assert.equal(first.current(),false);
owner='b'; assert.equal(second.current(),false);
owner='a'; valid=false; assert.equal(second.current(),false);
state.invalidate(); assert.equal(second.signal.aborted,true);
""")


def test_rows_scope_sort_and_decimal_precision():
    run_js("""
window.WealthFormat={createTextMatcher:q=>s=>s.includes(q)};
window.WealthDashboardOwnerModel={matchesStockScope:(r,s)=>!s.account||r.account===s.account};
load('wealth-trade-journal-rows.js');
const rows=[
  {id:1,owner:'a',account:'x',order_day:'2026-01-01',quantity:'1.09',name:'ABC'},
  {id:2,owner:'a',account:'x',order_day:'2026-01-02',quantity:'1.1',name:'ABC'},
  {id:3,owner:'b',account:'x',order_day:'2026-01-02',quantity:'9',name:'ABC'},
  {id:4,owner:'a',account:'y',order_day:'2026-01-02',quantity:'8',name:'ABC'}
];
const result=window.WealthTradeJournalRows.select(rows,{from:'2026-01-01',to:'2026-01-02',
  all:false,owner:'a',scope:{account:'x'},search:'ABC',sort:'quantity',direction:'desc'});
assert.deepEqual(result.map(r=>r.id),[2,1]);
assert.equal(rows.length,4);
""")


def test_fx_rejects_late_response_after_invalidation():
    run_js("""
load('wealth-trade-journal-fx.js');
let finish, renders=0;
const row={id:'1',currency:'USD',filled_at:'now'};
globalThis.fetch=()=>new Promise(resolve=>{finish=resolve;});
const fx=window.WealthTradeJournalFx.create({base:'/',visible:()=>[row],
  session:{capture:()=>({}),isCurrent:()=>true},visiblePanel:()=>true,render:()=>renders++});
const pending=fx.resolve();
fx.invalidate();
finish({ok:true,json:async()=>({quotes:{'1':{display_fx_source:'TOSS',display_fx_rate:1300}}})});
await pending;
assert.equal(row.display_fx_rate,undefined);
assert.equal(renders,0);
""")


def test_fx_success_and_failure_fallback():
    run_js("""
load('wealth-trade-journal-fx.js');
const row={id:'1',currency:'USD',filled_at:'now',display_fx_rate:1200};
let renders=0;
const create=()=>window.WealthTradeJournalFx.create({base:'/',visible:()=>[row],
  session:{capture:()=>({}),isCurrent:()=>true},visiblePanel:()=>true,render:()=>renders++});
globalThis.fetch=async()=>{throw Error('offline');};
await create().resolve(); assert.equal(row.display_fx_rate,1200);
globalThis.fetch=async()=>({ok:true,json:async()=>({quotes:{'1':{display_fx_source:'TOSS',display_fx_rate:1300}}})});
await create().resolve(); assert.equal(row.display_fx_rate,1300); assert.equal(renders,1);
""")


def test_view_page_boundaries():
    run_js("""
load('wealth-trade-journal-view.js');
const page=window.WealthTradeJournalView.page;
assert.deepEqual(page([],5,50),{pages:1,current:0,first:0,rows:[]});
const rows=Array.from({length:121},(_,i)=>i);
assert.deepEqual(page(rows,9,50),{pages:3,current:2,first:100,rows:rows.slice(100)});
""")


def test_matching_requires_same_identity_and_optional_account():
    run_js("""
load('wealth-trade-journal-matching.js');
const match=window.WealthTradeJournalMatching.compatible;
const row={owner:'a',market:'kr',currency:'KRW',code:'005930',account_id:'1'};
assert.equal(match({...row,account_id:null},row),true);
assert.equal(match({...row,account_id:'2'},row),false);
for (const key of ['owner','market','currency','code']) {
  assert.equal(match({...row,[key]:'other'},row),false);
}
""")

def test_snapshot_requires_matching_revision_and_scope():
    run_js("""
load('wealth-trade-journal-read-state.js');
const read=window.WealthTradeJournalReadState.readSnapshot;
const plans={revision:1,accounts:['a'],owners:['x'],items:[],editor:'token'};
const records={revision:1,accounts:['a'],owners:['x'],items:[1]};
const options={base:'/',query:'?x',label:k=>k};
const op={current:()=>true,request:async url=>url==='/plans'?plans:records};
assert.equal((await read(op,options)).editor,'token');
records.revision=2;
await assert.rejects(read(op,options),/CONFLICT/);
records.revision=1; records.owners=['y'];
await assert.rejects(read(op,options),/CONFLICT/);
await assert.rejects(read({...op,current:()=>false},options),/DENIED/);
""")

def test_selection_prunes_hidden_rows_and_selects_visible():
    run_js("""
load('wealth-trade-journal-rows.js');
const selection=window.WealthTradeJournalRows.createSelection();
const rows=[{id:'a'},{id:'b'},{id:'c'}];
selection.toggle(rows,undefined,true,true);
assert.equal(selection.size,3);
selection.prune(rows.slice(1));
assert.equal(selection.has('a'),false);
selection.toggle(rows,'b',false);
assert.equal(selection.size,1);
selection.clear(); assert.equal(selection.size,0);
""")


def test_transport_blocks_superseded_requests_and_denial_callbacks():
    run_js("""
load('wealth-trade-journal-read-transport.js');
let current=true, calls=0, denied=0, resolve;
globalThis.fetch=()=>{calls++;return new Promise(r=>resolve=r);};
const controller=new AbortController();
const request=window.WealthTradeJournalReadTransport.create({
  signal:controller.signal,current:()=>current,label:k=>k,onDenied:()=>denied++
});
const pending=request('/journal',{editor:'synthetic'},'PATCH');
current=false; controller.abort();
resolve({ok:false,status:403,json:async()=>({code:'DENIED'})});
await assert.rejects(pending,/화면 변경/);
await assert.rejects(request('/journal',{editor:'synthetic'},'PATCH'),/화면 변경/);
assert.equal(calls,1);
assert.equal(denied,0);
""")
