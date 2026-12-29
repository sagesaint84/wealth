"""Tax workspace uses existing product history and scoped in-memory scenarios."""
from tests.test_trade_journal_modules_m271 import run_js
from tests.test_settings_surface_chrome import chrome_preview, start, loaded


def test_tax_progressive_and_financial_comparison():
    run_js("""
load('wealth-tax-workspace-model.js');
const m=window.WealthTaxWorkspaceModel;
assert.equal(m.progressive(14000000),840000);
assert.equal(m.progressive(50000000),6240000);
assert.equal(m.progressive(0),0);
const a=m.annual({business:50000000,interest:20000000});
assert.equal(a.aggregate,false);
const b=m.annual({business:50000000,interest:20000001});
assert.equal(b.aggregate,true);
assert.ok(b.national>=m.progressive(50000000)+20000001*.14-1);
assert.ok(m.annual({business:50000000,deduction:10000000}).national<a.national);
""")


def test_tax_workspace_tabs_and_calculation(chrome_preview):
    call,evaluate=start(chrome_preview,1280)
    loaded(evaluate)
    evaluate("""
window.__taxPanel=document.createElement('div');document.body.append(__taxPanel);
WealthTaxWorkspaceView.render({panel:__taxPanel,owner:'예시',accounts:[],insurances:[],app:{}});
__taxPanel.querySelector('[data-tax-tab=annual]').click();
__taxPanel.querySelector('#taxYear').value='2025';__taxPanel.querySelector('#taxYear').dispatchEvent(new Event('change'));
__taxPanel.querySelector('[name=business]').value='50000000';
__taxPanel.querySelector('#taxEstimateForm').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
""")
    assert evaluate("__taxPanel.querySelector('#taxResult').textContent.includes('6,240,000')")
    evaluate("__taxPanel.querySelector('[data-tax-tab=history]').click();__taxPanel.querySelector('[data-tax-tab=annual]').click()")
    assert evaluate("__taxPanel.querySelector('[name=business]').value") == "50000000"

def test_tax_history_uses_scoped_existing_models():
    run_js("""
load('wealth-tax-workspace-model.js');
load('wealth-insurance-form-model.js');
load('wealth-pension-tax-model.js');
const data=window.WealthTaxWorkspaceModel.history([
 {owner:'a',insurance_type:'yellow_umbrella',income_bracket:'over_100m',marginal_tax_rate:41.8,
  yearly_contributions:[{year:2025,deposit:2400000,is_deductible:true}]},
 {owner:'b',insurance_type:'yellow_umbrella',yearly_contributions:[{year:2025,deposit:9999999}]}
],[],'a',window.WealthPensionTaxModel,window.WealthInsuranceFormModel);
assert.equal(data.products.length,1);
assert.equal(data.products[0].saved,836000);
assert.equal(data.products[0].deposit,2400000);
""")

def test_tax_workspace_mobile_and_legacy_tools(chrome_preview, tmp_path):
    call,evaluate=start(chrome_preview,390)
    loaded(evaluate)
    evaluate("location.hash='#assets'")
    from tests.test_account_reorder_runtime import wait_for
    wait_for(evaluate,"document.querySelector('.wealth-workspace').dataset.activeView==='assets'")
    evaluate("""
const root=document.getElementById('catPanelTax');
root.style.display='block';
document.querySelector('[data-cat=tax]')?.click();
window.__liveTax=document.getElementById('assetTaxInformation')||root.appendChild(document.createElement('div'));
WealthTaxWorkspaceView.render({panel:__liveTax,owner:'예시',accounts:[],insurances:[],app:{}});
""")
    assert evaluate("!!__liveTax.querySelector('[data-tax-tab=history]')")
    evaluate("__liveTax.querySelector('[data-tax-tab=annual]').click()")
    assert evaluate("!!__liveTax.querySelector('#taxLegacyTools')")
    assert evaluate("__liveTax.querySelector('.tax-fields').getBoundingClientRect().width<390")
    evaluate("__liveTax.querySelector('[data-tax-tab=history]').click()")
    assert evaluate("!__liveTax.querySelector('#taxResult').textContent.includes('NaN')")
    import os
    if os.environ.get("WEALTH_TAX_EVIDENCE"):
        import base64
        from pathlib import Path
        target=Path("docs/mockups/tax-redesign/implemented")
        target.mkdir(parents=True,exist_ok=True)
        evaluate("__liveTax.scrollIntoView({block:'start'})")
        (target/"mobile.png").write_bytes(base64.b64decode(call("Page.captureScreenshot",{"format":"png"})["data"]))


def test_national_pension_history_without_tax_analysis():
    run_js("""
load('wealth-tax-workspace-model.js');
load('wealth-insurance-form-model.js');
load('wealth-pension-tax-model.js');
const data=window.WealthTaxWorkspaceModel.history([{owner:'a',insurance_type:'national_pension',yearly_contributions:[{year:2026,deposit:7387080}]}],[],'a',window.WealthPensionTaxModel,window.WealthInsuranceFormModel);
assert.equal(data.products[0].deposit,7387080);
assert.equal(data.products[0].unknown,true);
assert.equal(data.years[0].values['국민연금'],null);
""")

def test_national_pension_history_uses_person_year_results():
    run_js("""
load('wealth-tax-workspace-model.js');
const m=window.WealthTaxWorkspaceModel;
const pension={calculateOwnerYearPensionTaxBenefits:()=>({cumulative:{byOwnerYear:{}}})};
const data=m.history([
 {owner:'아빠',insurance_type:'national_pension',yearly_contributions:[{year:2025,deposit:6000000}]},
 {owner:'아빠',insurance_type:'national_pension',yearly_contributions:[{year:2025,deposit:1000000}]},
 {owner:'엄마',insurance_type:'national_pension',yearly_contributions:[{year:2025,deposit:1000000}]}
],[],'모두',pension,{}, {}, {'아빠:2025':{status:'estimated',total:2830528}});
assert.equal(data.products[0].deposit,8000000);
assert.equal(data.products[0].saved,2830528);
assert.equal(data.products[0].unknown,true);
assert.equal(data.estimates.length,1);
""")


def test_national_estimate_panel_uses_saved_values(chrome_preview):
    call, evaluate = start(chrome_preview, 1280)
    loaded(evaluate)
    evaluate("""
const originalFetch=window.fetch.bind(window);
window.fetch=(url,options)=>String(url).includes('/national-pension-estimates') ?
 Promise.resolve(new Response(JSON.stringify(Object.fromEntries([2025,2026].map(year=>[year,{
   year,settings:{},status:'unknown',eligible:null,total:null,brackets:[{lower:150000000,upper:300000000,rate:38,representative:225000000}]
 }]))),{status:200,headers:{'Content-Type':'application/json'}})) : originalFetch(url,options);
window.__npPanel=document.createElement('div');document.body.append(__npPanel);
WealthTaxWorkspaceView.render({panel:__npPanel,owner:'아빠',accounts:[],insurances:[
 {owner:'아빠',insurance_type:'national_pension',yearly_contributions:[{year:2025,deposit:6771600}]}
],app:{}});
""")
    from tests.test_account_reorder_runtime import wait_for
    wait_for(evaluate, "!!__npPanel.querySelector('[name=taxable_before]')")
    assert evaluate("__npPanel.querySelector('[name=taxable_before]').value") == ""
    evaluate("""
const bracket=__npPanel.querySelector('[name=bracket]');
bracket.value='225000000';bracket.dispatchEvent(new Event('change'));
""")
    assert evaluate("__npPanel.querySelector('[name=taxable_before]').value") == "225000000"
