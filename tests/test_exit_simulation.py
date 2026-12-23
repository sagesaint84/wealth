"""Exit simulation calculation and account isolation."""
import shutil
import subprocess
from pathlib import Path

import pytest


def test_exit_simulation_model():
    if not shutil.which("node"):
        pytest.skip("Node is required")
    root = Path(__file__).resolve().parents[1]
    subprocess.run(["node", "-e", r"""
const assert=require('node:assert/strict');
global.window={};
require('./app/static/wealth-dashboard-account-scope.js');
require('./app/static/wealth-exit-simulation-model.js');
const m=window.WealthExitSimulationModel;
const p={accounts:[{id:'A',cash_krw:1000,cash_usd:0},{id:'B',cash_krw:0}],
 fxRates:{USD:1400},holdings:[
 {id:'1',account_id:'A',quantity:10,avg_price:100,current_price:120,currency:'KRW'},
 {id:'2',account_id:'A',quantity:5,avg_price:10,current_price:8,currency:'USD',sellable_quantity:2},
 {id:'3',account_id:'B',quantity:2,avg_price:1,current_price:2,currency:'KRW'}]};
const s=m.prepare(p,'A');assert.equal(s.holdings.length,2);
const r=m.calculate(s,{'1':3,'2':99},1,0);
assert.equal(r.rows[1].quantity,2);assert.equal(r.gain,60);assert.equal(r.loss,-5600);
assert.equal(r.proceeds,22760);assert.equal(r.costs,227.6);
assert.equal(r.equity,58200);assert.equal(r.afterEquity,57972.4);
assert.equal(r.remaining,140-8400);assert.equal(m.prepare(p,'missing'),null);
p.fxRates={};const incomplete=m.calculate(m.prepare(p,'A'),{});
assert.equal(incomplete.complete,false);assert.equal(incomplete.equity,null);
"""], cwd=root, check=True)
