import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]


def test_future_forecast_excludes_past_and_prefers_dated_items():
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
const schedule = model.futureSchedule(data, '2026-12-24', {includeEstimates:true});
assert.equal(schedule.length,12);
assert.equal(schedule[0].total_krw,200);
assert.equal(schedule[1].period,'2027-01');
assert.equal(schedule[1].total_krw,40);
assert.equal(schedule[1].items[0].basis_label,'Yahoo 배당 이력');
assert.equal(schedule[1].items[0].per_share_orig,4);
assert.equal(model.futureSchedule(data, '2026-12-24').reduce((n,r)=>n+r.total_krw,0),0);
const official = {holding_dividends:[
  {code:'A',name:'A',currency:'KRW',quantity:10,forecast_source:{
    structured_decision_disclosure:{structured_verification:true,confirmed_amount:true,confirmed_payment_date:true,
      payment_date:'2027-01-15',ordinary_cash_dps_krw:120,receipt_no:'D1'}}},
  {code:'B',name:'B',currency:'KRW',quantity:5,forecast_source:{kind_etf_distributions:[
    {confirmed_amount:true,confirmed_payment_date:true,payment_date:'2026-12-25',amount_per_unit_krw:20},
    {confirmed_amount:true,confirmed_payment_date:false,payment_date:'2027-02-01',amount_per_unit_krw:999}]}}
], monthly_schedule:[]};
const confirmed = model.futureSchedule(official,'2026-12-24');
assert.equal(confirmed[0].total_krw,0); // KIND is excluded from dividend lookup
assert.equal(confirmed[1].total_krw,1200);
assert.equal(confirmed[2].total_krw,0);
const windowData = {holding_dividends:[{code:'C',currency:'KRW',quantity:5,forecast_source:{
  structured_decision_disclosure:{structured_verification:true,confirmed_amount:true,
    confirmed_payment_date:false,record_date:'2026-12-01',ordinary_cash_dps_krw:20,
    payment_window:{start:'2026-12-01',end:'2026-12-31'}}}}],monthly_schedule:[]};
assert.equal(model.futureSchedule(windowData,'2026-12-24',{includeEstimates:true})[0].total_krw,100);
assert.equal(model.futureSchedule(windowData,'2026-12-24')[0].total_krw,100);
assert.equal(model.futureSchedule(windowData,'2026-12-24')[0].items[0].estimated_payment_date,'2026-12-31');
assert.equal(JSON.stringify(data),before);
'''
    subprocess.run(['node', '-e', script, str(ROOT / 'app/static/wealth-dividend-forecast-model.js')], check=True)
