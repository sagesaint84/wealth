from app.services.domestic_instruments import listing_indexes, stock_code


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
