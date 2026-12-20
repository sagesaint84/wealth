"""Historical IPO subscription schedule normalization."""
from __future__ import annotations

from datetime import date
from typing import Any

def _parse_iso_date(val: object) -> date | None:
    """Parse strict ISO date (YYYY-MM-DD), returning None if invalid."""
    if val is None:
        return None
    s = str(val).strip()
    if not s:
        return None
    try:
        d = date.fromisoformat(s)
        if d.isoformat() != s:
            return None
        return d
    except ValueError:
        return None


def validate_subscription_dates(start: str | None, end: str | None) -> tuple[str | None, str | None, bool]:
    """Validate subscription start and end dates strictly.

    Returns (valid_start, valid_end, is_anomalous).
    - Missing/blank inputs are preserved as None without being flagged as anomalies.
    - If either provided field is an invalid ISO date, that field becomes None and is_anomalous is True.
    - If both dates are valid ISO format but end < start, valid_end becomes None and is_anomalous is True.
    A malformed or inverted date field is never propagated as authoritative.
    """
    has_raw_start = bool(start and str(start).strip())
    has_raw_end = bool(end and str(end).strip())

    if not has_raw_start and not has_raw_end:
        return None, None, False

    parsed_start = _parse_iso_date(start)
    parsed_end = _parse_iso_date(end)

    is_anomalous = False
    valid_start: str | None = None
    valid_end: str | None = None

    if has_raw_start:
        if parsed_start is not None:
            valid_start = parsed_start.isoformat()
        else:
            valid_start = None
            is_anomalous = True

    if has_raw_end:
        if parsed_end is not None:
            valid_end = parsed_end.isoformat()
        else:
            valid_end = None
            is_anomalous = True

    if parsed_start is not None and parsed_end is not None:
        if parsed_end < parsed_start:
            valid_end = None
            is_anomalous = True

    return valid_start, valid_end, is_anomalous


def _parse_dart_date(value: object) -> str | None:
    """Parse only explicit DART date values; never infer from a listing date."""
    raw = str(value or "").strip()
    if not raw:
        return None
    match = __import__("re").search(r"(20\d{2})\D{0,3}(\d{1,2})\D{0,3}(\d{1,2})", raw)
    if not match:
        return None
    try:
        return date(int(match.group(1)), int(match.group(2)), int(match.group(3))).isoformat()
    except ValueError:
        return None


def parse_dart_subscription_schedule(structured: dict[str, Any]) -> dict[str, Any] | None:
    """Extract explicit sbd/pymd schedule fields from normalized estkRs rows."""
    rows = structured.get("general", []) if isinstance(structured, dict) else []
    for row in rows:
        if not isinstance(row, dict):
            continue
        raw_sbd = row.get("sbd")
        if not raw_sbd:
            continue
        dates = [
            _parse_dart_date(match.group(0))
            for match in __import__("re").finditer(r"20\d{2}\D{0,3}\d{1,2}\D{0,3}\d{1,2}", str(raw_sbd))
        ]
        dates = [value for value in dates if value]
        if not dates:
            continue
        start, end = dates[0], dates[-1]
        valid_start, valid_end, anomalous = validate_subscription_dates(start, end)
        if anomalous or not valid_start:
            return None
        return {
            "subscription_start": valid_start,
            "subscription_end": valid_end or valid_start,
            "payment_date": _parse_dart_date(row.get("pymd")),
            "subscription_notice_date": _parse_dart_date(row.get("sband")),
            "allocation_notice_date": _parse_dart_date(row.get("asand")),
        }
    return None
