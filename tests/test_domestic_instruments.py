from app.services.domestic_instruments import listing_indexes, security_identifier, stock_code


def test_security_identifier_preserves_tickers_and_normalizes_broker_codes():
    assert security_identifier(" a0005g0 ") == "0005G0"
    assert security_identifier("A005930") == "005930"
    assert security_identifier("AAPL") == "AAPL"
    assert security_identifier("AABCDEF") == "AABCDEF"
    assert security_identifier("BRK.B") == "BRK.B"
    assert security_identifier("") is None
    assert security_identifier("invalid code") is None


def test_domestic_listing_preserves_codes_and_names():
    names, codes = listing_indexes([
        {"stock_code": "005930", "company_name": "삼성전자"},
        {"stock_code": "123ab0", "company_name": "예시 ETF"},
        {"stock_code": "", "company_name": "미확인"},
    ])
    assert stock_code(" 123ab0 ") == "123AB0"
    assert names["예시ETF"] == "123AB0"
    assert codes["005930"] == "삼성전자"
    assert "미확인" not in names
