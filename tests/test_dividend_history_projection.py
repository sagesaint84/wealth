import asyncio
from datetime import date

from app.services.dividend_history_projection import apply_history_projections, parse_kodex_history, seasonal_events


def test_kodex_uses_payment_date_and_exact_code():
    events = parse_kodex_history({'dividList': [
        {'stkTicker': '379810', 'payD': '20261103', 'basicD': '20261030', 'dividA': '71'},
        {'stkTicker': '091170', 'payD': '20261103', 'dividA': '53'},
        {'stkTicker': '379810', 'payD': '', 'dividA': '10'},
    ]}, '379810')
    assert events == [{'date': '2026-11-03', 'amount': 71, 'date_kind': 'payment_date'}]


def test_history_preserves_each_amount_and_marks_ex_date():
    history = [{'date': '2026-03-10', 'amount': 0.25, 'date_kind': 'ex_date'},
               {'date': '2026-06-10', 'amount': 0.30, 'date_kind': 'ex_date'},
               {'date': '2020-09-10', 'amount': 99, 'date_kind': 'ex_date'}]
    events = seasonal_events(history, date(2026, 12, 25))
    assert [e['projected_date'] for e in events] == ['2027-03-10', '2027-06-10']
    assert [e['amount'] for e in events] == [0.25, 0.30]
    assert events[0]['date_kind'] == 'ex_date'


def test_us_projection_replaces_equal_split_per_account():
    row = {'code': 'ABC', 'name': 'ABC', 'account_id': 'a', 'currency': 'USD', 'quantity': 10,
           'annual_payout_krw': 13000, 'dividend_history': [
               {'date': '2026-03-10', 'amount': 0.25, 'date_kind': 'ex_date'},
               {'date': '2026-06-10', 'amount': 0.75, 'date_kind': 'ex_date'}]}
    schedule = [{'month': m, 'total_krw': 6500 if m in (3, 6) else 0,
                 'items': [{'code': 'ABC', 'account_id': 'a', 'payout_krw': 6500}] if m in (3, 6) else []}
                for m in range(1, 13)]
    summary = {'holding_dividends': [row], 'monthly_schedule': schedule, 'total_evaluation_krw': 100000}
    asyncio.run(apply_history_projections(summary, as_of=date(2026, 12, 25), fx_rate=1300))
    assert schedule[2]['items'][0]['payout_orig'] == 2.5
    assert schedule[5]['items'][0]['payout_orig'] == 7.5
    assert schedule[2]['items'][0]['estimated_payment_date'] is None
    assert '배당락일' in schedule[2]['items'][0]['timing_label']
    assert summary['total_annual_dividend_krw'] == 13000
