"""Validate the clock used for Toss login attempts."""
from __future__ import annotations
from datetime import datetime, timedelta, timezone
from typing import Callable
KST = timezone(timedelta(hours=9))


def _kst_now(provider: Callable[[], datetime] | None = None) -> datetime:
    dt = provider() if provider is not None else datetime.now(KST)
    if dt.tzinfo is None or dt.utcoffset() is None:
        raise ValueError("datetime must be timezone-aware")
    return dt.astimezone(KST)
