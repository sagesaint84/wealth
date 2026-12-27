import shutil
import subprocess
from pathlib import Path

import pytest


def test_estimated_cards_group_accounts_by_security_and_month():
    if not shutil.which('node'):
        pytest.skip('Node.js required')
    script = """
      const assert = require('assert');
      global.window = {};
      require(process.argv[1]);
      const group = window.WealthActualDividendDetailView.groupEstimatedItems;
      const rows = [
        {code:'379810',currency:'KRW',period:'2027-02',quantity:1400,payout_krw:95200},
        {code:'379810',currency:'KRW',period:'2027-02',quantity:831,payout_krw:56508},
        {code:'379810',currency:'KRW',period:'2027-03',quantity:10,payout_krw:680},
        {code:'379810',currency:'USD',period:'2027-02',quantity:1,payout_krw:100}];
      const result = group(rows);
      assert.equal(result.length,3);
      assert.equal(result[0].quantity,2231);
      assert.equal(result[0].payout_krw,151708);
      assert.equal(rows[0].quantity,1400);
    """
    path = Path(__file__).resolve().parents[1] / 'app/static/wealth-actual-dividend-detail-view.js'
    subprocess.run(['node', '-e', script, str(path)], check=True)


def test_wts_scales_only_matching_other_broker_holdings():
    if not shutil.which('node'):
        pytest.skip('Node.js required')
    script = """
      const assert = require('assert');
      global.window = {};
      require(process.argv[1]);
      const {mergeWts, excludeReceived, composeForecast} = window.WealthTossDividendReconciliation;
      const accounts = [{id:'t',broker:'토스증권'},{id:'k',broker:'키움증권'},{id:'n',broker:'나무'}];
      const holdings = [
        {account_id:'t',code:'SPYG',name:'SPYG',currency:'USD',quantity:200},
        {account_id:'k',code:'SPYG',name:'SPYG',currency:'USD',quantity:50},
        {account_id:'n',code:'TLT',name:'TLT',currency:'USD',quantity:10}];
      const report = {status:'ok',year:2027,monthly:[{month:1,estimated:{usd:29.45},
        stocks:[{code:'US20000929004',isin:'US20000929004',name:'SPYG',quantity:200,
          total_amount:{usd:29.45},amount:{usd:29.45}}]}]};
      const schedule = [{year:2027,month:1,period:'2027-01',items:[
        {account_id:'k',code:'SPYG',currency:'USD',quantity:50,payout_krw:999},
        {account_id:'n',code:'TLT',currency:'USD',quantity:10,payout_krw:100}]}];
      let result = mergeWts(schedule,[report],accounts,holdings,'모두',1300);
      const scaled = result[0].items.filter(i => i.forecast_source === 'toss_wts_scaled');
      assert.equal(scaled.length,1);
      assert.equal(scaled[0].account_id,'k');
      assert.ok(Math.abs(scaled[0].payout_orig - 7.3625) < 1e-8);
      assert.equal(result[0].items.filter(i => i.account_id === 'k').length,1);
      assert.equal(result[0].items.filter(i => i.account_id === 'n').length,1);
      const receipts = [{date:'2027-01-10',code:'SPYG',currency:'USD',amount:7,account_id:'k'}];
      const combined = composeForecast(schedule, {reports:[report], accounts, holdings,
        owner:'모두', fx:1300, receipts, today:'2027-01-15'});
      assert.deepEqual(combined, excludeReceived(result,receipts,accounts,holdings,'모두','2027-01-15'));
      assert.equal(combined[0].items.filter(i => i.forecast_source === 'toss_wts_scaled').length,0);
      result = excludeReceived(result,[{date:'2027-01-10',code:'SPYG',currency:'USD',amount:7,
        account_id:'k'}],accounts,holdings,'모두');
      assert.equal(result[0].items.filter(i => i.forecast_source === 'toss_wts_scaled').length,0);
      holdings[0].quantity = 0;
      result = mergeWts(schedule,[report],accounts,holdings,'모두',1300);
      assert.equal(result[0].items.filter(i => i.forecast_source === 'toss_wts_scaled').length,0);
      holdings[0].quantity = 200;
      report.monthly[0].stocks[0].quantity = 0;
      result = mergeWts(schedule,[report],accounts,holdings,'모두',1300);
      assert.equal(result[0].items.filter(i => i.forecast_source === 'toss_wts_scaled').length,0);
    """
    path = Path(__file__).resolve().parents[1] / 'app/static/wealth-toss-dividend-reconciliation.js'
    subprocess.run(['node', '-e', script, str(path)], check=True)


