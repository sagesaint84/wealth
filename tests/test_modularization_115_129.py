"""Synthetic component contracts; no app database, broker or updater connection."""
import json
from html.parser import HTMLParser
from pathlib import Path
import subprocess

import pytest

from app.services.broker_holdings_sync import legacy_provider_float, required_finite_number

ROOT = Path(__file__).resolve().parents[1]
STATIC = ROOT / 'app/static'


def run_js(source):
    prelude = r'''
const assert=require('node:assert/strict'),path=require('node:path');
const read=require('./tests/static-asset-source.cjs').readFileSync;
globalThis.window={};globalThis.document={getElementById:()=>null};
function load(name){(0,eval)(read(path.join('app/static',name),'utf8'));}
'''
    result = subprocess.run(['node'],input=prelude+'\n(async()=>{\n'+source+'\n})().catch(error=>{console.error(error);process.exitCode=1;});',
                            text=True,encoding="utf-8",capture_output=True,cwd=ROOT,timeout=20)
    assert result.returncode == 0, result.stderr


def test_feedback_recovery_clears_only_its_own_channel():
    run_js(r'''
load('wealth-update-feedback-state.js');const state=window.WealthUpdateFeedbackState.create();
state.set('permission','permission failed');state.set('operation','install failed');
state.clear('permission');assert.equal(state.value(),'install failed');
state.set('session','login required');state.clear('operation');assert.equal(state.value(),'login required');
state.reset();assert.equal(state.value(),'');state.set('permission','offline');state.clear('permission');assert.equal(state.value(),'');
''')


@pytest.mark.parametrize('status,code,denied',[(401,'DENIED',True),(403,'DENIED',True),(403,'ORIGIN_DENIED',False),(429,'OTHER',False),(429,'ORDER_RATE_LIMITED',False)])
def test_journal_transport_preserves_denial_and_rate_limit_contract(status,code,denied):
    run_js('const sample='+json.dumps({'status':status,'code':code,'denied':denied})+r''';
load('wealth-trade-journal-read-transport.js');let denied=0;
globalThis.fetch=async()=>({ok:false,status:sample.status,json:async()=>({code:sample.code})});
const request=window.WealthTradeJournalReadTransport.create({signal:new AbortController().signal,current:()=>true,label:code=>code,onDenied:()=>denied++});
await assert.rejects(request('/synthetic'),new RegExp(sample.status===429&&sample.code!=='ORDER_RATE_LIMITED'?'REQUEST_LIMITED':sample.code));
assert.equal(denied,Number(sample.denied));
''')


def test_journal_late_response_cannot_mutate_denied_state():
    run_js(r'''
load('wealth-trade-journal-read-transport.js');let denied=false;
globalThis.fetch=async()=>({ok:false,status:401,json:async()=>({code:'DENIED'})});
const request=window.WealthTradeJournalReadTransport.create({current:()=>false,label:value=>value,onDenied:()=>denied=true});
await assert.rejects(request('/synthetic'),/화면 변경/);assert.equal(denied,false);
''')


@pytest.mark.parametrize('readback_valid',[False,True])
def test_journal_write_requires_verified_readback(readback_valid):
    run_js('const valid='+str(readback_valid).lower()+r''';
load('wealth-trade-journal-record-mutations.js');let rendered=0;
const row={id:'one',revision:2,method:'unknown',memo:'',plan_id:null};let records=[];
const context={base:'/synthetic/',editorTicket:'editor',revision:5,label:code=>code,
 get records(){return records;},refreshJournal:async()=>{records=[{...row,revision:3,memo:valid?'new':'old'}];},filters(){},render(){rendered++;}};
const op={current:()=>true,request:async()=>({persisted:true,ids:['one']})};
const {saveRecord}=window.WealthTradeJournalRecordMutations.create(context);
if(valid){await saveRecord(op,row,{memo:'new'});assert.equal(rendered,1);}
else{await assert.rejects(saveRecord(op,row,{memo:'new'}),/WRITE_UNVERIFIED/);assert.equal(rendered,0);}
''')


def test_review_uses_live_busy_state_before_confirming():
    run_js(r'''
load('wealth-trade-journal-review-controller.js');let callbacks,writes=0;
const context={busy:false,family:()=> '모두',fixture:false,editorTicket:'editor',refreshNeeded:false,
 view:{reviewDialog(_title,options){callbacks=options;}},begin(){writes++;}};
const feature=window.WealthTradeJournalReviewController.create(context);feature.openReview('us','synthetic',{});
context.busy=true;assert.equal(await callbacks.saveValues(['ticket']),false);assert.equal(writes,0);
''')


