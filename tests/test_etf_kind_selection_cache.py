from app.services.etf_kind_event_cache import read_cached_events, write_cached_events
from app.services.etf_kind_selection import select_distribution_events


def test_latest_correction_selected_and_sorted():
    old = {"short_code": "123456", "record_date": "2026-01-01", "filing_datetime": "1", "receipt_no": "1"}
    new = {**old, "filing_datetime": "2", "receipt_no": "2", "payment_date": "2026-02-01"}
    other = {**old, "record_date": "2026-03-01", "payment_date": "2026-04-01"}
    assert select_distribution_events([[old, other], ValueError(), [new]]) == [new, other]


def test_cache_bypass_expiry_and_event_copy():
    cache = {}
    key = ("123456", 2026)
    write_cached_events(cache, key, {"events": [{"amount": 10}]}, now=10)
    result = read_cached_events(cache, key, now=19, ttl=10, bypass=False)
    assert result["cached"] is True
    result["events"][0]["amount"] = 20
    assert cache[key][1]["events"][0]["amount"] == 10
    assert read_cached_events(cache, key, now=20, ttl=10, bypass=False) is None
    assert read_cached_events(cache, key, now=11, ttl=10, bypass=True) is None
