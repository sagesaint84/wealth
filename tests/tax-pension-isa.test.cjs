const test = require('node:test');
const assert = require('node:assert/strict');
global.window = {};
require('../app/static/wealth-pension-tax-model.js');
require('../app/static/wealth-tax-workspace-model.js');
const model = window.WealthTaxWorkspaceModel;
const pension = window.WealthPensionTaxModel;
const accounts = [
  {id:'p',owner:'A',account_type:'pension_savings',income_level:'high',isa_transfer_amount:30000000,isa_transfer_year:2025,
    yearly_contributions:[{year:2025,deposit:6000000,is_deductible:true}]},
  {id:'i',owner:'A',account_type:'irp',income_level:'high',isa_transfer_amount:10000000,isa_transfer_year:2025,
    yearly_contributions:[{year:2025,deposit:3000000,is_deductible:true}]},
  {id:'b',owner:'B',account_type:'pension_savings',income_level:'low',isa_transfer_amount:10000000,isa_transfer_year:2026}
];
test('ISA uses account transfer year, rate and shared per-owner cap', () => {
  const groups=model.isaTransfers(accounts,pension);
  assert.equal(groups.get('A\u00002025').amount,40000000);
  assert.equal(groups.get('A\u00002025').target,3000000);
  assert.equal(groups.get('A\u00002025').saved,396000);
  assert.equal(groups.get('B\u00002026').saved,165000);
});
test('history includes account ISA once in the matching year and owner', () => {
  const data=model.history([],accounts,'A',pension,{}, {year:2025,band:'high'});
  assert.equal(data.products.find(p=>p.type==='ISA 전환').saved,396000);
  assert.equal(data.years.find(r=>r.year==='2025').saved,1584000);
  assert.equal(data.years.some(r=>r.year==='2026'),false);
});
test('legacy manual transfer settings do not add a second credit', () => {
  const r=model.pensionScenario(accounts,'A',pension,{year:2025,band:'high',transfer:30000000});
  assert.equal(r.isaSaved,396000);
});
