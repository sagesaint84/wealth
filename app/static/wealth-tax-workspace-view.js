(() => {
 'use strict';
 const drafts=new Map();let context=null;
 const loaded=new Set(), estimates=new Map(), pending=new Set();
 const money=v=>v==null?'—':'₩'+window.WealthFormat.roundGroupedKoKr(v);
 const esc=window.WealthFormat.escapeHtml;
 const help=text=>window.WealthUiHelp.markup(text);
 const fields=[['salary','근로 총급여'],['business','사업 수입'],['expenses','사업 필요경비'],['other','임대·연금·기타 소득금액'],['interest','세전 이자소득'],['dividend','세전 배당소득'],['deduction','인적·기타 소득공제'],['national','국민연금 인정 공제액'],['umbrella','노란우산 인정 공제액'],['credit','세액공제 합계 (국세)'],['localCredit','지방소득세 추가 공제'],['prepaid','계산대상 기납부 세액'],['insurance','공제대상 보장성보험료'],['disabledInsurance','장애인전용 보장성보험료'],['medical','일반 공제대상 의료비'],['education','한도 적용 후 교육비'],['donation','한도 적용 후 기부금'],['eligibleDividend','배당가산 대상 배당액'],['foreignIncome','미국 공제한도 국외소득'],['foreignPaid','미국 당해연도 납부 소득세'],['foreignLimit','외국세액 한도용 종합소득금액'],['medicalUnlimited','본인·고령자·장애인 등 의료비'],['medicalPremature','미숙아·선천성 이상아 의료비'],['medicalFertility','난임시술비'],['politicalDonation','정치자금 기부금'],['hometownDonation','고향사랑 기부금']];
 function render({panel,insurances,accounts,owner,app}){
   context={panel,insurances,accounts,owner,app};
   const key=owner, state=drafts.get(key)||{tab:'history',year:Math.min(2026,new Date().getFullYear()),values:{},revision:0};
   drafts.set(key,state);
   const model=window.WealthTaxWorkspaceModel;
   const estimateKey=owner+':'+state.year;
   const estimate=estimates.get(estimateKey);
   const people=[...new Set(insurances.filter(i=>i.insurance_type==='national_pension'&&(owner==='모두'||i.owner===owner)).map(i=>i.owner).filter(p=>p&&p!=='모두'))];
   const pensionEstimates=window.WealthNationalPensionEstimates;
   const refreshView=()=>{if(context?.panel===panel&&context.owner===owner)render(context);};
   pensionEstimates.ensure(people,refreshView,insurances);
   const nationalResults=pensionEstimates.results(people);
   const data=model.history(insurances,accounts,owner,window.WealthPensionTaxModel,window.WealthInsuranceFormModel,{year:state.year,rate:estimate?.values?.estimateBracket,band:estimate?.values?.pensionIncomeBand},nationalResults);
   const total=data.products.reduce((s,r)=>s+r.saved,0);
   const row=type=>data.products.find(p=>p.type===type);
   const legacyBody=document.getElementById('taxWorkspaceBody');legacyBody?.remove();
   panel.innerHTML='<div class="tax-heading"><h2>세금</h2><select id="taxYear" class="wealth-ui-select" data-ui="select" data-select-variant="compact" aria-label="귀속연도">'+[2026,2025,2024,2023].map(y=>'<option '+(Number(state.year)===y?'selected':'')+'>'+y+'</option>').join('')+'</select></div>'+
    '<div class="tax-tabs"><button class="button '+(state.tab==='history'?'primary':'secondary')+'" data-tax-tab="history">누적 절세</button><button class="button '+(state.tab==='annual'?'primary':'secondary')+'" data-tax-tab="annual">올해 세금 예상</button></div>'+
    '<section '+(state.tab==='history'?'':'hidden')+'><div class="tax-box"><label>선택 연도 간편 추정 세율 <select id="taxEstimateBracket" class="wealth-ui-select"><option value="">기존 방식 유지</option>'+[[6,'1,400만원 이하'],[15,'1,400만~5,000만원'],[24,'5,000만~8,800만원'],[35,'8,800만~1억 5천만원'],[38,'1억 5천만~3억원'],[40,'3억~5억원'],[42,'5억~10억원'],[45,'10억원 초과']].map(([rate,label])=>'<option value="'+rate+'" '+(String(estimate?.values?.estimateBracket)===String(rate)?'selected':'')+'>'+label+' · '+rate+'%</option>').join('')+'</select></label><p>선택 연도에만 적용합니다. 노란우산은 인정액에 선택 세율을 적용합니다. 국민연금은 아래 개인별·연도별 설정을 사용합니다. 구간 경계와 실제 결정세액은 반영하지 않습니다.</p><button type="button" class="button secondary" id="taxEstimateSave">추정 설정 저장</button><span id="taxEstimateStatus" role="status"></span></div><div class="tax-stats"><div>누적 절세액 '+help('기존 상품 설정과 연도별 이력의 추정 결과입니다. 신고 확정액이 아닙니다. 자료가 없는 값은 합산하지 않습니다.')+'<strong>'+(data.estimates.length?'≈ ':'')+money(total)+'</strong></div><div>집계 기간<strong>'+(data.years.length?(data.years.at(-1).year===data.years[0].year?esc(data.years[0].year)+'년':esc(data.years.at(-1).year)+'~'+esc(data.years[0].year)+'년'):'—')+'</strong></div><div>절세 상품<strong>'+data.products.length+'종</strong></div></div>'+
   pensionEstimates.markup(people,owner)+
    '<div class="tax-box"><h3>상품별 절세</h3><div class="tax-table-wrap"><table><thead><tr><th>상품</th><th>누적 납입·인정액</th><th>누적 절세액</th></tr></thead><tbody>'+['노란우산공제','국민연금','연금저축','IRP','ISA 전환'].map(type=>{const r=row(type);return '<tr><td>'+type+'</td><td>'+money(r?.deposit)+'</td><td>'+(type==='국민연금'&&data.estimates.length?'≈ ':'')+money(r&&(!r.unknown||r.saved?r.saved:null))+(r?.unknown?help('계산 자료가 없는 연도는 절세 합계에서 제외했습니다.'): '')+'</td></tr>';}).join('')+'</tbody></table></div></div>'+
    '<div class="tax-box"><h3>연도별 절세</h3><div class="tax-table-wrap"><table><thead><tr><th>연도</th><th>노란우산공제</th><th>국민연금</th><th>연금저축·IRP</th><th>ISA 전환</th><th>합계</th></tr></thead><tbody>'+data.years.map(r=>'<tr><td>'+esc(r.year)+'</td><td>'+money(r.values['노란우산공제'])+'</td><td>'+(r.estimated?'≈ ':'')+money(r.values['국민연금'])+'</td><td>'+money(r.values['연금저축']==null&&r.values.IRP==null?null:(r.values['연금저축']||0)+(r.values.IRP||0))+'</td><td>'+money(r.values['ISA 전환'])+'</td><td>'+money(r.saved)+'</td></tr>').join('')+'</tbody></table></div></div><button class="button secondary" id="taxSource">연금·보험 관리 ↗</button></section>'+
    '<section '+(state.tab==='annual'?'':'hidden')+'><div class="tax-annual"><form id="taxEstimateForm" class="tax-box"><h3>소득·공제 입력 '+help('2023~2026 기본세율을 적용하는 단순 예상입니다. 금융소득이 일반 분리과세인 경우 해당 금융소득과 그 원천징수액은 결과·기납부 입력에서 제외합니다. 근로세액공제 등은 아래 세액공제에 직접 입력합니다. 기타 소득은 필요경비·공제 후 종합과세 대상 소득금액을 입력하세요. 세액공제는 연금저축·IRP·근로·보험료 등 인정되는 국세 합계입니다. 불러오기는 기존 연금계좌 계산분을 채우므로 다른 인정 공제는 직접 더해 입력하세요. 공제율 소득구간은 원본 계좌 설정을 확인하세요. 배당가산·미국 외국납부세액 특례는 2026년에 지원합니다. 외국세액은 당해연도 미국 소득세만 입력하고 다른 선순위 감면·납세조합공제가 없는 경우에 사용하세요. 복수 국가와 적격 이월액은 국가별 입력에서 계산합니다. 일반 의료비에서 본인·특수 의료비 순서로 총급여 3%를 차감합니다. 의료비는 실손보험 등 보전액 제외 금액, 교육비·일반 기부금은 인별·소득 한도 적용 후 금액을 입력하세요.')+'</h3><button type="button" class="button secondary" id="taxImport">공제 자료 불러오기</button><div class="tax-fields">'+fields.map(([id,label])=>'<label>'+label+'<input name="'+id+'" type="number" min="0" step="1" value="'+esc(state.values[id]??'')+'" placeholder="0"></label>').join('')+'</div><label><input name="forced" type="checkbox" '+(state.values.forced?'checked':'')+'> 2천만원 이하 당연종합과세 대상 '+help('국내 원천징수되지 않은 국외 금융소득 등은 기준금액 이하에서도 별도 판정이 필요합니다. 일반 금융소득만 있는 경우 해제합니다.')+'</label><label><input name="specialEligible" type="checkbox" ' + (state.values.specialEligible?'checked':'') + '> 근로기간·가족 공제요건 확인</label><label><input name="foreignConfirmed" type="checkbox" ' + (state.values.foreignConfirmed?'checked':'') + '> 외국세액 관련 선순위 감면·납세조합공제 없음 확인</label><label>공제 방식<select name="deductionMode"><option value="auto" '+((state.values.deductionMode||'auto')==='auto'?'selected':'')+'>자동 비교</option><option value="standard" '+(state.values.deductionMode==='standard'?'selected':'')+'>표준세액공제</option><option value="special" '+(state.values.deductionMode==='special'?'selected':'')+'>특별세액공제</option></select></label><label><input name="standardBlocked" type="checkbox" '+(state.values.standardBlocked?'checked':'')+'> 특별소득공제·월세공제 등 표준공제 배제 항목 있음</label><label><input name="faithfulBusiness" type="checkbox" '+(state.values.faithfulBusiness?'checked':'')+'> 성실사업자 요건 충족</label><label><input name="disasterDonation" type="checkbox" '+(state.values.disasterDonation?'checked':'')+'> 고향사랑 기부금의 초과분이 특별재난지역 요건 충족</label><details><summary>국가별 외국세액·이월액 입력 '+help('한 줄에 국가코드, 발생연도, 올해 한도용 국외소득, 국세 잔액, 지방세 잔액을 입력하세요. 예: US,2026,5000000,500000,0. 이월 행 예: US,2025,0,100000,10000. 당해연도 행은 국가마다 필수입니다. 대응비용 세액 등 이월 제외액을 차감한 적격 잔액만 입력하세요. 국세 10년·지방세 5년을 별도 계산하며 신고 확정 이월 장부를 자동 변경하지 않습니다.')+'</summary><textarea name="foreignRows" rows="5" style="width:100%" aria-label="국가별 외국세액">'+esc(state.values.foreignRows||'')+'</textarea></details><div class="tax-tabs"><button type="button" class="button secondary" id="taxLoad">서버 불러오기</button><button type="button" class="button secondary" id="taxSave">입력 저장</button></div><p id="taxSaveStatus" role="status"></p><button class="button primary" type="submit" '+(owner==='모두'?'disabled':'')+'>예상 세액 계산</button>'+(owner==='모두'?'<p>계산할 개인을 선택하세요.</p>':'')+'</form><aside class="tax-box"><h3>예상 세액 '+help('소득세·지방소득세 단순 예상이며 실제 신고·연말정산 결과와 다를 수 있습니다. 금융소득 종합과세는 일반 14% 비교과세 방식입니다. 특례·손실·감면은 별도 검토하세요.')+'</h3><div id="taxResult">'+(state.result?resultMarkup(state.result):'—')+'</div></aside></div><details class="tax-box"><summary>금융소득·시나리오 도구</summary><div id="taxLegacyTools"></div></details></section>';
   pensionEstimates.bind(panel,owner,refreshView);
   const legacy=legacyBody||document.getElementById('taxWorkspaceBody');if(legacy)panel.querySelector('#taxLegacyTools').append(legacy);
   document.getElementById('taxWorkspaceHeader')?.remove();
   panel.querySelectorAll('[data-tax-tab]').forEach(b=>b.onclick=()=>{capture();state.tab=b.dataset.taxTab;render(context);window.WealthTaxWorkspace?.sync?.();});
   panel.querySelector('#taxYear').onchange=e=>{capture();state.year=Number(e.target.value);state.values={};state.result=null;state.revision=0;render(context);};
   function capture(){const form=panel.querySelector('#taxEstimateForm');if(form){const settings={...estimates.get(estimateKey)?.values,...state.values};state.values=Object.fromEntries(new FormData(form));for(const name of ['estimateBracket','pensionIncomeBand'])if(settings[name]!=null)state.values[name]=settings[name];state.values.forced=form.elements.forced.checked;state.values.specialEligible=form.elements.specialEligible.checked;state.values.foreignConfirmed=form.elements.foreignConfirmed.checked;for(const flag of ['standardBlocked','faithfulBusiness','disasterDonation'])state.values[flag]=form.elements[flag].checked;}}
   const bracketStatus=panel.querySelector('#taxEstimateStatus');
   const bracketSelect=panel.querySelector('#taxEstimateBracket');
   const bracketSave=panel.querySelector('#taxEstimateSave');
   bracketSelect.parentElement.insertAdjacentHTML('afterend',
     '<div class="tax-fields"><label>연금저축·IRP 소득 구간<select id="taxPensionBand" class="wealth-ui-select"><option value="auto">과세 구간 연결 · 불명확하면 계좌 설정</option><option value="low">종합소득 4,500만원 이하 · 16.5%</option><option value="high">종합소득 4,500만원 초과 · 13.2%</option></select></label></div>'+
     '<p>근로소득만 있는 경우 5,500만원 기준으로 소득 구간을 선택하세요. ISA 전환액은 증권계좌의 연금저축·IRP 설정에서 가져옵니다.</p><p id="taxPensionPreview" role="status"></p>');
   const bandInput=panel.querySelector('#taxPensionBand'), pensionPreview=panel.querySelector('#taxPensionPreview');
   bandInput.value=estimate?.values?.pensionIncomeBand||'auto';
   const pensionSettings=()=>({year:state.year,rate:bracketSelect.value,band:bandInput.value});
   const updatePensionPreview=()=>{
     const result=model.pensionScenario(accounts,owner,window.WealthPensionTaxModel,pensionSettings());
     const ordinary=result.benefits.cumulative.byOwnerYear?.[owner+'\u0000'+state.year]?.taxSaved;
     pensionPreview.textContent='연금 공제율 '+(result.rate==null?'계좌별 설정 유지 · ISA 추정은 소득 구간 선택 필요':(result.rate*100).toFixed(1)+'%')+
       ' · 일반 연금 예상 공제 '+money(ordinary||0)+' · 계좌에서 가져온 ISA 추가 한도 '+money(result.extra)+' · ISA 예상 공제 '+money(result.isaSaved);
   };
   for(const input of [bracketSelect,bandInput])input.oninput=updatePensionPreview;
   updatePensionPreview();
   const bracketCurrent=()=>context?.owner===owner&&drafts.get(owner)===state&&state.year===Number(estimateKey.split(':').at(-1))&&state.tab==='history';
   const bracketUrl='/api/tax-workspace?'+new URLSearchParams({owner,year:state.year});
   if(owner!=='모두'&&state.tab==='history'&&!estimate&&!pending.has(estimateKey)){
     pending.add(estimateKey);
     const loadAuth=window.WealthAuthSession?.capture();
     fetch(bracketUrl,{cache:'no-store'}).then(async response=>{
       if(!response.ok)throw Error('추정 설정을 불러오지 못했습니다.');
       const result=await response.json();
       if(window.WealthAuthSession&&!window.WealthAuthSession.isCurrent(loadAuth))return;
       estimates.set(estimateKey,result);
       if(bracketCurrent()&&!state.revision&&!Object.keys(state.values).length){
         state.values={...result.values};state.revision=result.revision;
       }
       if(bracketCurrent())render(context);
     }).catch(()=>{if(bracketCurrent())bracketStatus.textContent='설정을 불러오지 못했습니다. 저장 시 다시 확인합니다.';})
       .finally(()=>pending.delete(estimateKey));
   }
   let settingOwnerSelect=null;
   if(owner==='모두'){
     const configured=app.rawDashboard?.family_members;
     const members=Array.isArray(configured)&&configured.length?configured:[...document.querySelectorAll('.family-tabs .family-tab')].map(tab=>tab.dataset.owner);
     const label=document.createElement('label'), select=document.createElement('select');
     label.textContent='설정할 개인 ';
     select.className='wealth-ui-select';
     select.setAttribute('aria-label','추정 설정을 저장할 개인');
     select.add(new Option('개인 선택',''));
     for(const member of [...new Set(members)].filter(name=>name&&name!=='모두'))select.add(new Option(member,member));
     label.append(select);bracketSelect.parentElement.before(label);settingOwnerSelect=select;
     select.onchange=()=>{
       if(!select.value)return;
       // Use the shared owner switch so all tax inputs and totals follow the selected person.
       if(typeof window.selectOwner==='function')window.selectOwner(select.value);
       else [...document.querySelectorAll('.family-tabs .family-tab')].find(tab=>tab.dataset.owner===select.value)?.click();
     };
   }
   bracketSave.disabled=false;
   bracketSave.onclick=async()=>{
     if(owner==='모두'){
       bracketStatus.textContent='저장할 개인을 선택하세요.';
       settingOwnerSelect?.focus();return;
     }
     const rate=bracketSelect.value, auth=window.WealthAuthSession?.capture();
     bracketSave.disabled=true;
     try{
       const response=await fetch(bracketUrl,{cache:'no-store'});
       if(!response.ok)throw Error('기존 설정을 불러오지 못했습니다.');
       const previous=await response.json();
       if(window.WealthAuthSession&&!window.WealthAuthSession.isCurrent(auth))return;
       const saved=await fetch(bracketUrl,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision:previous.revision,values:{...previous.values,estimateBracket:rate,pensionIncomeBand:bandInput.value}})});
       const result=await saved.json();
       if(!saved.ok)throw Error(typeof result.detail==='string'?result.detail:'설정 저장에 실패했습니다.');
       if(window.WealthAuthSession&&!window.WealthAuthSession.isCurrent(auth))return;
       estimates.set(estimateKey,result);
       if(state.revision===previous.revision||(!state.revision&&!Object.keys(state.values).length)){
         state.revision=result.revision;
         state.values={...previous.values,...state.values,estimateBracket:rate,pensionIncomeBand:bandInput.value};
       }
       if(bracketCurrent()){render(context);panel.querySelector('#taxEstimateStatus').textContent='저장했습니다.';}
     }catch(error){if(bracketCurrent())bracketStatus.textContent=error.message;}
     finally{bracketSave.disabled=false;}
   };
   panel.querySelector('#taxEstimateForm').oninput=()=>{capture();state.result=null;panel.querySelector('#taxResult').textContent='—';};
   panel.querySelector('#taxEstimateForm').onsubmit=async e=>{
     e.preventDefault();capture();if(owner==='모두'||!e.target.reportValidity())return;
     const auth=window.WealthAuthSession?.capture(),year=state.year;
     state.result=model.annual(state.values);
     try{
       if(Number(year)===2026||Number(state.values.eligibleDividend)||Number(state.values.foreignPaid)||state.values.foreignRows){
         const response=await fetch('/api/tax-workspace/calculate',{method:'POST',headers:{'Content-Type':'application/json'},
           body:JSON.stringify({year,values:state.values,basic:state.result})});
         const result=await response.json();
         if(!response.ok)throw Error(result.detail||'계산 자료를 확인하세요.');
         if(context?.owner!==owner||state.year!==year||(window.WealthAuthSession&&!window.WealthAuthSession.isCurrent(auth)))return;
         state.result=result;
       }
       panel.querySelector('#taxResult').innerHTML=resultMarkup(state.result);
     }catch(error){state.result=null;panel.querySelector('#taxResult').textContent=error.message;}
   };

   panel.querySelector('#taxImport').onclick=async()=>{
     capture();const year=Number(state.year);
     if(owner==='모두')return;
     const auth=window.WealthAuthSession?.capture(), importKey=owner+':'+year;
     if(!estimates.has(importKey)){
       try{
         const response=await fetch('/api/tax-workspace?'+new URLSearchParams({owner,year}),{cache:'no-store'});
         if(!response.ok)throw Error('저장된 연금 설정을 불러오지 못했습니다.');
         const result=await response.json();
         if(context?.owner!==owner||state.year!==year||(window.WealthAuthSession&&!window.WealthAuthSession.isCurrent(auth)))return;
         estimates.set(importKey,result);
       }catch(error){if(context?.owner===owner)panel.querySelector('#taxSaveStatus').textContent=error.message;return;}
     }
     let umbrella=0,national=0;
     insurances.filter(i=>(i.owner||'모두')===owner).forEach(i=>{
       if(i.insurance_type==='yellow_umbrella'){const r=(i.yearly_contributions||[]).find(r=>Number(r.year)===year);if(r&&r.is_deductible!==false)umbrella+=Math.min(Number(r.deposit)||0,window.WealthInsuranceFormModel.yellowLimit(i.income_bracket));}
     });
     const pensionResult=nationalResults[owner+':'+year];
     if(insurances.some(i=>i.insurance_type==='national_pension'&&i.owner===owner)&&pensionResult?.eligible==null){
       panel.querySelector('#taxSaveStatus').textContent='국민연금 공제 대상액을 먼저 확인하고 저장하세요.';return;
     }
     national=Number(pensionResult?.eligible)||0;
     const settings=estimates.get(owner+':'+year)?.values||{};
     const scenario=model.pensionScenario(accounts,owner,window.WealthPensionTaxModel,{year,
       rate:settings.estimateBracket,band:settings.pensionIncomeBand});
     const pension=scenario.benefits.cumulative.byOwnerYear[owner+'\u0000'+year];
     state.values.credit=Math.floor(((pension?.taxSaved||0)+(scenario.isaSaved||0))/1.1);
     state.values.umbrella=umbrella;state.values.national=national;state.result=null;render(context);
   };
   const storage=async save=>{
     if(owner==='모두')return;
     capture();
     const requestedYear=state.year, requestedValues={...state.values}, auth=window.WealthAuthSession?.capture();
     const status=panel.querySelector('#taxSaveStatus');
     const current=()=>context?.owner===owner&&state.year===requestedYear&&(!window.WealthAuthSession||window.WealthAuthSession.isCurrent(auth));
     panel.querySelector('#taxSave').disabled=true;
     panel.querySelector('#taxLoad').disabled=true;
     try{
       const url='/api/tax-workspace?'+new URLSearchParams({owner,year:requestedYear});
       const response=await fetch(url,{method:save?'PUT':'GET',cache:'no-store',
         headers:save?{'Content-Type':'application/json'}:{},
         body:save?JSON.stringify({revision:state.revision||0,values:requestedValues}):undefined});
       const data=await response.json();
       if(!current())return;
       if(!response.ok)throw Error(typeof data.detail==='string'?data.detail:'저장 자료를 확인하세요.');
       state.revision=data.revision;
     if(!save){state.values=data.values;state.result=null;render(context);}
       panel.querySelector('#taxSaveStatus').textContent=save?'저장했습니다.':'불러왔습니다.';
     }catch(error){if(current())status.textContent=error.message;}
     finally{if(current()){panel.querySelector('#taxSave').disabled=false;panel.querySelector('#taxLoad').disabled=false;}}
   };
   panel.querySelector('#taxSave').onclick=()=>storage(true);
   panel.querySelector('#taxLoad').onclick=()=>storage(false);
   panel.querySelector('#taxSource').onclick=()=>document.querySelector('[data-cat="insurance"]')?.click();
 }
 function resultMarkup(r){return [['과세표준',r.taxable],['소득세',r.national],['지방소득세',r.local],['공제 적용 절세액',r.saved],['특별세액공제',r.special],['추가 납부 / 환급',r.settlement]].map(([k,v])=>'<div class="tax-result-row"><span>'+k+'</span><strong>'+money(v)+'</strong></div>').join('')+(r.deductionChoice?'<div class="tax-result-row">적용 공제 '+(r.deductionChoice==='standard'?'표준세액공제':'특별세액공제')+'</div>':'')+(r.details?'<div class="tax-result-row">외국세액 이월 사용 '+money(r.details.workspace_carryforward_used||0)+'</div>':'')+(r.details?.workspace_carryforward_balances?.length?'<div class="tax-table-wrap"><table><thead><tr><th>국가·연도</th><th>국세 사용</th><th>국세 잔액</th><th>지방세 잔액</th></tr></thead><tbody>'+r.details.workspace_carryforward_balances.map(x=>'<tr><td>'+esc(x.country)+' '+x.year+'</td><td>'+money(x.used)+'</td><td>'+money(x.remaining)+(x.expired?' (만료)':'')+'</td><td>'+money(x.localRemaining)+(x.localExpired?' (만료)':'')+'</td></tr>').join('')+'</tbody></table></div>':'')+'<div class="tax-result-row">금융소득 '+money(r.financial)+' · '+(r.aggregate?'종합과세 비교 적용':'일반 원천징수 종결 기준')+'</div>';}
 window.addEventListener('wealth:auth-session',()=>{drafts.clear();loaded.clear();estimates.clear();pending.clear();context=null;});
 window.WealthTaxWorkspaceView=Object.freeze({render});
})();