def test_wts_totals_are_not_multiplied_or_presented_as_securities():
    if not shutil.which('node'):
        pytest.skip('Node.js required')
    script = """
      const assert = require('assert');
      global.window = {};
      require(process.argv[1]);
      const {stockEntries, mergeWts, excludeReceived} = window.WealthTossDividendReconciliation;
      const month = {month:1, estimated:{krw:75150,usd:0}, paid:{krw:0,usd:0},
        stocks:[{code:'091170',name:'KODEX 은행',quantity:1670,amount:{krw:75150,usd:0}}]};
      const schedule = [{year:2027,month:1,period:'2027-01',items:[],total_krw:0}];
      const report = {status:'ok',year:2027,monthly:[month]};
      let result = mergeWts(schedule,[report],[],[],'모두',1300);
      assert.equal(result[0].items[0].name,'KODEX 은행');
      assert.equal(result[0].total_krw,75150);
      month.stocks[0].amount.krw = 45;
      assert.equal(stockEntries(month).entries[0].amount,75150);
      assert.equal(mergeWts(schedule,[report],[],[],'모두',1300)[0].total_krw,75150);
      month.stocks[0].total_amount = {krw:75150};
      month.stocks.push({code:'005930',name:'삼성전자',paid:true,amount:{krw:1000}});
      assert.equal(stockEntries(month).entries.length,1);
      assert.equal(stockEntries(month).entries[0].amount,75150);
      month.stocks.pop();
      delete month.stocks[0].total_amount;
      month.paid.krw = 1000;
      month.stocks[0].amount.krw = 76150;
      assert.equal(stockEntries(month).entries[0].stock.name,'KODEX 은행');
      assert.equal(stockEntries(month).entries[0].amountUnavailable,true);
      result = mergeWts(schedule,[report],[],[],'모두',1300);
      assert.equal(result[0].items[0].amountUnavailable,true);
      assert.equal(result[0].total_krw,75150);
      assert.equal(excludeReceived(result,[],[],[],'모두')[0].total_krw,75150);
    """
    path = Path(__file__).resolve().parents[1] / 'app/static/wealth-toss-dividend-reconciliation.js'
    subprocess.run(['node', '-e', script, str(path)], check=True)


def test_toss_fills_only_missing_security_month_and_uses_holding_name():
    if not shutil.which("node"):
        pytest.skip("Node.js required")
    script = """
      const assert = require('assert');
      global.window = {};
      require(process.argv[1]);
      const merge = window.WealthTossDividendReconciliation.merge;
      const schedule = [{period:'2027-01',total_krw:100,items:[{code:'005930',currency:'KRW',payout_krw:100}]},
        {period:'2027-02',total_krw:0,items:[]}];
      const items = [
        {type:'DIVIDEND',symbol:'A005930',currency:'KRW',account_id:'a',estimated_date:'2027-01-10',amount:'90'},
        {type:'DIVIDEND',symbol:'005930',currency:'KRW',account_id:'a',estimated_date:'2027-02-10',amount:'80'},
        {type:'DIVIDEND',symbol:'005930',currency:'KRW',account_id:'a',estimated_date:'2027-02-15',amount:'20'}];
      const result = merge(schedule, items, [{id:'a',source:'toss_api'}],
        [{account_id:'a',code:'005930',name:'삼성전자',currency:'KRW',quantity:5}], 1300);
      assert.equal(result[0].total_krw,100);
      assert.equal(result[1].items.length,1);
      assert.equal(result[1].items[0].name,'삼성전자');
      assert.equal(result[1].total_krw,100);
      assert.equal(schedule[1].items.length,0);
    """
    path = Path(__file__).resolve().parents[1] / "app/static/wealth-toss-dividend-reconciliation.js"
    subprocess.run(["node", "-e", script, str(path)], check=True)


