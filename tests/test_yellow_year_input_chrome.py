import subprocess
from pathlib import Path

from tests.test_account_reorder_runtime import chrome_preview, wait_for
from tests.test_settings_surface_chrome import start


def test_yellow_year_model():
    root = Path(__file__).resolve().parents[1]
    subprocess.run(["node", "-e", r"""
const assert = require('node:assert/strict');
global.window = {};
require('./app/static/wealth-insurance-form-model.js');
const m = window.WealthInsuranceFormModel;
assert.equal(m.nextYellowYear([{year:'2016'},{year:'2025'},{year:'2020'}],2026),2026);
assert.equal(m.nextYellowYear([],2026),2026);
const years = [{year:'2016'},{year:'2026'},{year:'2025'}];
assert.deepEqual(m.sortYellowYearsForDisplay(years).map(r=>r.year),['2026','2025','2016']);
assert.deepEqual(years.map(r=>r.year),['2016','2026','2025']);
assert.deepEqual(m.validateYellowYears([{year:'2026',deposit:'0',is_deductible:false}]),
 [{year:'2026',deposit:0,is_deductible:false}]);
assert.throws(()=>m.validateYellowYears([{year:'2026',deposit:1},{year:'2026',deposit:2}]));
assert.throws(()=>m.validateYellowYears([{year:'20',deposit:1}]));
assert.throws(()=>m.validateYellowYears([{year:'2026',deposit:''}]));
"""], cwd=root, check=True)


def test_yellow_year_add_and_typing(chrome_preview):
    call, evaluate = start(chrome_preview, 1280, "")
    wait_for(evaluate, "WealthStartup.canRead()")
    evaluate("""openInsuranceAccountDialog({id:'synthetic-yellow',insurance_type:'yellow_umbrella',
      product_name:'테스트',yearly_contributions:[{year:'2016',deposit:2400000,is_deductible:true},
      {year:'2025',deposit:2400000,is_deductible:true}]});document.getElementById('addYuYearlyBtn').click()""")
    assert evaluate("document.activeElement.value") == "2026"
    assert evaluate("[...document.querySelectorAll('.yu-yearly-year')].map(e=>e.value)") == ["2026","2025","2016"]
    evaluate("document.activeElement.select()")
    call("Input.insertText", {"text":"2027"})
    assert evaluate("document.activeElement.value") == "2027"
    evaluate("""window.__yellowWrites=[];const previous=window.fetch;window.fetch=async (url,options={})=>{
      if(String(url).endsWith('/api/insurance-accounts')&&options.method==='POST'){
        __yellowWrites.push(JSON.parse(options.body));return {ok:true,status:200,json:async()=>({message:'ok'})};
      }return previous(url,options);
    };document.getElementById('insuranceAccountForm').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}))""")
    wait_for(evaluate, "__yellowWrites.length===1")
    assert evaluate("__yellowWrites[0].yearly_contributions[0].year") == "2027"


def test_yellow_card_shows_latest_year_first(chrome_preview):
    call, evaluate = start(chrome_preview, 1280, "")
    wait_for(evaluate, "WealthStartup.canRead()")
    years = evaluate("""(() => {
      const rows = ['2016','2025','2026'].map(year => ({year,deposit:2400000,is_deductible:true}));
      renderInsurance([{id:'synthetic-yellow',insurance_type:'yellow_umbrella',product_name:'테스트',
        owner:'모두',yearly_contributions:rows}], '모두');
      return Array.from(document.querySelectorAll('#insuranceGrid .insurance-yearly-history strong'))
        .map(node=>node.textContent).filter(text=>/^\\d{4}년/.test(text));
    })()""")
    assert years == ['2026년:', '2025년:', '2016년:']
