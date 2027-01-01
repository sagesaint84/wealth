import shutil
import subprocess
from pathlib import Path

import pytest


def test_dividend_screen_model_contract():
    if not shutil.which("node"):
        pytest.skip("Node is required")
    model = Path(__file__).resolve().parents[1] / "app/static/wealth-dividend-screen-model.js"
    script = r"""
const assert = require('node:assert/strict');
global.window = {};
require(process.argv[1]);
const m = window.WealthDividendScreenModel;
assert.equal(m.disclosureStatus({}), '');
assert.equal(m.disclosureStatus({status:'missing_api_key'}), 'OpenDART API 키 미설정');
assert.equal(m.disclosureStatus({status:'opendart_unavailable', opendart_failure_reasons:['http_403','dart_013'], stock_rights_status:'partial'}),
  'OpenDART HTTP 403 접근 거부, OpenDART 코드 013 · 공공데이터 권리일정 조회 실패');
assert.equal(m.disclosureStatus({status:'official_enrichment_failed'}), '공시 자료 처리 실패');

assert.equal(m.scopeYear({from:'2025-12-01',to:'2026-01-01'}), 'all');
assert.equal(m.scopeYear({from:'2026-01-01',to:'2026-12-31'}), '2026');
assert.deepEqual(m.scopeAction({year:'2026', selectedYear:'2025', mode:'actual', hasActual:true}), {changed:true, action:'loadActual'});
assert.equal(m.scopeAction({year:'2026', selectedYear:'2026', mode:'actual', hasActual:true}).action, 'renderActual');
assert.equal(m.scopeAction({year:'2026', selectedYear:'2026', mode:'estimated', hasEstimated:false}).action, 'none');
const estimate = m.estimatedSummary({monthly_schedule:[], holding_dividends:[{annual_payout_krw:120}], monthly_avg_dividend_krw:0}, [{owner:'A'},{owner:'B'}], 'A', 1200, [{total_krw:120}]);
assert.equal(estimate.totalAnnual, 120);
assert.equal(estimate.monthlyAvg, 10);
assert.equal(estimate.payingCount, 1);
assert.equal(estimate.totalHoldings, 1);
assert.equal(m.estimatedDetail({holding_dividends:[{code:'A',annual_payout_krw:120}]}, [], null, String).items[0].payout_krw, 120);
assert.deepEqual(m.estimatedDetail({}, [{month:2,items:[{code:'B'}],total_krw:30}], 2, String).items, [{code:'B'}]);
const records = [{code:'A',amount_krw:90,tax_estimate:{gross_amount_krw:100,estimated:false}}, {code:'B',amount_krw:10}];
const summary = m.actualSummary({records, filteredRecords:[records[0]], periodLabel:'2026년', monthLabel:'', money:String});
assert.equal(summary.divTotalAnnual, '100');
assert.equal(summary.divYield, '90');
assert.equal(summary.divMonthlyAvg, '0');
assert.equal(summary.divPayingCount, '90');
assert.equal(summary.divTotalHoldings, '선택 기간 입금액');
const complete = m.actualSummary({records:[records[0]], filteredRecords:records, periodLabel:'2026년', monthLabel:'', money:String});
assert.equal(complete.divYield, '100');
const forecast = m.forecastBreakdown([{total_krw:1000,items:[
  {code:'005930',currency:'KRW',payout_krw:400},
  {code:'ABC',currency:'USD',payout_krw:250},
  {code:'000001',currency:'KRW',payout_krw:200},
]}], [{code:'005930',high_dividend_qualification:{status:'official_qualified',correction_review:'latest_kind_listing'}}]);
assert.deepEqual(forecast, {high:400,general:250,pending:350});
assert.deepEqual(m.cardBreakdown(forecast), {high:400,general:600});
assert.deepEqual(m.cardBreakdown({high:400,general:250,pending:0}), {high:400,general:250});
assert.deepEqual(m.cardBreakdown({high:750,general:250,pending:0}), {high:750,general:250});
const actual = m.actualBreakdown([
  {amount_krw:900,_high_dividend_auto:true,tax_estimate:{gross_amount_krw:1000,high_dividend_applied_amount_krw:600}},
  {amount_krw:100,high_dividend_status:'일반과세'},
  {amount_krw:50,high_dividend_status:'공시 확인 대기'},
  {amount_krw:10,income_type:'account_interest',high_dividend_status:'일반과세'},
]);
assert.deepEqual(actual, {high:540,general:460,pending:50});
"""
    subprocess.run(["node", "-e", script, str(model)], check=True)
