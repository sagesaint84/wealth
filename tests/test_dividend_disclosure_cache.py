from datetime import date, datetime, timedelta, timezone
from app.services.dividend_disclosure_cache import refresh_window


def test_refresh_window_and_overlap():
    now = datetime(2026, 12, 24, 1, tzinfo=timezone.utc)
    today = date(2026, 12, 24)
    entry = {"checked_at": now.isoformat(), "full_at": now.isoformat(), "as_of": today.isoformat()}
    assert refresh_window(entry, today, now) == (True, None)
    assert refresh_window(entry, today, now, force_refresh=True) == (False, today - timedelta(days=7))
    assert refresh_window(entry, today, now + timedelta(hours=1)) == (False, today - timedelta(days=7))
    assert refresh_window(entry, today, now + timedelta(days=7)) == (False, None)
    assert refresh_window({}, today, now) == (False, None)