def test_received_dividends_are_excluded_only_for_same_account_and_month():
    if not shutil.which("node"):
        pytest.skip("Node.js required")
    script = """
      const assert = require('assert');
      global.window = {};
      require(process.argv[1]);
      const exclude = window.WealthTossDividendReconciliation.excludeReceived;
      const accounts = [{id:'a',name:'A',owner:'father'}, {id:'b',name:'B',owner:'mother'}];
      const holdings = [{account_id:'a',code:'005930',currency:'KRW',quantity:5},
        {account_id:'b',code:'005930',currency:'KRW',quantity:7}];
      const schedule = ['2026-12','2027-01'].map(period => ({period,total_krw:120,items:[
        {code:'005930',currency:'KRW',quantity:5,payout_krw:50},
        {code:'005930',currency:'KRW',quantity:7,payout_krw:70}]}));
      const receipts = [{date:'2026-12-10',code:'A005930',currency:'KRW',amount:50,
        account_name:'A',owner:'father'},
        {date:'2027-01-10',code:'005930',currency:'KRW',amount:50,account_id:'b',income_type:'account_interest'}];
      const result = exclude(schedule,receipts,accounts,holdings,'모두');
      assert.equal(result[0].total_krw,70);
      assert.equal(result[1].total_krw,120);
      assert.equal(schedule[0].items.length,2);
      const ambiguous = exclude([{period:'2026-12',items:[{code:'005930',currency:'KRW',quantity:5,payout_krw:50}]}],
        receipts,accounts,[...holdings,{account_id:'b',code:'005930',currency:'KRW',quantity:5}],'모두');
      assert.equal(ambiguous[0].items.length,1);
    """
    path = Path(__file__).resolve().parents[1] / "app/static/wealth-toss-dividend-reconciliation.js"
    subprocess.run(["node", "-e", script, str(path)], check=True)


def test_received_isin_matches_ticker_only_in_its_account():
    if not shutil.which('node'):
        pytest.skip('Node.js required')
    script = """
      const assert = require('node:assert/strict');
      global.window = {};
      require(process.argv[1]);
      const {excludeReceived} = window.WealthTossDividendReconciliation;
      const accounts = [{id:'a',name:'ISA',broker:'키움증권',owner:'아빠'},
        {id:'b',name:'ISA',broker:'나무',owner:'아빠'}];
      const holdings = ['a','b'].map(account_id => ({account_id,code:'SPYG',isin:'US20000929004',
        currency:'USD',quantity:10}));
      const schedule = ['2026-12','2027-01'].map(period => ({period,items:['a','b'].map(account_id =>
        ({account_id,code:'SPYG',currency:'USD',payout_krw:100}))}));
      const receipt = {date:'2026-12-10',code:'US20000929004',currency:'USD',amount:1,
        account_name:'ISA',broker:'키움증권',owner:'아빠',income_type:'dividend'};
      const result = excludeReceived(schedule,[receipt],accounts,holdings,'아빠','2026-12-25');
      assert.deepEqual(result[0].items.map(x=>x.account_id),['b']);
      assert.equal(result[0].total_krw,100);
      assert.equal(result[1].items.length,2);
      assert.equal(excludeReceived(schedule,[{...receipt,date:'2026-12-30'}],accounts,holdings,'아빠','2026-12-25')[0].items.length,2);
      assert.equal(excludeReceived(schedule,[{...receipt,broker:''}],accounts,holdings,'아빠')[0].items.length,2);
      assert.equal(schedule[0].items.length,2);
    """
    path = Path(__file__).resolve().parents[1] / 'app/static/wealth-toss-dividend-reconciliation.js'
    subprocess.run(['node', '-e', script, str(path)], check=True)


