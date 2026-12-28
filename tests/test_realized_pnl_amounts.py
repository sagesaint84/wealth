import shutil
import subprocess
from pathlib import Path

import pytest


def test_realized_pnl_amounts_preserve_currency_and_property_calculation():
    if not shutil.which("node"):
        pytest.skip("Node is required")
    script = r"""
const assert = require('node:assert/strict');
global.window = {};
require(process.argv[1]);
const read = window.WealthRealizedPnlAmounts.read;
function form(values) {
  return {querySelector(selector) {
    const key = selector.match(/name='([^']+)'/)[1];
    return key in values ? {value: String(values[key])} : null;
  }};
}
let r = read(form({pnl: '-12.5', asset_type:'stock'}), {currVal:'USD', fxVal:1300});
assert.equal(r.pnlKrwVal, -16250);
assert.equal(r.pnlVal, -12.5);
r = read(form({pnl:'', asset_type:'real_estate', re_purchase_price:100,
  re_sell_price:130, re_expenses:5}), {currVal:'KRW', fxVal:1});
assert.equal(r.pnlVal, 25);
assert.equal(r.pnlKrwVal, 25);
assert.equal(r.isRealEstate, true);
r = read(form({pnl:'0', pnl_krw:0, asset_type:'ipo'}), {currVal:'KRW', fxVal:1});
assert.equal(r.pnlInputStr, '0');
assert.equal(r.isIpoVal, true);
"""
    source = Path(__file__).resolve().parents[1] / "app/static/wealth-realized-pnl-amounts.js"
    subprocess.run(["node", "-e", script, source.as_posix()], check=True)
