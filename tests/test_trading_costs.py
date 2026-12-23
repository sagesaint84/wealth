from app.services.trading_costs import rates, resolve
from app.services.rebalancing_calculator import calculate


def test_cost_resolution_prefers_holding_then_account():
    config = {'accounts': {'a': {'buy': '1', 'sell': '2', 'tax': '3'}},
              'holdings': {'h': {'buy': '0', 'sell': '1', 'tax': '0'}}}
    assert resolve(config, 'a', 'h')['sell'] == '1'
    assert resolve(config, 'a', 'other')['sell'] == '2'
    assert resolve(config, 'other', 'missing')['sell'] == '0'


def test_cost_rates_reject_excess_combined_sell_rate():
    import pytest
    with pytest.raises(ValueError):
        rates({'buy': 0, 'sell': 15, 'tax': 10})


def test_rebalancing_uses_holding_specific_costs():
    holdings = [{'id': 'a', 'currency': 'KRW', 'quantity': 10, 'current_price': 100},
                {'id': 'b', 'currency': 'KRW', 'quantity': 0, 'current_price': 100}]
    targets = [{'holding_id': 'a', 'weight': 0}, {'holding_id': 'b', 'weight': 100}]
    profiles = {'a': {'buy': 0, 'sell': 1, 'tax': 1}, 'b': {'buy': 0, 'sell': 0, 'tax': 0}}
    result = calculate(holdings, targets, cash=0, available_cash=None, cost_profiles=profiles)
    assert float(result['sell_amount']) > 0
    assert float(result['estimated_cost']) == float(result['sell_amount']) * 0.02