def test_wts_single_account_received_dividend_exclusion():
    import subprocess
    script = """
    const assert=require('node:assert/strict');global.window={};require(process.argv[1]);
    const exclude=window.WealthTossDividendReconciliation.excludeReceived;
    const accounts=[{id:'t',broker:'토스증권',owner:'아빠'},{id:'k',broker:'키움증권',owner:'아빠'}];
    const holdings=accounts.map(a=>({account_id:a.id,code:'QQQM',isin:'US202013005',currency:'USD',quantity:10}));
    const schedule=['2026-12','2027-03'].map(period=>({period,items:[
      {code:'QQQM',currency:'USD',forecast_source:'toss_wts_annual',payout_krw:100},
      {code:'QQQM',currency:'USD',account_id:'k',payout_krw:200}]}));
    const receipt={date:'2026-12-10',code:'US202013005',currency:'USD',amount:1,account_id:'t'};
    const result=exclude(schedule,[receipt],accounts,holdings,'모두','2026-12-25');
    assert.equal(result[0].items.length,1);assert.equal(result[0].total_krw,200);
    assert.equal(result[1].items.length,2);assert.equal(schedule[0].items.length,2);
    assert.equal(exclude(schedule,[{...receipt,date:'2026-12-30'}],accounts,holdings,'모두','2026-12-25')[0].items.length,2);
    """
    path=Path(__file__).resolve().parents[1]/'app/static/wealth-toss-dividend-reconciliation.js'
    subprocess.run(['node','-e',script,str(path)],check=True)


def test_legacy_toss_receipt_resolves_only_unique_owner_account():
    script = """
    const assert=require('node:assert/strict');global.window={};require(process.argv[1]);
    const {excludeReceived}=window.WealthTossDividendReconciliation;
    const accounts=[
      {id:'t',broker:'토스증권',name:'토스 일반 계좌',owner:'아빠',source:'toss_api'},
      {id:'c',broker:'토스증권',name:'토스 자녀 계좌',owner:'자녀',source:'import'}];
    const holdings=accounts.map(a=>({account_id:a.id,code:'QQQM',currency:'USD',quantity:10}));
    const schedule=[{period:'2026-12',items:[
      {code:'QQQM',currency:'USD',forecast_source:'toss_wts_annual',payout_krw:100},
      {code:'QQQM',currency:'USD',account_id:'c',payout_krw:50}]}];
    const receipt={date:'2026-12-10',code:'QQQM',currency:'USD',amount:1,
      broker:'토스증권',owner:'아빠',account_name:'토스종합계좌'};
    const result=excludeReceived(schedule,[receipt],accounts,holdings,'모두','2026-12-25');
    assert.equal(result[0].items.length,1);
    assert.equal(result[0].items[0].account_id,'c');
    const ambiguous=[...accounts,{id:'t2',broker:'토스증권',name:'다른 계좌',owner:'아빠'}];
    assert.equal(excludeReceived(schedule,[receipt],ambiguous,holdings,'모두')[0].items.length,2);
    assert.equal(excludeReceived(schedule,[{...receipt,owner:'자녀'}],accounts,holdings,'모두')[0].items.length,2);
    assert.equal(excludeReceived(schedule,[{...receipt,date:'2026-12-30'}],accounts,holdings,'모두','2026-12-25')[0].items.length,2);
    """
    path=Path(__file__).resolve().parents[1]/'app/static/wealth-toss-dividend-reconciliation.js'
    subprocess.run(['node','-e',script,str(path)],check=True)

