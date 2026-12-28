import subprocess
from pathlib import Path


def test_shared_date_scope_boundaries_and_ledger_totals():
    root = Path(__file__).resolve().parents[1]
    script = r"""
const assert=require('node:assert/strict'), fs=require('node:fs'), vm=require('node:vm');
global.window=global;
for (const file of ['wealth-period-filter-core.js','wealth-date-scope.js','wealth-ledger-data.js']) {
  vm.runInThisContext(fs.readFileSync('app/static/'+file,'utf8'),{filename:file});
}
const s=WealthDateScope;
const p=WealthPeriodFilter;
assert.equal(p.bucketAnchor('2026-12-28','1W'),'2026-12-28');
assert.equal(p.bucketAnchor('2028-02','1M'),'2028-02-01');
assert.equal(p.bucketAnchor('2026','1Y'),'2026-01-01');
assert.equal(p.bucketAnchor('2026-02-30','1D'),null);
assert.equal(p.bucketAnchor('2026-13','1M'),null);
assert.equal(p.bucketAnchor('2026','ALL'),null);
assert.equal(p.bucketAnchor('2026-12-28','1Y'),null);
assert.deepEqual(s.bounds('2024-02-29','1M'),{from:'2024-02-01',to:'2024-02-29'});
assert.equal(s.bounds('2025-02-29','1D'),null);
assert.deepEqual(s.bounds('2026-01-01','1W'),{from:'2025-12-29',to:'2026-01-04'});
assert.deepEqual(s.bounds('2026-12-31','1Y'),{from:'2026-01-01',to:'2026-12-31'});
assert.deepEqual(s.bounds('2026-12-31','1D'),{from:'2026-12-31',to:'2026-12-31'});
assert.equal(s.bounds('2026-12-31','ALL'),null);
assert.equal(s.bounds('2026-12-31','unknown'),null);
assert.equal(s.label({mode:'1W',from:'2025-12-29',to:'2026-01-04'}),'2026년 1월 1주');
assert.equal(s.shift('2026-01-31','1M',1),'2026-02-01');
const range={mode:'RANGE',from:'2025-12-31',to:'2026-01-02'};
assert.deepEqual(s.months(range),[{year:2025,month:12},{year:2026,month:1}]);
const result=WealthLedgerData.selectRange([
  {transactions:[{date:'2025-12-30',type:'expense',amount:100},{date:'2025-12-31',type:'income',amount:500}]},
  {transactions:[{date:'2026-01-02',type:'expense',amount:200},{date:'2026-01-03',type:'expense',amount:300}]}
],range,'모두');
assert.equal(result.record_count,2);
assert.equal(result.total_income,500);
assert.equal(result.total_expense,200);
assert.equal(result.net_savings,300);
"""
    subprocess.run(["node", "-e", script], cwd=root, check=True)

def test_chart_navigation_preserves_aggregate_and_custom_filters():
    root = Path(__file__).resolve().parents[1]
    script = r"""
const assert=require('node:assert/strict'), fs=require('node:fs'), vm=require('node:vm');
global.window=global;
global.WealthDateHelper={getKstIsoDate:()=> '2026-06-10'};
global.CustomEvent=class {constructor(type,options){this.type=type;this.detail=options.detail;}};
const events=[]; global.dispatchEvent=e=>events.push(e);
class Element {
  constructor(){this.dataset={};this.classList={add(){},toggle(){}};this.children=[];this.nodes=new Map();}
  setAttribute(){} addEventListener(){} before(){} append(x){this.children.push(x);}
  querySelector(s){if(!this.nodes.has(s))this.nodes.set(s,new Element());return this.nodes.get(s);}
  querySelectorAll(){return [];}
}
global.document={createElement:()=>new Element()};
for(const f of ['wealth-period-filter-core.js','wealth-date-scope.js'])
  vm.runInThisContext(fs.readFileSync('app/static/'+f,'utf8'));
const scope=WealthDateScope;
scope.register('dividend',new Element(),()=>{});
scope.setMode('dividend','1Y');
assert.equal(scope.selectChartBucket('dividend','2025','1Y'),true);
assert.equal(scope.get('dividend').mode,'1Y');
assert.equal(scope.get('dividend').from,'2025-01-01');
scope.setMode('dividend','ALL');
const before={...scope.get('dividend')}, count=events.length;
assert.equal(scope.selectChartBucket('dividend','2025','1Y'),false);
assert.deepEqual(scope.get('dividend'),before);
assert.equal(events.length,count);
scope.setRange('dividend','2025-01-01','2025-12-31');
assert.equal(scope.selectChartBucket('dividend','2025-04-01','1D'),false);
assert.equal(scope.get('dividend').mode,'RANGE');
"""
    subprocess.run(["node", "-e", script], cwd=root, check=True)
