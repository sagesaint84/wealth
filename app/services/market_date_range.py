"""On-demand daily market history for the shared date range selector."""
from __future__ import annotations

import asyncio
import math
from datetime import date, datetime, time, timedelta, timezone

import httpx

from app.services.fx_validation import valid_usd_krw_rate
from app.services.network_policy import external_network_allowed
from app.services.web_finance_values import HEADERS

INDICES = (
    ("^KS11", "코스피", "KRX", "KRW"),
    ("^KQ11", "코스닥", "KRX", "KRW"),
    ("^GSPC", "S&P", "US", "USD"),
    ("^IXIC", "나스닥", "US", "USD"),
    ("^SOX", "반도체", "US", "USD"),
)


def range_stat(response, start: date, end: date, *, fx=False):
    if isinstance(response, Exception) or getattr(response, "status_code", None) != 200:
        return None
    try:
        result = response.json()["chart"]["result"][0]
        closes = result["indicators"]["quote"][0]["close"]
        values = []
        for stamp, close in zip(result.get("timestamp", []), closes):
            day = datetime.fromtimestamp(stamp, timezone.utc).date()
            if not start <= day <= end or close is None:
                continue
            value = valid_usd_krw_rate(close) if fx else float(close)
            if value is not None and math.isfinite(value) and value > 0:
                values.append((stamp, value))
        values.sort()
        if not values:
            return None
        series = [value for _, value in values]
        change = series[-1] - series[0]
        return {"price": series[-1], "change": round(change, 2),
                "change_rate": round(change / series[0] * 100, 2), "series": series}
    except (KeyError, IndexError, TypeError, ValueError, OverflowError, OSError):
        return None


async def load_market_date_range(start: date, end: date):
    if not external_network_allowed():
        return {"markets": [], "exchange_rate": None, "unavailable": True}
    first = int(datetime.combine(start, time.min, timezone.utc).timestamp())
    last = int(datetime.combine(end + timedelta(days=1), time.min, timezone.utc).timestamp())
    symbols = [item[0] for item in INDICES] + ["KRW=X"]
    async with httpx.AsyncClient() as client:
        responses = await asyncio.gather(*(
            client.get(f"https://query1.finance.yahoo.com/v8/finance/chart/{symbol}",
                       params={"interval": "1d", "period1": first, "period2": last},
                       headers=HEADERS, timeout=8.0)
            for symbol in symbols
        ), return_exceptions=True)
    markets = []
    for (symbol, label, market, currency), response in zip(INDICES, responses):
        stat = range_stat(response, start, end)
        markets.append({"symbol": symbol, "label": label, "market": market, "currency": currency,
                        "price": stat["price"] if stat else None,
                        "periods": {"RANGE": stat} if stat else {}, "unavailable": stat is None})
    fx = range_stat(responses[-1], start, end, fx=True)
    return {"markets": markets, "exchange_rate": (
        {"rate": fx["price"], "periods": {"RANGE": fx}} if fx else None
    ), "rates": [], "unavailable": not any(not item["unavailable"] for item in markets) and not fx}
