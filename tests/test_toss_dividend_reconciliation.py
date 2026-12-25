import shutil
import subprocess
from pathlib import Path

import pytest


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