def test_wts_isin_and_ticker_do_not_double_count_same_holding():
    if not shutil.which('node'):
        pytest.skip('Node.js required')
    script = """
      const assert = require('assert');
      global.window = {};
      require(process.argv[1]);
      const {mergeWts} = window.WealthTossDividendReconciliation;
      const schedule = [{year:2026,month:12,period:'2026-12',items:[],total_krw:0}];
      const report = {status:'ok',year:2026,monthly:[{month:12,estimated:{usd:275.78},stocks:[
        {code:'US20201013005',name:'QQQM',quantity:280,total_amount:{usd:137.89}},
        {code:'QQQM',name:'QQQM',quantity:280,total_amount:{usd:137.89}}
      ]}]};
      const out = mergeWts(schedule,[report],[],[],'모두',1300)[0];
      assert.equal(out.items.length,1);
      assert.equal(out.items[0].code,'QQQM');
      assert.equal(out.total_krw,Math.round(137.89*1300));
    """
    path = Path(__file__).resolve().parents[1] / 'app/static/wealth-toss-dividend-reconciliation.js'
    subprocess.run(['node', '-e', script, str(path)], check=True)

def test_wts_aliases_with_mixed_holding_identifiers_are_not_counted_twice():
    if not shutil.which('node'):
        pytest.skip('Node.js required')
    script = """
      const assert = require('assert');
      global.window = {};
      require(process.argv[1]);
      const accounts = [{id:'t',broker:'토스증권',source:'toss_api'},{id:'k',broker:'키움증권'}];
      const holdings = [
        {account_id:'t',code:'US20201013005',name:'QQQM',currency:'USD',quantity:280},
        {account_id:'k',code:'QQQM',name:'QQQM',currency:'USD',quantity:280}];
      const report = {status:'ok',year:2026,monthly:[{month:12,estimated:{usd:275.78},stocks:[
        {code:'US20201013005',name:'QQQM',quantity:280,total_amount:{usd:137.89}},
        {code:'QQQM',name:'QQQM',quantity:280,total_amount:{usd:137.89}}]}]};
      const result = window.WealthTossDividendReconciliation.mergeWts(
        [{year:2026,month:12,period:'2026-12',items:[],total_krw:0}],
        [report],accounts,holdings,'모두',1300)[0];
      assert.equal(result.items.filter(x => x.forecast_source === 'toss_wts_annual').length,1);
      assert.equal(result.items[0].code,'QQQM');
    """
    path = Path(__file__).resolve().parents[1] / 'app/static/wealth-toss-dividend-reconciliation.js'
    subprocess.run(['node', '-e', script, str(path)], check=True)


def test_wts_native_usd_and_krw_conversion_are_not_two_payments():
    if not shutil.which('node'):
        pytest.skip('Node.js required')
    script = """
      const assert = require('assert');
      global.window = {};
      require(process.argv[1]);
      const {mergeWts} = window.WealthTossDividendReconciliation;
      const report = {status:'ok',year:2026,monthly:[{month:12,
        estimated:{krw:184524,usd:137.89},stocks:[
          {code:'US20201013005',name:'QQQM',quantity:280,total_amount:{krw:184524}},
          {code:'QQQM',name:'QQQM',quantity:280,total_amount:{usd:137.89}}]}]};
      const result = mergeWts([{year:2026,month:12,period:'2026-12',items:[],total_krw:0}],
        [report],[],[],'모두',1333)[0];
      assert.equal(result.items.length,1);
      assert.equal(result.items[0].currency,'USD');
      assert.equal(result.total_krw,Math.round(137.89*1333));
    """
    path = Path(__file__).resolve().parents[1] / 'app/static/wealth-toss-dividend-reconciliation.js'
    subprocess.run(['node', '-e', script, str(path)], check=True)
