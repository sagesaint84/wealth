(() => {
  'use strict';
  const positive = v => Math.max(0,Number(v)||0);
  function progressive(value) {
    const bounds=[14000000,50000000,88000000,150000000,300000000,500000000,1000000000,Infinity];
    const rates=[.06,.15,.24,.35,.38,.40,.42,.45];
    let tax=0,previous=0;
    for(let i=0;i<bounds.length;i++){tax+=Math.max(0,Math.min(value,bounds[i])-previous)*rates[i];previous=bounds[i];if(value<=bounds[i])break;}
    return Math.floor(tax);
  }
  function annual(input) {
    const n=key=>positive(input[key]);
    const salary=n('salary');
    const earnedDeduction=Math.min(20000000,salary<=5000000?salary*.7:salary<=15000000?3500000+(salary-5000000)*.4:salary<=45000000?7500000+(salary-15000000)*.15:salary<=100000000?12000000+(salary-45000000)*.05:14750000+(salary-100000000)*.02);
    const other=salary-earnedDeduction+Math.max(0,n('business')-n('expenses'))+n('other');
    const financial=n('interest')+n('dividend'), aggregate=financial>20000000||input.forced===true;
    const deductions=n('deduction')+n('national')+n('umbrella');
    const taxFor=d=>{
      if(!aggregate)return progressive(Math.max(0,other-d));
      return Math.max(progressive(Math.max(0,other+Math.max(0,financial-20000000)-d))+Math.min(financial,20000000)*.14,
        progressive(Math.max(0,other-d))+financial*.14);
    };
    const taxable=Math.max(0,other+(aggregate?financial:0)-deductions);
    const before=taxFor(n('deduction'));
    const calculated=taxFor(deductions);
    const special=input.specialEligible===true&&salary>0
      ? Math.min(n('insurance'),1000000)*.12+Math.min(n('disabledInsurance'),1000000)*.15+
        Math.min(Math.max(0,n('medical')-salary*.03),7000000)*.15+n('education')*.15+
        Math.min(n('donation'),10000000)*.15+Math.max(0,n('donation')-10000000)*.3 : 0;
    const national=Math.max(0,Math.floor(calculated-n('credit')-special));
    const local=Math.max(0,Math.floor(national*.1-n('localCredit')));
    const total=national+local;
    return {taxable,national,local,total,saved:Math.max(0,Math.floor(before*1.1)-total),
      settlement:total-n('prepaid'),financial,aggregate,otherIncome:other,special:Math.floor(special)};
  }
  function isaTransfers(accounts,pensionModel,settings={}) {
    const groups=new Map();
    for(const account of accounts){
      if(!pensionModel.isTaxAdvantagedAccount(account)||!['pension_savings','irp'].includes(pensionModel.getTaxCategory(account)))continue;
      const year=String(account.isa_transfer_year||'').trim(), amount=positive(account.isa_transfer_amount);
      if(!/^\d{4}$/.test(year)||!amount)continue;
      const owner=String(account.owner||'모두'), key=owner+'\u0000'+year;
      const group=groups.get(key)||{owner,year,amount:0,target:0,saved:0};
      const entry=(account.yearly_contributions||[]).find(r=>String(r.year)===year);
      const override=String(settings.year)===year&&['low','high'].includes(settings.level)?settings.level:null;
      const level=override||entry?.income_level||account.income_level||'low';
      const target=Math.min(Math.floor(amount*.1),Math.max(0,3000000-group.target));
      group.amount+=amount;group.target+=target;group.saved+=Math.floor(target*(level==='high'?.132:.165));
      groups.set(key,group);
    }
    return groups;
  }
  function pensionScenario(accounts,owner,pensionModel,settings={}) {
    const year=String(settings.year), band=settings.band||'auto';
    const level=band==='low'||band==='high'?band:Number(settings.rate)>=24?'high':null;
    const selected=accounts.filter(a=>owner==='모두'||(a.owner||'모두')===owner);
    const adjusted=selected.map(a=>!level?a:{...a,
      ...(!(a.yearly_contributions||[]).length&&year===String(new Date().getFullYear())?{income_level:level}:{}),
      yearly_contributions:(a.yearly_contributions||[]).map(r=>String(r.year)===year?{...r,income_level:level}:r)});
    const benefits=pensionModel.calculateOwnerYearPensionTaxBenefits(adjusted);
    const ordinary=benefits.cumulative.byOwnerYear?.[owner+'\u0000'+year];
    const rate=level==='high'?.132:level==='low'?.165:null;
    const isa=isaTransfers(selected,pensionModel,{year,level}).get(owner+'\u0000'+year);
    return {benefits,level,rate,extra:isa?.target||0,isaEligible:isa?.target||0,isaSaved:isa?.saved||0};
  }
  function history(insurances,accounts,owner,pensionModel,formModel,estimate={}) {
    const years=new Map(), products=new Map();
    const add=(year,type,deposit,saved)=>{
      if(!/^\d{4}$/.test(String(year)))return;
      const row=years.get(String(year))||{year:String(year),values:{},deposit:0,saved:0,unknown:false};
      if(String(year)===String(estimate.year)&&Number(estimate.rate)>0&&saved==null&&deposit!=null&&type==='국민연금') {
        saved=Math.floor(positive(deposit)*Number(estimate.rate)*1.1/100);row.estimated=true;
      }
      row.deposit+=positive(deposit);
      if(saved==null)row.unknown=true;else row.saved+=positive(saved);
      row.values[type]=saved==null?(row.values[type]??null):(row.values[type]||0)+positive(saved);years.set(String(year),row);
      const product=products.get(type)||{type,deposit:0,saved:0,unknown:false};
      product.deposit+=positive(deposit);if(saved==null)product.unknown=true;else product.saved+=positive(saved);
      products.set(type,product);
    };
    const selected=items=>items.filter(x=>owner==='모두'||(x.owner||'모두')===owner);
    selected(insurances).forEach(item=>{
      if(item.insurance_type==='yellow_umbrella'||(item.product_name||'').includes('노란우산')){
        const rows=formModel.yellowYearRows(item.yearly_contributions||[],item.income_bracket||'40m_to_100m',Number(item.marginal_tax_rate)||26.4);
        rows.rows.forEach(row=>{
          const use=String(row.yr)===String(estimate.year)&&Number(estimate.rate)>0&&row.ded;
          const saved=use?Math.floor(Math.min(row.dep,formModel.yellowLimit(item.income_bracket||'40m_to_100m'))*Number(estimate.rate)*1.1/100):row.saved;
          add(row.yr,'노란우산공제',row.dep,saved);
        });
      }else if(item.insurance_type==='national_pension'){
        const taxRows=item.national_pension_analysis?.tax_years||[];
        const deposits=new Map((item.yearly_contributions||[]).map(r=>[String(r.year),r.deposit]));
        const taxByYear=new Map(taxRows.map(r=>[String(r.year),r]));
        for(const year of new Set([...deposits.keys(),...taxByYear.keys()])){
          const row=taxByYear.get(year);
          const personal=(item.national_pension_analysis?.annual_details||[]).find(r=>String(r.year)===year)?.personal_paid;
          const amount=String(year)===String(estimate.year)&&Number(estimate.rate)>0?(row?.allowed_deduction??personal??deposits.get(year)):deposits.get(year)??row?.allowed_deduction;
          add(year,'국민연금',amount,(row?.verified&&row.source==='tax_return'?row.actual_tax_saving:null)??null);
        }
      }
    });
    const acc=selected(accounts);
    const scenario=owner==='모두'?null:pensionScenario(acc,owner,pensionModel,{year:estimate.year,rate:estimate.rate,
      band:estimate.band,transfer:estimate.transfer,destination:estimate.destination});
    const benefits=scenario?.benefits||pensionModel.calculateOwnerYearPensionTaxBenefits(acc);
    for(const [key,value] of Object.entries(benefits.cumulative.byOwnerYear||{})){
      const [groupOwner,year]=key.split('\u0000');
      const rows=acc.filter(a=>(a.owner||'모두')===groupOwner).flatMap(a=>(a.yearly_contributions||[]).filter(r=>String(r.year)===year).map(r=>({a,r})));
      const deposit=category=>rows.filter(({a})=>pensionModel.getTaxCategory(a)===category).reduce((sum,{r})=>sum+positive(r.deposit),0);
      add(year,'연금저축',deposit('pension_savings'),value.pensionTaxSaved);
      add(year,'IRP',deposit('irp'),value.irpTaxSaved);
    }
    for(const isa of isaTransfers(acc,pensionModel,{year:estimate.year,level:scenario?.level}).values())
      add(isa.year,'ISA 전환',isa.amount,isa.saved);
    return {years:[...years.values()].sort((a,b)=>b.year-a.year),products:[...products.values()]};
  }
  window.WealthTaxWorkspaceModel=Object.freeze({annual,history,progressive,pensionScenario,isaTransfers});
})();
