"""Validate observed exchange rates before treating them as current quotes."""
import math

DEFAULT_USD_KRW_RATE = 1385.0


def valid_usd_krw_rate(value: object) -> float | None:
    if isinstance(value, bool):
        return None
    try:
        rate = float(value)
    except (TypeError, ValueError, OverflowError):
        return None
    return rate if math.isfinite(rate) and rate > 0 else None


def resolve_usd_krw_rate(*values: object) -> float:
    """Prefer an available stored quote before the compatibility estimate."""
    for value in values:
        rate = valid_usd_krw_rate(value)
        if rate is not None:
            return rate
    return DEFAULT_USD_KRW_RATE
