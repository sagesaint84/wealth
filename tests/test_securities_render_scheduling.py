"""Actual controller scheduling with synthetic data; no app or production stores."""
import json
from pathlib import Path
import subprocess
from tests.static_asset_source import read_static_bundle


ROOT = Path(__file__).resolve().parents[1]
STATIC = ROOT / "app/static"


def run_node(body, *assets):
    sources = "\n".join(
        f"vm.runInThisContext({json.dumps(read_static_bundle(STATIC / asset))});"
        for asset in ("wealth-format.js", *assets)
    )
    script = "const assert=require('node:assert/strict'),vm=require('node:vm');globalThis.window=globalThis;globalThis.addEventListener=()=>{};\n"
    result = subprocess.run(
        ["node"], input=script + sources + "\n" + body, cwd=ROOT,
        capture_output=True, text=True, encoding="utf-8", timeout=30,
    )
    assert result.returncode == 0, result.stdout + result.stderr


HARNESS = r"""
const listeners=new Map(),shown=new Set(),paints=[],retained={};
globalThis.document={getElementById:id=>({querySelectorAll:()=>[],getClientRects:()=>shown.has(id)?[{}]:[]})};
globalThis.addEventListener=(name,fn)=>{if(!listeners.has(name))listeners.set(name,[]);listeners.get(name).push(fn);};
const emit=(type,detail)=>{for(const fn of listeners.get(type)||[])fn({type,detail});};
globalThis.dispatchEvent=event=>emit(event.type,event.detail);
globalThis.CustomEvent=class{constructor(type,options){this.type=type;this.detail=options.detail;}};
const app={currentOwner:'A',renderSummary(){},renderInvestmentView(){},
 renderAccounts:rows=>paints.push(['securities',rows[0].id]),
 retainDashboardData:data=>{retained.bank=data.bank_accounts;retained.insurance=data.insurance_accounts;retained.property=data.real_estates;},
 paintBanking:o=>paints.push(['banking',retained.bank[0].id,o]),
 paintInsurance:o=>paints.push(['insurance',retained.insurance[0].id,o]),
 paintRealEstate:o=>paints.push(['property',retained.property[0].id,o]),
 renderAssetTaxInformation:()=>paints.push(['tax',retained.insurance[0].id]),
};
const controller=WealthDashboardController.create(app);
const data=id=>({accounts:[{id}],bank_accounts:[{id}],insurance_accounts:[{id}],real_estates:[{id}]});
"""


def test_hidden_panels_keep_latest_owner_data_and_paint_once_on_entry():
    run_node(HARNESS + r"""
shown.add('catPanelSecurities');controller.render(data('first'));
assert.deepEqual(paints,[['securities','first']]);
assert.equal(retained.bank[0].id,'first');assert.equal(retained.insurance[0].id,'first');
assert.equal(retained.property[0].id,'first');
assert.equal(WealthDashboardData.read().source.accounts[0].id,'first');
assert.equal(WealthDashboardData.read().view,app.dashboard);
shown.clear();app.currentOwner='B';controller.render(data('latest'));
assert.equal(paints.length,1);assert.equal(app.dashboard.accounts[0].id,'latest');
assert.equal(WealthDashboardData.read().owner,'B');
shown.add('catPanelBanking');emit('wealth:asset-category');
assert.deepEqual(paints.at(-1),['banking','latest','B']);
emit('wealth:view');assert.equal(paints.length,2,'unchanged entry must not repaint');
shown.clear();shown.add('catPanelSecurities');emit('wealth:view');
assert.deepEqual(paints.at(-1),['securities','latest']);
shown.clear();shown.add('catPanelInsurance');emit('wealth:assets-ready');
assert.deepEqual(paints.at(-1),['insurance','latest','B']);
shown.clear();shown.add('catPanelRealEstate');emit('wealth:asset-category');
assert.deepEqual(paints.at(-1),['property','latest','B']);
shown.clear();shown.add('catPanelTax');emit('wealth:asset-category');
assert.deepEqual(paints.at(-1),['tax','latest']);
controller.render(data('updated-tax'));assert.deepEqual(paints.at(-1),['tax','updated-tax']);
""", "wealth-dashboard-controller.js")


def test_logout_discards_deferred_paints_and_stale_session_cannot_flush():
    run_node(HARNESS + r"""
let valid=true;window.WealthAuthSession={isCurrent:()=>valid};
controller.render(data('old-session'));
emit('wealth:auth-session');
assert.notEqual(WealthDashboardData.read(),null,'missing payload must not erase a valid session');
valid=false;
shown.add('catPanelSecurities');emit('wealth:view');assert.equal(paints.length,0);
emit('wealth:auth-session',{authenticated:false});valid=true;emit('wealth:view');
assert.equal(paints.length,0,'logout must discard pending data');
assert.equal(WealthDashboardData.read(),null);
controller.render(data('new-session'));assert.deepEqual(paints,[['securities','new-session']]);
""", "wealth-dashboard-controller.js")


def test_real_feature_caches_update_without_hidden_view_work():
    run_node(r"""
const noPaint=()=>{throw Error('hidden view must not be built');};
globalThis.document={};
window.WealthBankingView={create:()=>({})};
window.WealthBankingListModel={prepareBankingLists:noPaint};
window.WealthInsuranceView={create:()=>({})};
window.WealthNationalPensionHistoryController={create:()=>({})};
window.WealthRealEstateView={create:()=>({})};
window.WealthRealEstateSaleController={create:()=>({})};
const app={$:()=>null};
const bank=WealthBankingListController.create(app);
const insurance=WealthInsurancePensionFeatureController.create(app);
const property=WealthRealEstateFeatureController.create(app);
for(const id of ['old','new']){
 const rows=[{id}];
 bank.replaceData(rows,rows,rows);
 insurance.replaceData(rows);
 property.replaceData(rows,[]);
 assert.equal(bank.rawBankAccounts,rows);assert.equal(bank.rawSavingsAccounts,rows);
 assert.equal(bank.rawLoanAccounts,rows);assert.equal(insurance.rawInsuranceAccounts,rows);
 assert.equal(property.rawRealEstates,rows);
}
""", "wealth-banking-list-controller.js", "wealth-insurance-pension-feature-controller.js",
             "wealth-real-estate-feature-controller.js")


def test_data_publication_follows_cache_ingest_and_preserves_legacy_portfolio_scope():
    run_node(HARNESS + r"""
const raw={accounts:[{id:'A'},{id:'B'}]},view=data('B');app.rawDashboard=raw;app.currentOwner='B';
let published=null,legacy=null;
addEventListener('wealth:dashboard-data',({detail})=>{
 assert.equal(retained.bank,view.bank_accounts,'ingest must precede publication');published=detail;
});
addEventListener('wealth:portfolio',({detail})=>{legacy=detail;});
controller.render(view);
assert.equal(published.source,raw);assert.equal(published.view,view);assert.equal(published.owner,'B');
assert.equal(legacy.accounts,view.accounts);
assert.deepEqual(Object.keys(legacy).sort(),['accounts','fxRates','holdings','owner']);
""", "wealth-dashboard-controller.js")
