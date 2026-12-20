"""Pure historical FX date selection. No network or storage access."""
from bisect import bisect_right
from datetime import date, datetime
import math
from collections.abc import Iterable, Mapping


def _strict_target_date(target_date: str) -> date | None:
    text = str(target_date or "").strip()
    for date_format in ("%Y-%m-%d", "%Y%m%d"):
        try:
            candidate = datetime.strptime(text, date_format).date()
        except ValueError:
            continue
        if candidate.strftime(date_format) == text:
            return candidate
    return None


def quotes_on_or_before(
    rates: Mapping[str, float], target_dates: Iterable[str],
) -> dict[str, tuple[float, str] | None]:
    """Select the latest valid quote on or before each requested date."""
    target_dates = tuple(target_dates)
    if not target_dates:
        return {}
    eligible = {}
    for raw_date, raw_rate in rates.items():
        try:
            rate_date = datetime.strptime(str(raw_date), "%Y-%m-%d").date()
            rate = float(raw_rate)
        except (TypeError, ValueError):
            continue
        if math.isfinite(rate) and rate > 0:
            eligible[rate_date] = rate
    dates = sorted(eligible)
    result = {}
    for target in target_dates:
        parsed = _strict_target_date(target)
        index = bisect_right(dates, parsed) - 1 if parsed else -1
        result[target] = (eligible[dates[index]], dates[index].isoformat()) if index >= 0 else None
    return result

def legacy_fx_quote(rates: Mapping[str, float], target_date: str, fallback: float) -> tuple[float, str | None, str]:
    """Describe the legacy lookup without changing its numeric policy."""
    if not rates:
        return fallback, None, "default_fallback"
    clean_target = str(target_date).strip()[:10]
    if clean_target in rates:
        return rates[clean_target], clean_target, "historical_fx_cache"
    sorted_dates = sorted(rates.keys())
    index = bisect_right(sorted_dates, clean_target)
    if index:
        day = sorted_dates[index - 1]
        return rates[day], day, "historical_fx_cache"
    day = sorted_dates[0]
    return rates[day], day, "future_fallback"
