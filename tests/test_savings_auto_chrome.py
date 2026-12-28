"""Scheduled savings opt-in UI; shared native Chrome harness, synthetic API."""
import base64
import json

import pytest

from tests.test_account_reorder_runtime import chrome_preview, wait_for
from tests.test_savings_contributions_chrome import BOOT, prepare
from tests.test_settings_surface_chrome import click, FRAMES, no_overflow, start


def field(evaluate, name, value):
    evaluate(f"(()=>{{const source=document.querySelector('#savingAccountForm [name={json.dumps(name)}]');const e=source.parentElement.querySelector('.wealth-money-editor')||source;e.value={json.dumps(value)};e.dispatchEvent(new Event('input',{{bubbles:true}}));}})()")


def fits(evaluate, width):
    evaluate(FRAMES)
    no_overflow(evaluate, width)
    assert evaluate("(()=>{const d=document.getElementById('savingAccountDialog'),r=d.getBoundingClientRect();return d.scrollWidth<=d.clientWidth+1&&r.left>=0&&r.right<=innerWidth+1})()")
    assert evaluate("[...document.querySelectorAll('#savingAutoContributionSettings input,#savingAutoContributionSettings span')].filter(e=>e.getClientRects().length).every(e=>{const r=e.getBoundingClientRect(),d=e.closest('dialog').getBoundingClientRect();return r.left>=d.left&&r.right<=d.right+1})")


@pytest.mark.parametrize('width', [1280, 390])
def test_native_optin_validation_explicit_debit_modes_and_restoration(chrome_preview, width, tmp_path):
    call, evaluate = prepare(chrome_preview, width)
    evaluate(r'''
window.__autoWrites=[];
const autoFetch=window.fetch;
window.fetch=async function(url,options={}){
 const path=new URL(String(url),location.href).pathname;
 if(path==='/api/savings-accounts'&&options.method==='POST'){
  const payload=JSON.parse(options.body);__autoWrites.push(payload);
  const record=__contributions.savings.find(s=>s.id===payload.id);Object.assign(record,payload);
  record.auto_contribution_enabled_at=payload.auto_contribution_enabled?'2026-10-10T00:10:00+09:00':undefined;
  return {ok:true,status:200,json:async()=>({message:'synthetic saved'})};
 }
 return autoFetch.apply(this,arguments);
};
openSavingAccountDialog(accountFeature.rawSavingsAccounts.find(s=>s.id==='housing'));
''')
    assert not evaluate("document.getElementById('savingAutoContributionEnabled').checked")
    assert evaluate("document.getElementById('savingAutoDebitBalance').checked")
    click(call, evaluate, '#savingAutoContributionEnabled')
    assert evaluate("document.getElementById('savingAutoDebitBalance').checked")
    assert evaluate("document.getElementById('savingWithdrawAccountSelect').required")
    field(evaluate, 'auto_transfer_day', '0')
    assert not evaluate("document.getElementById('savingAccountForm').checkValidity()")
    field(evaluate, 'auto_transfer_day', '15')
    field(evaluate, 'monthly_amount', '0')
    assert not evaluate("document.getElementById('savingAccountForm').checkValidity()")
    field(evaluate, 'monthly_amount', '100000')
    field(evaluate, 'withdraw_account_id', '')
    assert not evaluate("document.getElementById('savingAccountForm').checkValidity()")
    click(call, evaluate, '#savingAutoDebitBalance')
    assert not evaluate("document.getElementById('savingAutoDebitWarning').hidden")
    assert '총자산' in evaluate("document.getElementById('savingAutoDebitWarning').textContent")
    assert not evaluate("document.getElementById('savingAccountForm').checkValidity()")
    field(evaluate, 'withdraw_account_id', 'bank')
    assert evaluate("document.getElementById('savingAccountForm').checkValidity()"), evaluate("[...document.querySelectorAll('#savingAccountForm :invalid')].map(e=>[e.id,e.name,e.validationMessage])")
    fits(evaluate, width)
    (tmp_path/f'savings-auto-{width}.png').write_bytes(base64.b64decode(call('Page.captureScreenshot', {'format':'png'})['data']))
    click(call, evaluate, '#savingAccountForm button[type=submit]')
    wait_for(evaluate, '__autoWrites.length===1&&!document.getElementById("savingAccountDialog").open')
    assert evaluate('__autoWrites[0].auto_contribution_enabled') is True
    assert evaluate('__autoWrites[0].auto_contribution_debit_balance') is False
    assert evaluate("'auto_contribution_enabled_at' in __autoWrites[0]") is False
    evaluate("openSavingAccountDialog(accountFeature.rawSavingsAccounts.find(s=>s.id==='housing'))")
    assert evaluate("document.getElementById('savingAutoContributionEnabled').checked")
    assert not evaluate("document.getElementById('savingAutoDebitBalance').checked")
    click(call, evaluate, '#savingAutoContributionEnabled')
    assert not evaluate("document.getElementById('savingWithdrawAccountSelect').required")
    click(call, evaluate, '#savingAccountForm button[type=submit]')
    wait_for(evaluate, '__autoWrites.length===2')
    assert not evaluate('__autoWrites[1].auto_contribution_enabled')
    assert evaluate('__contributions.banks[0].balance') == 1000000
    assert evaluate('__settingsProbe.errors') == []


