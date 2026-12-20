from app.services.stock_search_parser import parse_search_results, search_currency


def test_mixed_domestic_code_with_english_label_is_krw():
    assert search_currency("0015B0", "ETF", domestic_item=True) == "KRW"
    assert parse_search_results('<a href="/item/main.naver?code=0015B0">ETF</a>') == [
        {"code": "0015B0", "name": "ETF", "currency": "KRW"},
    ]


def test_unknown_provider_preserves_legacy_currency_behavior():
    assert search_currency("AAPL", "Apple") == "USD"
    assert search_currency("005930", "Samsung") == "KRW"
