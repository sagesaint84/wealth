from datetime import datetime, timedelta, timezone

from app.services.snapshot_date import snapshot_day, snapshot_moment


def test_same_korean_day_on_utc_host_for_both_snapshot_paths():
    observed = datetime(2026, 12, 21, 15, 30, tzinfo=timezone.utc)
    assert snapshot_day(observed) == "2026-12-22"
    assert snapshot_moment(observed).isoformat() == "2026-12-22T00:30:00+09:00"


def test_timezone_conversion_and_naive_compatibility():
    west = timezone(-timedelta(hours=5))
    assert snapshot_day(datetime(2026, 12, 21, 10, 30, tzinfo=west)) == "2026-12-22"
    assert snapshot_day(datetime(2026, 12, 22, 0, 30)) == "2026-12-22"
