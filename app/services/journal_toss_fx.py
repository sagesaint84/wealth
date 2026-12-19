"""Read-only, time-specific Toss reference rates for journal display."""
import asyncio
from collections import OrderedDict
from datetime import datetime, timedelta, timezone
import math
from threading import Lock

import httpx

from app.services.toss_openapi import TossOpenAPIError

KST = timezone(timedelta(hours=9))
_cache = OrderedDict()
_lock = Lock()
_CACHE_SIZE = 8192


def _aware_time(value):
    try:
        stamp = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
        return stamp if stamp.tzinfo else None
    except (ValueError, TypeError):
        return None


async def journal_reference_rate(client, username, filled_at):
    """Return a validated mid-market reference rate, or None for fallback."""
    try:
        target = datetime.strptime(filled_at, "%Y-%m-%d %H:%M:%S").replace(tzinfo=KST)
    except (TypeError, ValueError):
        return None
    if not client.configured:
        return None
    key = (username, target.replace(second=0, microsecond=0))
    with _lock:
        cached = _cache.get(key)
        if cached and cached[1] <= target < cached[2]:
            _cache.move_to_end(key)
            return cached[0]
    try:
        quote = await asyncio.wait_for(client.get_exchange_rate("USD", "KRW", date_time=target.isoformat()), 10)
    except (TossOpenAPIError, httpx.HTTPError, asyncio.TimeoutError, ValueError, TypeError):
        return None
    start, end = _aware_time(quote.get("valid_from")), _aware_time(quote.get("valid_until"))
    rate = quote.get("mid_rate")
    if not (start and end and start <= target < end and isinstance(rate, (int, float))
            and math.isfinite(rate) and rate > 0 and client.credentials_current()):
        return None
    result = {"display_fx_rate": rate, "display_fx_date": start.astimezone(KST).isoformat(timespec="seconds"),
              "display_fx_source": "TOSS"}
    with _lock:
        _cache[key] = (result, start, end)
        _cache.move_to_end(key)
        while len(_cache) > _CACHE_SIZE:
            _cache.popitem(last=False)
    return result
