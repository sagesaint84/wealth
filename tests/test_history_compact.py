from pathlib import Path
import json
import subprocess

ROOT = Path(__file__).resolve().parents[1]

def test_latest_change_uses_previous_distinct_date_in_all_periods():
    script = """
const core=require('./app/static/wealth-timeseries-period-core.js');
const rows=[{date:'2026-12-01',net_worth:100},{date:'2026-12-20',net_worth:120},
  {date:'2026-12-21',net_worth:115}];
const results=['1D','1M','1Y','ALL'].map(mode=>{
  const {buckets}=core.aggregateState(rows,mode,{valueField:'net_worth'});
  return core.latestRecordChange(buckets,'net_worth');
});
const only=core.aggregateState([rows[0]],'1D',{valueField:'net_worth'});
console.log(JSON.stringify([...results,core.latestRecordChange(only.buckets,'net_worth')]));
"""
    result = subprocess.run(["node", "-e", script], cwd=ROOT, capture_output=True, text=True, check=True)
    assert json.loads(result.stdout) == [-5, -5, -5, -5, None]
