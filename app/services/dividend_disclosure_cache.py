"""User-scoped persistent cache for public dividend disclosure lookups."""
from __future__ import annotations

from copy import deepcopy
from datetime import date, datetime, timedelta, timezone

from app.services.financial_json import financial_lock, read_financial_json, write_financial_json, FinancialStorageError
from app.services.network_policy import is_test_mode

FRESH_FOR = timedelta(minutes=30)
FULL_REFRESH_AFTER = timedelta(days=7)
OVERLAP_DAYS = 7
FULL_LOOKBACK_DAYS = 30


def _path(username):
    from app.services.user_manager import get_user_data_dir
    return get_user_data_dir(username) / "dividend_disclosure_cache.json"


def load_entry(username, source, code):
    if not username or is_test_mode():
        return {}
    try:
        data = read_financial_json(_path(username), default={"schema_version": 1, "entries": {}})
        if not isinstance(data, dict) or data.get("schema_version") != 1:
            return {}
        entry = data.get("entries", {}).get(source + ":" + code, {})
        return deepcopy(entry) if isinstance(entry, dict) else {}
    except (FinancialStorageError, OSError, AttributeError):
        return {}


def refresh_window(entry, today, now=None, *, force_refresh=False):
    """Return (fresh, incremental start); None means a full lookup is needed."""
    now = now or datetime.now(timezone.utc)
    try:
        checked = datetime.fromisoformat(entry["checked_at"])
        full = datetime.fromisoformat(entry["full_at"])
        if checked.tzinfo is None or full.tzinfo is None or checked > now or full > now:
            return False, None
        if now - full >= FULL_REFRESH_AFTER or entry.get("as_of") > today.isoformat():
            return False, None
        if not force_refresh and now - checked < FRESH_FOR and entry.get("as_of") == today.isoformat():
            return True, None
        start = date.fromisoformat(entry["as_of"]) - timedelta(days=OVERLAP_DAYS)
        return False, start
    except (KeyError, ValueError, TypeError):
        return False, None


def save_entry(username, source, code, value, today, *, full_refresh):
    if not username or is_test_mode():
        return
    path = _path(username)
    now = datetime.now(timezone.utc).isoformat()
    try:
        with financial_lock(path):
            data = read_financial_json(path, default={"schema_version": 1, "entries": {}})
            if not isinstance(data, dict) or data.get("schema_version") != 1 or not isinstance(data.get("entries"), dict):
                return
            key = source + ":" + code
            previous = data["entries"].get(key, {})
            if previous.get("checked_at", "") > now:
                return
            data["entries"][key] = {"checked_at": now,
                "full_at": now if full_refresh else previous.get("full_at", now),
                "as_of": today.isoformat(), "value": deepcopy(value)}
            write_financial_json(path, data)
    except (FinancialStorageError, OSError, ValueError, TypeError, AttributeError):
        # Cache failures never prevent a live lookup or overwrite corrupt storage.
        return
