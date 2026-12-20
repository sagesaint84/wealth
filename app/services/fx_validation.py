"""Validate observed exchange rates before treating them as current quotes."""
import math


def valid_usd_krw_rate(value: object) -> float | None:
    if isinstance(value, bool):
        return None
    try:
        rate = float(value)
    except (TypeError, ValueError, OverflowError):
        return None
    return rate if math.isfinite(rate) and rate > 0 else None
