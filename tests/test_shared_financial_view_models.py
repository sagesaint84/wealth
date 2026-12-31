from pathlib import Path
import json
import shutil
import subprocess

import pytest


@pytest.mark.skipif(not shutil.which("node"), reason="Node is required")
def test_shared_financial_view_models():
    static = Path(__file__).resolve().parents[1] / "app/static"
    files = [str(static / name) for name in (
        "wealth-dashboard-owner-model.js", "wealth-dividend-record-fields.js",
        "wealth-calendar-model.js", "wealth-heatmap-model.js",
    )]
    script = """
    const fs = require('fs'), vm = require('vm'), assert = require('assert');
    const window = {};
    const context = vm.createContext({window});
    for (const file of FILES) vm.runInContext(require(require('node:path').resolve('tests/static-asset-source.cjs')).readFileSync(file, 'utf8'), context);
    const cash = window.WealthDashboardOwnerModel.accountCashKrw;
    assert.strictEqual(cash({cash_total_krw: 0, cash_known_currencies: []}), null);
    assert.strictEqual(cash({cash_total_krw: 0, cash_known_currencies: ['KRW']}), 0);
    assert.strictEqual(cash({cash_krw: 100, cash_usd: 2}, {USD: 1300}), 2700);
    assert.strictEqual(cash({cash_usd: 2}, {}), null);
    const form = {elements: {namedItem: key => ({value: ({capital_dividend_mode:'HIGH_DIVIDEND',
        estimated_tax_rate:'15.4', tax:''})[key]})}};
    const tax = window.WealthDividendRecordFields.dividendRecordTaxInputs(form);
    assert.strictEqual(tax.high_dividend_mode, 'MANUAL_ON');
    assert.strictEqual(tax.estimated_tax_rate, 0.154);
    assert.strictEqual(tax.tax, null);
    assert.ok(window.WealthCalendarModel.groupByDate([{date:'2026-01-01'}])['2026-01-01'].length === 1);
    assert.ok(typeof window.WealthHeatmapModel.groupHoldings === 'function');
    const heat = window.WealthHeatmapModel;
    const item = {rate:12, day_change_rate:3, period_changes:{'1W':0,'1M':-8}};
    assert.strictEqual(heat.selectedRate(item,'1W'), 0);
    assert.strictEqual(heat.selectedRate(item,'1M'), -8);
    assert.strictEqual(heat.selectedRate(item,'1Y'), null);
    assert.strictEqual(heat.selectedRate(item,'1D'), 3);
    assert.strictEqual(heat.selectedRate(item,'TOTAL'), 12);
    assert.strictEqual(heat.getEffectiveCap('1W','auto',[item]), 15);
    assert.strictEqual(heat.getEffectiveCap('1M','auto',[item]), 8);
    assert.strictEqual(heat.getEffectiveCap('1M',25,[item]), 25);
    assert.strictEqual(heat.selectedRate({selected_rate:0,rate:12},'TOTAL'), 0);

    """.replace("FILES", json.dumps(files))
    subprocess.run(["node"], input=script, text=True, check=True, capture_output=True)
