"""Market day for IPO schedules and historical imports."""
from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError


def current_market_date() -> date:
    """Korean securities-market date; injected explicitly by tests."""
    try:
        market_timezone = ZoneInfo("Asia/Seoul")
    except ZoneInfoNotFoundError:
        # Some Windows test runtimes omit the IANA database. Korea has no DST,
        # so this preserves the market-date contract without using OS local time.
        market_timezone = timezone(timedelta(hours=9), name="Asia/Seoul")
    return datetime.now(market_timezone).date()
