import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]


def test_future_forecast_excludes_past_and_undated_current_month():
    if not shutil.which('node'):
        pytest.skip('Node.js unavailable')
    script = r'''
const assert = require('assert');
global.window = { WealthDividendSummaryView: {normalizeMonthlyDividendSchedule: x => x} };
require(process.argv[1]);
const model = window.WealthDividendForecastModel;
const data = {
  holding_dividends: [{code:'A',currency:'KRW',forecast_source:{numeric_source:'yahoo_history'}}],
  monthly_schedule: [
    {month:12,items:[
      {code:'A',currency:'KRW',payment_date:'2026-12-01',payout_krw:100},
      {code:'A',currency:'KRW',payment_date:'2026-12-25',payout_krw:200},
      {code:'A',currency:'KRW',payout_krw:300}]},
    {month:1,items:[{code:'A',currency:'KRW',quantity:10,payout_orig:40,payout_krw:40}]}
  ]
};
const before = JSON.stringify(data);
const schedule = model.futureSchedule(data, '2026-12-24');
assert.equal(schedule.length,12);
assert.equal(schedule[0].total_krw,200);
assert.equal(schedule[1].period,'2027-01');
assert.equal(schedule[1].total_krw,40);
assert.equal(schedule[1].items[0].basis_label,'Yahoo 배당 이력');
assert.equal(schedule[1].items[0].per_share_orig,4);
assert.equal(JSON.stringify(data),before);
'''
    subprocess.run(['node', '-e', script, str(ROOT / 'app/static/wealth-dividend-forecast-model.js')], check=True)
