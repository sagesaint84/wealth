"""Date scopes used by journal reads and shared period controls."""
import json
from pathlib import Path
import subprocess

import pytest

from app.routers.trade_journal import filter_trade_dates
from app.services.trade_journal_store import JournalError

ROOT = Path(__file__).resolve().parents[1]


def test_journal_date_filter_is_inclusive_and_optional():
    rows = [{"order_day": day} for day in ("2026-12-20", "2026-12-21", "2026-12-22")]
    assert filter_trade_dates(rows, None, None) == rows
    assert filter_trade_dates(rows, "2026-12-21", "2026-12-21") == rows[1:2]
    assert filter_trade_dates(rows, "2026-12-20", "2026-12-21") == rows[:2]


@pytest.mark.parametrize("start,end", [
    ("2026-12-22", "2026-12-21"), ("2026-02-30", "2026-03-01"),
    ("20261221", "2026-12-21"), (None, "2026-12-21"),
])
def test_journal_date_filter_rejects_invalid_ranges(start, end):
    with pytest.raises(JournalError):
        filter_trade_dates([], start, end)


def test_shared_period_ranges_and_ledger_day():
    script = r"""
const fs=require('node:fs'),vm=require('node:vm');
const context={window:{}}; vm.createContext(context);
for(const f of ['wealth-period-filter-core.js','wealth-ledger-data.js'])
  vm.runInContext(fs.readFileSync('app/static/'+f,'utf8'),context);
const p=context.window.WealthPeriodFilter, ledger=context.WealthLedgerData;
const day=ledger.selectDay({transactions:[
  {date:'2026-12-21',type:'income',amount:100},
  {date:'2026-12-21',type:'expense',amount:30,category:'주거'},
  {date:'2026-12-22',type:'expense',amount:80}]},'2026-12-21');
console.log(JSON.stringify([p.dateRangeForMode('2026-12-21','1W'),
  p.dateRangeForMode('2028-02-29','1M'),p.dateRangeForMode('2026-12-21','1Y'),
  p.dateRangeForMode('2026-12-21','ALL'),p.dateRangeForMode('2026-02-30','1D'),
  day.total_income,day.total_expense,day.net_savings,day.transactions.length]));
"""
    result = subprocess.run(["node", "-e", script], cwd=ROOT, capture_output=True, text=True, check=True)
    assert json.loads(result.stdout) == [
        {"from": "2026-12-21", "to": "2026-12-27"},
        {"from": "2028-02-01", "to": "2028-02-29"},
        {"from": "2026-01-01", "to": "2026-12-31"},
        {"from": "", "to": ""}, None, 100, 30, 70, 2,
    ]
