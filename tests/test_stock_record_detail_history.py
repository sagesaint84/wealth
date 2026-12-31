from pathlib import Path
import subprocess


def test_stock_records_do_not_render_an_intermediate_legacy_chart():
    source = (Path(__file__).resolve().parents[1] / "app/static/wealth-stock-records-view.js").read_text(encoding="utf-8")
    assert "svg class=\"record-chart\"" not in source
    assert "if (useUnifiedStock) unifiedStock();" in source


def test_stock_record_details_keep_history_when_chart_uses_daily_period():
    root = Path(__file__).resolve().parents[1]
    script = r"""
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const nodes = {'#assetChart': {}, '#recordPeriodTabs': {}, '#assetRecordList': {}, '#recordCount': {}};
let chartRenders = 0;
const ctx = {window:{WealthUnifiedTimeseries:{renderStock(){chartRenders++;}}}};
vm.createContext(ctx);
for (const name of ['wealth-stock-records-model.js','wealth-stock-records-view.js']) {
  vm.runInContext(fs.readFileSync(path.join(process.argv[1],name),'utf8'),ctx);
}
const view = ctx.window.WealthStockRecordsView.create({
  $: key => nodes[key], window:ctx.window, money:String, number:String, signClass:()=>'', html:String
});
const records = [
  {id:'a',date:'2026-11-01',total_value_krw:10},
  {id:'b',date:'2026-12-24',total_value_krw:20},
  {id:'c',date:'2026-12-25',total_value_krw:30}
];
view.render(records,'1D','combo');
assert.equal(nodes['#recordCount'].textContent,'3개 기록');
const list = nodes['#assetRecordList'].innerHTML;
assert.ok(list.includes('2026-11-01'));
assert.ok(list.indexOf('2026-12-25') < list.indexOf('2026-11-01'));
assert.equal(chartRenders,1);
assert.equal(ctx.window.WealthStockRecordsModel.filterRecordsByPeriod(records,'1D').length,2);
"""
    subprocess.run(["node", "-e", script, str(root / "app/static")], check=True, cwd=root)
