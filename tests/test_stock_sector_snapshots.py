"""Sector snapshots preserve totals and reject incomplete breakdowns."""
from app.services.asset_records import build_stock_record_from_holdings, normalize_record


def test_stock_sector_snapshot_round_trip():
    record = build_stock_record_from_holdings([
        {"sector": "반도체", "market_value_krw": 60, "cost_value_krw": 50},
        {"sector": "반도체", "market_value_krw": 20, "cost_value_krw": 20},
        {"sector": "금융", "market_value_krw": 40, "cost_value_krw": 35},
    ], today="2026-01-01")
    assert record["total_value_krw"] == 120
    assert record["sector_values_krw"] == {"반도체": 80, "금융": 40}
    assert normalize_record(record)["sector_values_krw"] == record["sector_values_krw"]
    assert "sector_values_krw" not in normalize_record({
        **record, "sector_values_krw": {"반도체": 80},
    })
    assert "sector_values_krw" not in normalize_record({
        **record, "sector_values_krw": {"반도체": float("nan")},
    })
