from app.services.portfolio_account_dashboard import build_dashboard_accounts
from app.services.portfolio import to_number


def test_toss_cash_uses_provider_key_without_cross_account_fallback():
    data = {"settings": {"cash_balances": {"a": {"KRW": 0}},
                         "toss_cash": {"10": {"KRW": 900}, "20": {"KRW": 200}, "30": {"KRW": 300}}},
            "accounts": [{"id": "a", "broker": "토스증권", "account_key": "10", "source": "toss_api"},
                         {"id": "b", "broker": "토스증권", "account_key": "20", "source": "toss_api"},
                         {"id": "c", "broker": "토스증권", "source": "toss_api"}]}
    result = build_dashboard_accounts(data, 1400, to_number, lambda: 2026)
    assert result["a"]["cash_total_krw"] == 0
    assert result["b"]["cash_total_krw"] == 200
    assert result["c"]["cash_source"] == "unavailable"
    assert result["c"]["cash_total_krw"] == 0
    assert result["a"]["cash_known_currencies"] == ["KRW"]
    assert result["b"]["cash_known_currencies"] == ["KRW"]
    assert result["c"]["cash_known_currencies"] == []


def test_nonfinite_cash_is_unknown_and_cannot_poison_totals():
    data = {"settings": {"cash_balances": {"a": {"KRW": float("nan"), "USD": 0}}},
            "accounts": [{"id": "a", "broker": "토스증권"}]}
    result = build_dashboard_accounts(data, 1400, to_number, lambda: 2026)["a"]
    assert result["cash_known_currencies"] == ["USD"]
    assert result["cash_total_krw"] == 0
