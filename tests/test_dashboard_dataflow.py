"""Data publication and deferred presentation contracts, using real shared parts."""
import json
import re

from tests.test_securities_render_scheduling import run_node, STATIC


def test_render_queue_coalesces_hidden_revisions_and_retries_failed_paint():
    run_node(r"""
let shown=false,current=true;const paints=[];
const queue=WealthVisibleRenderQueue.create({visible:()=>shown,isCurrent:()=>current});
queue.update('a',()=>paints.push('old'));queue.update('a',()=>paints.push('latest'));
assert.equal(queue.size,1);shown=true;current=false;queue.flush();assert.equal(paints.length,0);
current=true;queue.flush();queue.flush();assert.deepEqual(paints,['latest']);
assert.equal(queue.size,0);
let fail=true;
assert.throws(()=>queue.update('a',()=>{if(fail)throw Error('synthetic');paints.push('retried');}),/synthetic/);
assert.equal(queue.size,1);fail=false;queue.flush();assert.equal(paints.at(-1),'retried');
shown=false;queue.update('a',()=>paints.push('discard'));queue.clear();shown=true;queue.flush();
assert.equal(paints.at(-1),'retried');
""", "wealth-visible-render-queue.js")


def test_updating_one_panel_does_not_flush_another_panels_old_revision():
    run_node(r"""
const shown=new Set(),paints=[];
const queue=WealthVisibleRenderQueue.create({visible:key=>shown.has(key)});
queue.update('bank',()=>paints.push('old-bank'));shown.add('bank');
queue.update('stock',()=>paints.push('stock'));assert.deepEqual(paints,[]);
queue.update('bank',()=>paints.push('new-bank'));assert.deepEqual(paints,['new-bank']);
""", "wealth-visible-render-queue.js")


def test_published_snapshot_separates_source_owner_projection_and_reset():
    run_node(r"""
const source={accounts:[{id:'A'},{id:'B'}]},view={accounts:[source.accounts[1]]};
const state=WealthDashboardDataState.create();assert.equal(state.read(),null);
const first=state.commit(source,view,'B');assert.equal(first.source,source);assert.equal(first.view,view);
assert.equal(Object.isFrozen(first),true);assert.equal(Object.isFrozen(source),false);
state.clear();assert.equal(state.read(),null);
assert(state.commit(source,source,'모두').revision>first.revision);
""", "wealth-dashboard-data-state.js")


def test_sold_property_rules_keep_candidate_precedence_stock_exclusion_and_sources():
    run_node(r"""
const registered=[{name:'가상 주택'}];
const manual={id:'same',name:'부동산',date:'2026-01-01'};
const latest={id:'same',name:'부동산',date:'2026-03-01'};
const rows=WealthRealEstateDataModel.soldRecords(registered,[manual],{
 sold_real_estates:[{id:'registered',name:'가상 주택 매도',date:'2026-02-01'}],
 realized_pnl_records:[{id:'stock',name:'ETF',asset_type:'stock',memo:'부동산',date:'2026-04-01'},
 {id:'explicit',name:'X',code:'REAL_ESTATE',date:'2026-01-01'}],
},{records:[latest]});
assert.deepEqual(rows.map(row=>row.id),['same','registered','explicit']);
assert.equal(rows[0],latest);assert.equal(manual.date,'2026-01-01');
""", "wealth-real-estate-data-model.js")


def test_shared_dataflow_assets_exist_and_load_before_their_consumers():
    html = (STATIC / "index.html").read_text(encoding="utf-8")
    scripts = re.findall(r'<script[^>]+src="/static/([^"?]+)', html)
    dependencies = json.loads((STATIC.parents[1] / "tests/static_asset_dependencies.json").read_text(encoding="utf-8"))
    for consumer in ("wealth-dashboard-controller.js", "wealth-layout.js", "wealth-real-estate-feature-controller.js"):
        for dependency in dependencies[consumer]:
            assert (STATIC / dependency).is_file()
            assert scripts.count(dependency) == 1
            assert scripts.index(dependency) < scripts.index(consumer)
    assert scripts.index("wealth-visible-render-queue.js") < scripts.index("wealth-money-input.js")
