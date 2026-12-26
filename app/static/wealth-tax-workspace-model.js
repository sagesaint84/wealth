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
  function history(insurances,accounts,owner,pensionModel,formModel) {
    const years=new Map(), products=new Map();
    const add=(year,type,deposit,saved)=>{
      if(!/^\d{4}$/.test(String(year)))return;
      const row=years.get(String(year))||{year:String(year),values:{},deposit:0,saved:0,unknown:false};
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
        rows.rows.forEach(row=>add(row.yr,'노란우산공제',row.dep,row.saved));
      }else if(item.insurance_type==='national_pension'){
        const taxRows=item.national_pension_analysis?.tax_years||[];
        const deposits=new Map((item.yearly_contributions||[]).map(r=>[String(r.year),r.deposit]));
        const taxByYear=new Map(taxRows.map(r=>[String(r.year),r]));
        for(const year of new Set([...deposits.keys(),...taxByYear.keys()])){
          const row=taxByYear.get(year);
          add(year,'국민연금',deposits.get(year)??row?.allowed_deduction,(row?.verified&&row.source==='tax_return'?row.actual_tax_saving:null)??null);
        }
      }
    });
    const acc=selected(accounts), benefits=pensionModel.calculateOwnerYearPensionTaxBenefits(acc);
    for(const [key,value] of Object.entries(benefits.cumulative.byOwnerYear||{})){
      const [groupOwner,year]=key.split('\u0000');
      const rows=acc.filter(a=>(a.owner||'모두')===groupOwner).flatMap(a=>(a.yearly_contributions||[]).filter(r=>String(r.year)===year).map(r=>({a,r})));
      const deposit=category=>rows.filter(({a})=>pensionModel.getTaxCategory(a)===category).reduce((sum,{r})=>sum+positive(r.deposit),0);
      add(year,'연금저축',deposit('pension_savings'),value.pensionTaxSaved);
      add(year,'IRP',deposit('irp'),value.irpTaxSaved);
    }
    return {years:[...years.values()].sort((a,b)=>b.year-a.year),products:[...products.values()]};
  }
  window.WealthTaxWorkspaceModel=Object.freeze({annual,history,progressive});
})();
