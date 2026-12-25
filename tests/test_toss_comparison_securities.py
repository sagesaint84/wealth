from datetime import date

from app.services.toss_comparison_securities import ComparisonSecurities
from app.services.toss_income_forecast import compare_live_wts
from app.services.toss_period_pnl_comparison import compare_period
from tests.test_toss_wts_income import ledger_row


def test_name_resolves_only_unique_same_currency():
    catalog = ComparisonSecurities([
        {'code': 'SPYG', 'name': 'Growth Fund', 'currency': 'USD'},
        {'code': 'OTHER', 'name': 'Growth Fund', 'currency': 'USD'},
        {'code': '123456', 'name': 'Growth Fund', 'currency': 'KRW'},
    ])
    assert catalog.resolve('USD', code='internal', name='Growth Fund') == 'INTERNAL'
    assert catalog.resolve('KRW', code='internal', name=' growth  fund ') == '123456'


def test_realized_uses_wts_symbol_and_name():
    orders = [{'side': 'sell', 'order_day': '2026-12-24', 'market': 'us',
               'currency': 'USD', 'code': 'SPYG', 'quantity': 25}]
    wts = [{'date': '2026-12-24', 'market_type': 'us', 'product_code': 'US20000929004',
            'symbol': 'SPYG', 'name': 'Growth Fund', 'quantity': 25, 'profit_loss': {'usd': -129.95}}]
    rows = compare_period(orders, wts, '2026-12-01', '2026-12-25')
    assert len(rows) == 1 and rows[0]['code'] == 'SPYG'
    assert rows[0]['wts_quantity'] == '25'


def test_income_matches_unique_holding_name():
    row = ledger_row()
    row['source_meta'].update(stock_code='internal', stock_name='삼성전자')
    api = [{'historical_date': '2026-09-01', 'symbol': '005930', 'currency': 'KRW',
            'type': 'DIVIDEND', 'amount': '8460'}]
    result = compare_live_wts(api, [row], date(2026, 9, 1), date(2026, 9, 30),
                              [{'code': '005930', 'name': '삼성전자', 'currency': 'KRW'}])
    assert result['candidate_matches'] == 1
    assert result['rows'][0]['name'] == '삼성전자'
