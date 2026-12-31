const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const read = name => fs.readFileSync(path.join(__dirname, '../app/static', name), 'utf8');

const elements = {};
const element = () => ({
  textContent: '', children: [],
  remove() {},
  replaceChildren() { this.children = []; },
  append(child) { this.children.push(child); }
});
const document = {
  documentElement: {dataset: {wealthInvestTab: 'overview'}},
  querySelector: () => ({hidden: false}),
  getElementById: id => elements[id] || (elements[id] = element()),
  createElement: element
};
const handlers = {};
let owner = '아빠', today = '2026-12-28';
const window = {
  addEventListener: (name, fn) => { handlers[name] = fn; },
  WealthDateHelper: {getKstIsoDate: () => today},
};
const context = vm.createContext({window, document, URLSearchParams});
for (const file of ['wealth-dashboard-account-scope.js','wealth-dashboard-pnl-model.js','wealth-dashboard-owner-model.js','wealth-trade-journal-portfolio-today.js']) {
  vm.runInContext(read(file), context);
}
const model = window.WealthDashboardOwnerModel;
const data = {
  realized_pnl_records: [
    {owner, date:today, pnl_krw:100}, {owner, date:today, pnl_krw:-40},
    {owner, date:'2026-12-27', pnl_krw:20}, {owner:'엄마', date:today, pnl_krw:500},
    {owner, date:today, pnl_krw:900, asset_type:'real_estate'},
    {owner, date:today, pnl_krw:null}
  ],
  actual_dividend_records: [
    {owner, date:today, amount_krw:200}, {owner, date:today, amount_krw:30, income_type:'account_interest'},
    {owner:'엄마', date:today, amount_krw:800}, {owner, date:'2026-12-27', amount_krw:10}
  ]
};
const summary = model.buildDashboardSummary(data, owner, {}, () => ({year:2026, month:12}), () => today).card;
assert.equal(summary.todayRealizedKrw, 60);
assert.equal(summary.todayRealizedCount, 2);
assert.equal(summary.todayIncomeKrw, 230);
assert.equal(summary.todayIncomeCount, 2);

const records = [
  {owner, order_day:today, side:'buy', amount:100},
  {owner, order_day:'2026-12-01', side:'buy', amount:50},
  {owner, order_day:today, side:'sell', amount:80},
  {owner, order_day:'2026-11-30', side:'sell', amount:900},
  {owner:'엄마', order_day:today, side:'buy', amount:700},
  {owner, order_day:'2026-12-29', side:'buy', amount:600}
];
const journal = window.WealthTradeJournalPortfolioToday.create({
  window, document, fixture:true, demo:true, getRecords:()=>records,
  family:()=>owner, amountSummary: rows => ({won:String(rows.reduce((s,r)=>s+r.amount,0)),usd:''})
});
journal.loadPortfolioToday();
const value = id => elements[id].children[0].textContent;
assert.equal(value('portfolioMonthBuy'), '150');
assert.equal(value('portfolioTodayBuy'), '100');
assert.equal(value('portfolioMonthSell'), '80');
assert.equal(value('portfolioTodaySell'), '80');
assert.equal(elements.portfolioMonthBuyCount.textContent, '', 'counts are removed from amount cards');
owner = '엄마';
handlers['wealth:journal-owner-change']();
assert.equal(value('portfolioTodayBuy'), '700');
today = '2027-01-01';
handlers['wealth:portfolio']();
assert.equal(value('portfolioMonthBuy'), '0');
console.log('Portfolio month/day checks passed');
