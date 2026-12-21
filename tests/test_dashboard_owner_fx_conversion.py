from pathlib import Path
import subprocess


ROOT = Path(__file__).resolve().parents[1]


def test_dashboard_owner_models_convert_usd_with_supplied_fx_rate():
    script = r'''
const assert = require('node:assert/strict');
const fs = require('node:fs');
globalThis.window = {};
eval(require(require('node:path').resolve('tests/static-asset-source.cjs')).readFileSync(process.argv[1], 'utf8'));
const model = window.WealthDashboardOwnerModel;
const holdings = [{
  name: 'QQQM', code: 'QQQM', currency: 'USD', sector: '미국 대표지수',
  market_value: 1, market_value_krw: 1400, cost_value_krw: 1300, profit_krw: 100,
}];
const accounts = [{cash_usd: 2}];
const fx = {USD: 1400};

const byName = Object.fromEntries(model.computeFilteredClassifications(holdings, accounts, fx)
  .map(row => [row.name, row]));
assert.equal(byName['현금·예수금'].market_value_krw, 2800);
assert.equal(byName['해외ETF'].market_value_krw, 1400);

const sectors = Object.fromEntries(model.computeFilteredSectors(holdings, accounts, fx)
  .map(row => [row.name, row]));
assert.equal(sectors['현금·예수금'].market_value_krw, 2800);

const currency = model.computeFilteredCurrencySummary(holdings, accounts, fx);
assert.equal(currency.USD.market_value, 3);
assert.equal(currency.USD.market_value_krw, 4200);

const fallback = Object.fromEntries(model.computeFilteredSectors([], [{cash_usd: 1}], {})
  .map(row => [row.name, row]));
assert.equal(fallback['현금·예수금'].market_value_krw, 1385);
'''
    result = subprocess.run(
        ['node', '-e', script, str(ROOT / 'app/static/wealth-dashboard-owner-model.js')],
        capture_output=True, text=True, timeout=15,
    )
    assert result.returncode == 0, result.stderr
