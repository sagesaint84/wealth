import shutil
import subprocess
from pathlib import Path

import pytest

from tests.test_account_reorder_runtime import chrome_preview


def test_real_estate_screen_contract():
    if not shutil.which("node"):
        pytest.skip("Node is required")
    model = Path(__file__).resolve().parents[1] / "app/static/wealth-real-estate-screen-model.js"
    script = r"""
const assert = require('node:assert/strict');
global.window = {};
require(process.argv[1]);
const build = window.WealthRealEstateScreenModel.buildScreen;
const props = [
  {id:'a', property_type:'own', owner:'아빠', ownerships:[{owner:'아빠',ratio:60},{owner:'엄마',ratio:40}],
    purchase_price:100, current_price:200, linked_loan_ids:['l']},
  {id:'b', property_type:'rental', owner:'엄마', purchase_price:50, current_price:80, deposit_amount:20},
  {id:'c', property_type:'lease', owner:'아빠', deposit_amount:30}
];
const sold = [{id:'s', owner:'아빠', purchase_price:100, sell_price:130, pnl_krw:30}];
const args = {rawRealEstates:props, rawSoldRealEstates:sold, loans:[{id:'l',current_balance:50}], currentRealEstateSubtab:'all'};
const screen = build({...args, owner:'아빠'});
assert.equal(screen.summary.totalREVal, 120);
assert.equal(screen.summary.totalPurchaseVal, 60);
assert.equal(screen.summary.totalLinkedLoanBalance, 30);
assert.equal(screen.summary.totalTenantDeposit, 30);
assert.equal(screen.summary.totalSoldPnl, 30);
assert.equal(screen.displayList.length, 2);
assert.equal(build({...args,owner:'엄마',currentRealEstateSubtab:'rental'}).displayList.length, 1);
assert.equal(build({...args,owner:'모두',currentRealEstateSubtab:'sold'}).displayList.length, 1);
assert.equal(build({owner:'모두',rawRealEstates:[],rawSoldRealEstates:[],loans:[],currentRealEstateSubtab:'all'}).summary.totalREVal, 0);
assert.equal(props[0]._shareRatio, undefined);
"""
    subprocess.run(["node", "-e", script, str(model)], check=True)

def test_real_estate_form_payload_browser(chrome_preview):
    from tests.test_dialog_system_chrome import GUARD
    from tests.test_settings_surface_chrome import start
    _, evaluate = start(chrome_preview, 1280, GUARD)
    result = evaluate(r"""(async () => {
      const feedback = window.WealthOperationFeedback;
      const original = feedback;
      const form = document.getElementById('realEstateForm');
      const dialog = document.getElementById('realEstateDialog');
      let captured;
      window.WealthOperationFeedback = {...feedback, saveJsonForm: async (_app, payload, options) => { captured = {payload, options}; }};
      try {
        window.openRealEstateDialog(null);
        if (!dialog.open) throw Error('dialog did not open');
        form.querySelector('[name="name"]').value = '합성 부동산';
        form.querySelector('[name="purchase_price"]').value = '100';
        form.querySelector('[name="current_price"]').value = '150';
        document.getElementById('reIsJointCheck').checked = false;
        form.dispatchEvent(new Event('submit', {bubbles:true, cancelable:true}));
        await Promise.resolve();
        return {name:captured?.payload.name, purchase:captured?.payload.purchase_price,
          current:captured?.payload.current_price, joint:captured?.payload.is_joint_ownership,
          endpoint:captured?.options.endpoint};
      } finally {
        window.WealthOperationFeedback = original;
        if (dialog.open) dialog.close();
      }
    })()""")
    assert result == {"name": "합성 부동산", "purchase": 100, "current": 150,
                      "joint": False, "endpoint": "/api/real-estates"}

def test_real_estate_market_ignores_stale_response():
    if not shutil.which("node"):
        pytest.skip("Node is required")
    controller = Path(__file__).resolve().parents[1] / "app/static/wealth-real-estate-market-controller.js"
    script = r"""
const assert = require('node:assert/strict');
global.window = {WealthOperationFeedback:{setButtonPending(){}}};
require(process.argv[1]);
const fields = {
  '#reNameInput':{value:'A'}, '#reExclusiveArea':{value:'84'},
  '#reKbComplexNo':{value:''}, '#reFetchKbBtn':{}
};
let resolve;
const app = {$:key=>fields[key], api:()=>new Promise(r=>resolve=r)};
const market = window.WealthRealEstateMarketController.create(app, {}, ()=>{});
(async()=>{
  const pending = market.fetchKbMarketPrice();
  fields['#reNameInput'].value = 'B';
  resolve({ok:true, complex_no:'old', types:[{deal_avg:100}]});
  await pending;
  assert.equal(fields['#reKbComplexNo'].value, '');
  assert.deepEqual(market.getKbTypes(), []);
})().catch(e=>{console.error(e);process.exitCode=1;});
"""
    subprocess.run(["node", "-e", script, str(controller)], check=True)
