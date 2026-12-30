"""Cached, date-aligned benchmark price indices for signal diagnostics."""
from datetime import datetime
from zoneinfo import ZoneInfo
import math
import httpx
from app.services.market_read_cache import MarketReadCache
from app.services.network_policy import external_network_allowed
from app.services.web_finance_values import HEADERS

_cache = MarketReadCache(ttl=900)
BENCHMARKS = {"KOSPI": ("^KS11", "코스피", "Asia/Seoul"),
              "KOSDAQ": ("^KQ11", "코스닥", "Asia/Seoul"),
              "US": ("^GSPC", "S&P 500", "America/New_York")}


async def fetch_benchmark(market):
    if market not in BENCHMARKS or not external_network_allowed():
        return None
    symbol, label, tz = BENCHMARKS[market]
    async def load():
        async with httpx.AsyncClient(timeout=8, follow_redirects=False) as client:
            response = await client.get(f"https://query1.finance.yahoo.com/v8/finance/chart/{symbol}",
                params={"interval":"1d", "range":"1y"}, headers=HEADERS)
            response.raise_for_status()
            rows = response.json().get("chart", {}).get("result") or []
            if not rows:
                return None
            row = rows[0]
            meta = row.get("meta") or {}
            if meta.get("symbol") != symbol or meta.get("exchangeTimezoneName") != tz:
                return None
            prices = row.get("indicators", {}).get("quote", [{}])[0].get("close") or []
            closes = {}
            for ts, price in zip(row.get("timestamp") or [], prices):
                if type(price) in (int,float) and math.isfinite(price) and price > 0:
                    day = datetime.fromtimestamp(ts, ZoneInfo(tz)).date().isoformat()
                    closes[day] = price
            return {"label":label, "closes":closes}
    try:
        fetched = await _cache.get(market, load)
        return fetched.get("value") if not fetched.get("update_delayed") else None
    except (httpx.HTTPError, ValueError, KeyError, TypeError):
        return None