def test_account_scope_and_legacy_link_resolution_keep_owner_boundaries():
    run_js(r'''
load('wealth-dashboard-account-scope.js');load('wealth-holding-account-model.js');
const accounts=[{id:'a',owner:'아빠',broker:'same',name:'계좌',account_type:'irp'},
 {id:'b',owner:'엄마',broker:'same',name:'계좌',account_type:'general'}];
const scope=window.WealthDashboardAccountScope;
assert.equal(scope.selectAccountsAndHoldings({accounts,holdings:[{account_id:'a'},{account_id:'b'}]},'아빠').holdings.length,1);
assert.equal(scope.accountCashKrw({cash_known_currencies:[]}),null);
assert.equal(scope.accountCashKrw({cash_krw:0}),0);
const model=window.WealthHoldingAccountModel.create({currentOwner:'아빠',rawDashboard:{accounts}});
assert.deepEqual(model.holdingEligibleAccounts().map(a=>a.id),['a']);
assert.equal(model.resolveHoldingDialogAccountSelection({owner:'엄마',broker:'same',account_name:'계좌'}).selectedId,'b');
''')


def test_common_currency_form_preserves_stored_dividend_amount():
    run_js(r'''
load('wealth-income-record-currency.js');load('wealth-income-form-lifecycle.js');load('wealth-dividend-form-async.js');load('wealth-dividend-record-form.js');
const form={currency:{value:'USD'},amount:{value:'10'},fx_rate:{value:'1400'},amount_krw:{value:0},_taxRecord:{amount:10,currency:'USD',fx_rate:1400,amount_krw:13999}};
const fields={dividendRecordForm:form,fxRateField:{style:{}},amountKrwField:{style:{}}};
document.getElementById=id=>fields[id];
const feature=window.WealthDividendRecordForm.create({dashboard:{fx_rates:{USD:1500}}});
feature.updateDivFormFields();assert.equal(form.amount_krw.value,13999);
form.amount.value='11';feature.updateDivFormFields();assert.equal(form.amount_krw.value,15400);
assert.equal(window.WealthIncomeRecordCurrency.rate({fx_rate:{value:''}},{}),1385);
assert.equal(fields.fxRateField.style.display,'flex');
''')


def test_plan_candidates_reject_other_owner_and_mismatched_currency():
    run_js(r'''
load('wealth-trade-journal-plan-model.js');
const accounts=[{id:'a',owner:'아빠',label:'A'},{id:'b',owner:'엄마',label:'B'}];
const rows=[{account_id:'a',market:'KRX',currency:'KRW',code:'005930'},
 {account_id:'b',market:'KRX',currency:'KRW',code:'005930'},
 {account_id:'a',market:'KRX',currency:'USD',code:'QQQM'}];
const result=window.WealthTradeJournalPlanModel.holdingTargets(rows,accounts,'아빠');
assert.equal(result.length,1);assert.equal(result[0].account_id,'a');
''')


@pytest.mark.parametrize('value,expected',[('1,234.50',1234.5),(' 5 ',5),('',0),(None,0),('invalid',0),(0,0)])
def test_shared_provider_coercion_preserves_compatibility(value,expected):
    assert legacy_provider_float(value) == expected


@pytest.mark.parametrize('value',[None,'','nan','Infinity','invalid'])
def test_required_financial_number_is_still_strict(value):
    with pytest.raises(ValueError):
        required_finite_number({'amount':value},'amount')


def test_actual_app_registers_split_dependencies_before_consumers():
    class Scripts(HTMLParser):
        def __init__(self):
            super().__init__(); self.names=[]
        def handle_starttag(self,tag,attrs):
            if tag=='script' and dict(attrs).get('src'):
                self.names.append(dict(attrs)['src'].split('?',1)[0].split('/')[-1])
    scripts=Scripts();scripts.feed((STATIC/'index.html').read_text(encoding='utf-8'))
    dependencies=json.loads((ROOT/'tests/static_asset_dependencies.json').read_text(encoding='utf-8'))
    for consumer,names in dependencies.items():
        for name in names:
            assert (STATIC/name).is_file()
            assert name in scripts.names
            if consumer in scripts.names:
                assert scripts.names.index(name)<scripts.names.index(consumer)
