"""Cache helpers for KIND ETF distribution lookups."""
from __future__ import annotations

from typing import Any

EventCache = dict[tuple[str, int], tuple[float, dict[str, Any]]]


def read_cached_events(
    cache: EventCache, key: tuple[str, int], *, now: float, ttl: float, bypass: bool
) -> dict[str, Any] | None:
    cached = cache.get(key)
    if bypass or not cached or now - cached[0] >= ttl:
        return None
    payload = cached[1]
    return {
        **payload,
        "events": [dict(event) for event in payload.get("events", [])],
        "cached": True,
    }


def write_cached_events(
    cache: EventCache, key: tuple[str, int], payload: dict[str, Any], *, now: float
) -> None:
    cache[key] = (now, payload)