@pytest.mark.parametrize('width', [1280, 390])
@pytest.mark.parametrize('kind', ['installment', 'free', 'housing', 'deposit'])
def test_native_types_legacy_disabled_and_default_debit(chrome_preview, width, kind):
    call, evaluate = prepare(chrome_preview, width)
    evaluate(f"openSavingAccountDialog(accountFeature.rawSavingsAccounts.find(s=>s.id==={json.dumps(kind)}))")
    eligible = kind != 'deposit'
    assert evaluate("document.getElementById('savingAutoContributionSettings').hidden") is not eligible
    assert evaluate("document.getElementById('savingAutoContributionEnabled').disabled") is not eligible
    assert not evaluate("document.getElementById('savingAutoContributionEnabled').checked")
    if eligible:
        click(call, evaluate, '#savingAutoContributionEnabled')
        assert evaluate("document.getElementById('savingAutoDebitBalance').checked")
        assert evaluate("document.getElementById('savingAutoDebitWarning').hidden")
    fits(evaluate, width)
    assert evaluate('__contributions.writes.length') == 0
    assert evaluate('__contributions.banks[0].balance') == 1000000
    assert evaluate('__settingsProbe.errors') == []


@pytest.mark.parametrize('kind', ['savings', 'bank', 'loan', 'insurance', 'real_estate'])
def test_banking_form_submit_boundaries(chrome_preview, kind):
    guard = r'''
const bankingPreviewFetch=window.fetch;
const bankingRequest=(input,options={})=>({
  url:new URL(input instanceof Request?input.url:input,location.href),
  method:(options.method||(input instanceof Request?input.method:'GET')).toUpperCase(),
});
window.fetch=function(input,options={}){
  const {url,method}=bankingRequest(input,options);
  if(url.origin!==location.origin||!['GET','HEAD'].includes(method)){
    return Promise.resolve({ok:false,status:403,json:async()=>({detail:'Read-only synthetic preview'})});
  }
  return bankingPreviewFetch.apply(this,arguments);
};
'''
    _, evaluate = start(chrome_preview, 1280, BOOT + guard)
    wait_for(evaluate, 'WealthStartup.canRead() && accountFeature.rawSavingsAccounts.length===4'
                       ' && !loadAssetDataForUser.pending')
    scenario = r'''
const insurance={id:'synthetic-insurance',insurance_type:'yellow_umbrella',owner:'아빠',
  company_name:'합성 공제기관',product_name:'합성 공제상품',payment_status:'paying',
  income_bracket:'under_40m',marginal_tax_rate:16.5,monthly_premium:200000,total_paid_amount:2400000,
  expected_amount:2600000,payout_type:'lump_sum',monthly_payout:0,payout_duration_years:20,
  converted_total_asset:2600000,start_date:'2024-01-01',maturity_date:'',memo:'합성 메모',
  yearly_contributions:[{year:'2024',deposit:2400000,is_deductible:true}]};
const realEstate={id:'synthetic-estate',property_type:'own',owner:'아빠',name:'합성 주택',
  dong_ho:'101동',address:'합성 주소',is_joint_ownership:true,
  ownerships:[{owner:'아빠',ratio:60},{owner:'엄마',ratio:40}],
  purchase_price:300000000,current_price:350000000,deposit_amount:0,monthly_rent:0,
  contract_date:'2024-05-01',expiry_date:'',exclusive_area:84.9,kb_complex_no:'',
  linked_loan_ids:['demo-loan'],memo:'합성 메모'};
const config={
  savings:{prefix:'saving',open:openSavingAccountDialog,endpoint:'/api/savings-accounts',
    success:'예·적금 상품이 저장되었습니다.',fallback:'예·적금 저장 실패',
    fields:{product_name:'합성 예금',start_date:'2026-10-01',end_date:'2027-10-01',interest_rate:'3.25',target_amount:'1200000'}},
  bank:{prefix:'bank',open:openBankAccountDialog,endpoint:'/api/bank-accounts',
    success:'자유입출금 통장(마통) 정보가 저장되었습니다.',fallback:'통장 저장 실패',
    fields:{account_name:'합성 통장',balance:'-120000',limit_amount:'500000',interest_rate:'4.25'}},
  loan:{prefix:'loan',open:openLoanAccountDialog,endpoint:'/api/loan-accounts',
    success:'대출·마이너스통장이 저장되었습니다.',fallback:'대출·마이너스통장 저장 실패',
    fields:{product_name:'합성 대출',current_balance:'240000',limit_amount:'500000',interest_rate:'4.75'}},
  insurance:{prefix:'insurance',open:()=>openInsuranceAccountDialog(insurance),endpoint:'/api/insurance-accounts',
    success:'보험/연금/공제 상품이 저장되었습니다.',fallback:'보험/연금 상품 저장 실패',
    required:'company_name',payload:insurance},
  real_estate:{stem:'realEstate',open:()=>openRealEstateDialog(realEstate),endpoint:'/api/real-estates',
    success:'부동산 자산 정보가 저장되었습니다.',fallback:'부동산 자산 저장 실패',
    required:'name',payload:realEstate},
}[kind];
const stem=config.stem??config.prefix+'Account';
const dialog=document.getElementById(stem+'Dialog');
const form=document.getElementById(stem+'Form'),button=form.querySelector('button[type=submit]');
const field=name=>form.elements.namedItem(name), values=()=>new URLSearchParams(new FormData(form)).toString();
const toast=document.getElementById('toast');
const toastState=()=>[toast.textContent,toast.classList.contains('error'),toast.classList.contains('show')];
const original={guardedFetch:window.fetch,feedback:window.WealthOperationFeedback,close:dialog.close,
  toastText:toast.textContent,toastClass:toast.className,
  closeDescriptor:Object.getOwnPropertyDescriptor(dialog,'close'),focus:document.activeElement};
const trace=[],requests=[],blocked=[],submits=[];
let pending, saveCompletion;
const onSubmit=event=>submits.push([event.defaultPrevented,event.submitter===button]);
const busy=()=>[button.disabled,button.getAttribute('aria-busy'),button.textContent];
function same(actual,expected,label){
  if(JSON.stringify(actual)!==JSON.stringify(expected))throw new Error(label+': '+JSON.stringify(actual));
}
const model=WealthBankingFormPayloadModel;
function expectedPayload(){
  if(config.payload)return config.payload;
  const payload=kind==='savings'?model.fromSavingForm(form,{$:s=>document.querySelector(s)}):
    kind==='bank'?model.fromBankForm(form):model.fromLoanForm(form);
  return JSON.parse(JSON.stringify(payload));
}
function prepareForm(){
  config.open();
  same(dialog.open,true,'opened production dialog');
  if(!config.fields)return;
  for(const [name,value] of Object.entries({owner:'아빠',bank_name:'합성은행',memo:'합성 메모',...config.fields})){
    const input=field(name);input.value=value;
    input.dispatchEvent(new Event(input.tagName==='SELECT'?'change':'input',{bubbles:true}));
  }
}
try {
  form.addEventListener('submit',onSubmit);
  window.WealthOperationFeedback={...original.feedback,saveJsonForm(app,payload,options){
    trace.push(['shared',options.endpoint,options.dialogId]);
    saveCompletion=original.feedback.saveJsonForm(app,payload,options);
    return saveCompletion;
  }};
  dialog.close=function(...args){
    const feedback=toastState();
    const result=original.close.apply(this,args);
    trace.push(['close',dialog.open,...feedback]);
    return result;
  };
  window.fetch=function(input,options={}){
    const {url,method}=bankingRequest(input,options);
    if(url.origin===location.origin&&method==='POST'&&url.pathname===config.endpoint&&!url.search){
      trace.push(['post',dialog.open]);
      requests.push({path:url.pathname,method,contentType:new Headers(options.headers).get('Content-Type'),
        payload:JSON.parse(options.body)});
      return new Promise((resolve,reject)=>{pending={resolve,reject};});
    }
    if(url.origin!==location.origin||!['GET','HEAD'].includes(method)){
      blocked.push([method,url.pathname]);
    }
    if(url.origin===location.origin&&method==='GET'&&url.pathname==='/api/dashboard'){
      trace.push(['dashboard',dialog.open]);
    }
    return original.guardedFetch.apply(this,arguments);
  };

  prepareForm();
  const required=field(config.required??'bank_name'), requiredValue=required.value;
  required.value='';
  form.requestSubmit(button);
  same([submits.length,requests.length,dialog.open],[0,0,true],'native validation blocks invalid form');
  required.value=requiredValue;
  const idleButton=busy();
  for(const mode of ['success','api-error','fallback']){
    trace.length=0;
    saveCompletion=null;
    same(form.checkValidity(),true,'valid synthetic form');
    const payload=expectedPayload(), before=values(), count=requests.length;
    same(payload.owner,'아빠','family owner');
    form.requestSubmit(button);
    same(submits.length,count+1,'one native submit event');
    same(submits.at(-1),[true,true],'submit prevented with the existing button');
    same(requests.slice(count),[{path:config.endpoint,method:'POST',contentType:'application/json',payload}],
      'endpoint, headers and payload model');
    same(busy(),idleButton,'button state during request');
    const started=[['shared',config.endpoint,dialog.id],['post',true]];
    same(trace,started,'one call through the shared save owner');
    const response=(data,status)=>({ok:status===200,status,json:async()=>data});
    if(mode==='success')pending.resolve(response({message:'합성 저장 응답'},200));
    else if(mode==='api-error')pending.resolve(response({detail:'합성 API 오류'},503));
    else pending.reject(new Error(''));
    await saveCompletion;
    same(requests.length,count+1,'one request after completion');
    same(busy(),idleButton,'button state after response');
    if(mode==='success'){
      same(trace,[...started,['close',false,config.success,false,true],['dashboard',false]],'success order');
      prepareForm();
    }else{
      const error=mode==='api-error'?'합성 API 오류':config.fallback;
      same(trace,started,'failure without close or dashboard');
      same(toastState(),[error,true,true],'failure feedback');
      same([dialog.open,values()],[true,before],'failed save retains form values');
    }
  }
  same(blocked,[],'unexpected requests');
  return true;
} finally {
  window.fetch=bankingPreviewFetch;window.WealthOperationFeedback=original.feedback;
  toast.textContent=original.toastText;toast.className=original.toastClass;
  form.removeEventListener('submit',onSubmit);
  if(original.closeDescriptor)Object.defineProperty(dialog,'close',original.closeDescriptor);
  else delete dialog.close;
  if(dialog.open)original.close.call(dialog);
  form.reset();
  original.focus?.focus({preventScroll:true});
}
'''
    assert evaluate(f'(async(kind)=>{{{scenario}}})({json.dumps(kind)})') is True
