from __future__ import annotations

import asyncio
import re
from datetime import datetime, timezone, timedelta
from typing import Any
import xml.etree.ElementTree as ET

import httpx

from app.services.network_policy import external_network_allowed
from app.services.market_read_cache import MarketReadCache

from app.services.market_period_metrics import _calculate_market_periods
from app.services.web_finance_dividend import (
    fetch_us_dividend,
    fetch_kr_dividend,
)
from app.services.web_finance_values import (
    HEADERS, _to_float,
)

from app.services.web_finance_chart import fetch_stock_chart_data as _fetch_stock_chart_data
from app.services.web_finance_periods import (
    _get_target_dates,
    calculate_period_changes,
)

from app.services.web_quote_values import _extract_quotes

_signal_series_cache = MarketReadCache(ttl=900)


async def fetch_signal_daily_series(code: str, currency: str, market: str) -> dict[str, Any]:
    """Reuse the existing Yahoo chart route for a single adjusted daily series.

    The existing Naver XML has no explicit adjustment contract. Never mix its
    raw/unknown basis with Yahoo adjusted closes or infer splits from price jumps.
    This read is independent of refresh_all_holdings_prices and all writers.
    """
    clean = str(code).strip().upper()
    if not re.fullmatch(r"[A-Z0-9][A-Z0-9.\-]{0,19}", clean):
        return {"value": None, "error": "invalid_symbol", "retrieved_at": None}
    async def load():
        if not external_network_allowed():
            raise RuntimeError("external_network_disabled")
        # New KRX ETF identifiers can contain letters (e.g. 0015B0).
        kr = currency == "KRW" and bool(re.fullmatch(r"[A-Z0-9]{6}", clean))
        if kr:
            symbols = ([clean + ".KQ"] if market in {"KOSDAQ", "KQ"} else
                       [clean + ".KS"] if market in {"KOSPI", "KS"} else [clean + ".KS", clean + ".KQ"])
        elif currency == "USD":
            symbols = [clean]
        else:
            raise ValueError("unsupported_market")
        found = []
        async with httpx.AsyncClient(timeout=8, follow_redirects=False) as client:
            for symbol in symbols:
                response = await client.get(f"https://query1.finance.yahoo.com/v8/finance/chart/{symbol}",
                    params={"interval": "1d", "range": "10y", "includeAdjustedClose": "true", "events": "splits"}, headers=HEADERS)
                if response.status_code != 200:
                    continue
                result = response.json().get("chart", {}).get("result") or []
                if not result:
                    continue
                entry = result[0]
                meta = entry.get("meta") or {}
                if (meta.get("symbol") != symbol or meta.get("instrumentType") not in {"EQUITY", "ETF"}
                        or meta.get("currency") != currency):
                    continue
                tz = meta.get("exchangeTimezoneName")
                if tz != ("Asia/Seoul" if kr else "America/New_York"):
                    continue
                if not kr and meta.get("exchangeName") not in {"NYQ", "NMS", "NGM", "NCM", "PCX", "ASE", "BTS", "BATS"}:
                    continue  # OTC/other exchange sessions require their own calendar.
                from zoneinfo import ZoneInfo
                adjusted = entry.get("indicators", {}).get("adjclose", [{}])[0].get("adjclose", [])
                timestamps = entry.get("timestamp", [])
                if not timestamps or len(adjusted) != len(timestamps):
                    continue
                quote = entry.get("indicators", {}).get("quote", [{}])[0]
                candles = []
                for i, (ts, close) in enumerate(zip(timestamps, adjusted)):
                    if close is None:
                        continue
                    bar = {"date": datetime.fromtimestamp(ts, ZoneInfo(tz)).date().isoformat(), "close": close}
                    raw = quote.get("close") or []
                    if i < len(raw) and raw[i] and raw[i] > 0:
                        for field in ("high", "low", "volume"):
                            values = quote.get(field) or []
                            if i < len(values) and values[i] is not None:
                                bar[field] = values[i] if field == "volume" else values[i] * close / raw[i]
                    candles.append(bar)
                found.append({"candles": candles, "adjustment": "adjusted_close", "source": "Yahoo Finance 일봉 조정종가",
                              "source_url": f"https://finance.yahoo.com/quote/{symbol}/history/",
                              "calendar": "XKRX" if kr else "XNYS", "exchange": meta.get("exchangeName") or tz})
        if len(found) != 1:
            raise ValueError("daily_series_missing_or_ambiguous")
        return found[0]
    return await _signal_series_cache.get((clean, currency, market), load)



# ─────────────────────────────────────────────────────────────────────────────
# 1. 국내 주식 및 국내 상장 ETF (네이버 증권 웹 API)
# ─────────────────────────────────────────────────────────────────────────────

async def fetch_kr_stock_info(client: httpx.AsyncClient, code: str) -> dict[str, Any] | None:
    if not external_network_allowed():
        return None
    clean_code = str(code).strip().zfill(6)
    url = f"https://m.stock.naver.com/api/stock/{clean_code}/basic"
    try:
        resp = await client.get(url, headers=HEADERS, timeout=6.0)
        if resp.status_code != 200:
            return None
        data = resp.json()
        now_price = _to_float(data.get("closePrice"))
        rate = _to_float(data.get("fluctuationsRatio"))
        compare = data.get("compareToPreviousPrice") or {}
        if compare.get("name") in {"FALLING", "LOWER_LIMIT"} and rate > 0:
            rate = -rate

        return {
            "code": clean_code,
            "name": data.get("stockName") or "",
            "current_price": now_price,
            "day_change_rate": rate,
            "currency": "KRW",
        }
    except Exception:
        return None


async def fetch_kr_stock_candles(client: httpx.AsyncClient, code: str, current_price: float) -> dict[str, Any]:
    if not external_network_allowed():
        return {}
    clean_code = str(code).strip().zfill(6)
    url = f"https://fchart.stock.naver.com/sise.nhn?symbol={clean_code}&timeframe=day&count=300&requestType=0"
    try:
        resp = await client.get(url, headers=HEADERS, timeout=6.0)
        if resp.status_code != 200:
            return {"1D": 0.0, "1W": 0.0, "1M": 0.0, "YTD": 0.0, "1Y": 0.0, "candle_1d": 0.0, "_as_of": None}
        root = ET.fromstring(resp.text)
        items = root.findall(".//item")
        candles = []
        for it in items:
            raw = it.attrib.get("data", "")
            parts = raw.split("|")
            if len(parts) >= 6:
                d_str = parts[0]
                if len(d_str) == 8:
                    d_str = f"{d_str[:4]}-{d_str[4:6]}-{d_str[6:]}"
                candles.append({
                    "date": d_str,
                    "close": float(parts[4]),
                })
        result = calculate_period_changes(candles, current_price)
        if candles:
            latest_close = float(candles[-1]["close"])
            previous_close = float(candles[-2]["close"]) if len(candles) >= 2 else latest_close
            candle_1d = round(((latest_close - previous_close) / previous_close) * 100, 2) if previous_close > 0 else 0.0
            result["candle_1d"] = candle_1d
            result["_as_of"] = candles[-1]["date"]
        else:
            result["candle_1d"] = 0.0
            result["_as_of"] = None
        return result
    except Exception:
        return {"1D": 0.0, "1W": 0.0, "1M": 0.0, "YTD": 0.0, "1Y": 0.0, "candle_1d": 0.0, "_as_of": None}


# ─────────────────────────────────────────────────────────────────────────────
# 2. 미국 주식 및 미국 상장 ETF (야후 파이낸스 v8 API)
# ─────────────────────────────────────────────────────────────────────────────

async def fetch_us_stock_info(client: httpx.AsyncClient, symbol: str) -> dict[str, Any] | None:
    if not external_network_allowed():
        return None
    clean_sym = str(symbol).strip().upper()
    url = f"https://query1.finance.yahoo.com/v8/finance/chart/{clean_sym}?interval=1d&range=1y"
    try:
        resp = await client.get(url, headers=HEADERS, timeout=7.0)
        if resp.status_code != 200:
            return None
        res_json = resp.json()
        result = res_json.get("chart", {}).get("result", [])
        if not result:
            return None
        meta = result[0].get("meta", {})
        timestamps = result[0].get("timestamp", [])
        quotes = result[0].get("indicators", {}).get("quote", [{}])[0].get("close", [])
        candles = []
        for ts, c_val in zip(timestamps, quotes):
            if c_val is not None and float(c_val) > 0:
                dt_str = datetime.fromtimestamp(ts, tz=timezone.utc).strftime("%Y-%m-%d")
                candles.append({"date": dt_str, "close": float(c_val)})

        price = float(meta.get("regularMarketPrice") or (candles[-1]["close"] if candles else 0.0))
        
        # 야후 파이낸스 정규장 전일 종가 정밀 결정
        prev_close = 0.0
        if meta.get("previousClose") is not None and float(meta.get("previousClose")) > 0:
            prev_close = float(meta.get("previousClose"))
        elif len(candles) >= 2:
            prev_close = float(candles[-2]["close"])
        elif candles:
            prev_close = float(candles[-1]["close"])

        day_rate = round(((price - prev_close) / prev_close) * 100, 2) if prev_close > 0 else 0.0

        period_changes = calculate_period_changes(candles, price)
        period_changes["1D"] = day_rate
        period_changes["_as_of"] = candles[-1]["date"] if candles else None

        return {
            "code": clean_sym,
            "name": meta.get("shortName") or meta.get("symbol") or clean_sym,
            "current_price": price,
            "day_change_rate": day_rate,
            "currency": "USD",
            "period_changes": period_changes,
        }
    except Exception:
        return None


# ─────────────────────────────────────────────────────────────────────────────
# 3. 실시간 환율 (USD/KRW 등)
# ─────────────────────────────────────────────────────────────────────────────

async def fetch_fx_rate_usd_krw(client: httpx.AsyncClient | None = None) -> float:
    if not external_network_allowed():
        return 0.0
    url = "https://query1.finance.yahoo.com/v8/finance/chart/KRW=X?interval=1d&range=5d"
    should_close = False
    if client is None:
        client = httpx.AsyncClient()
        should_close = True
    try:
        resp = await client.get(url, headers=HEADERS, timeout=6.0)
        if resp.status_code == 200:
            res_json = resp.json()
            meta = res_json.get("chart", {}).get("result", [{}])[0].get("meta", {})
            from app.services.fx_validation import valid_usd_krw_rate
            rate = valid_usd_krw_rate(meta.get("regularMarketPrice"))
            if rate is not None and rate > 500:
                return round(rate, 2)
    except Exception:
        pass
    finally:
        if should_close:
            await client.aclose()
    return 0.0  # No observed quote; callers must preserve the last stored rate.


# ─────────────────────────────────────────────────────────────────────────────
# 4. 주요 시장 지수 (시장 스냅샷 및 스파크라인 차트)
# ─────────────────────────────────────────────────────────────────────────────



async def get_web_market_overview() -> dict[str, Any]:
    from app.services.web_market_overview import get_web_market_overview as operation
    return await operation()


# ─────────────────────────────────────────────────────────────────────────────
# 5. 종목별 가격 & 거래량 인터랙티브 차트 데이터 조회
# ─────────────────────────────────────────────────────────────────────────────

async def fetch_stock_chart_data(code: str, period: str = "3M") -> dict[str, Any]:
    return await _fetch_stock_chart_data(code, period, network_allowed=external_network_allowed)


# ─────────────────────────────────────────────────────────────────────────────
# 6. 전종목 일괄 병렬 시세 갱신
# ─────────────────────────────────────────────────────────────────────────────

async def refresh_all_holdings_prices(holdings: list[dict[str, Any]]) -> dict[str, Any]:
    if not external_network_allowed():
        return {"prices": {}, "daily_changes": {}, "period_rates": {}, "session_obs": {}, "fx_rate": None, "unavailable": True}
    if not holdings:
        return {"prices": {}, "daily_changes": {}, "period_rates": {}, "session_obs": {}, "fx_rate": None}

    async with httpx.AsyncClient() as client:
        fx_task = fetch_fx_rate_usd_krw(client)

        unique_codes = list({str(h.get("code", "")).strip() for h in holdings if h.get("code")})

        def is_kr_symbol(c: str) -> bool:
            return len(c) == 6 and any(ch.isdigit() for ch in c)

        kr_codes = [c for c in unique_codes if is_kr_symbol(c)]
        us_symbols = [c for c in unique_codes if not is_kr_symbol(c)]

        kr_tasks = {c: fetch_kr_stock_info(client, c) for c in kr_codes}
        us_tasks = {s: fetch_us_stock_info(client, s) for s in us_symbols}

        all_tasks = list(kr_tasks.values()) + list(us_tasks.values()) + [fx_task]
        results = await asyncio.gather(*all_tasks, return_exceptions=True)

        from app.services.fx_validation import valid_usd_krw_rate
        fx_rate = valid_usd_krw_rate(results[-1])
        stock_results = results[:-1]

        code_to_info: dict[str, dict[str, Any]] = {}
        all_codes = list(kr_tasks.keys()) + list(us_tasks.keys())
        for code, res in zip(all_codes, stock_results):
            if isinstance(res, dict) and res.get("current_price", 0) > 0:
                code_to_info[code] = res

        # 국내 종목 기간별 캔들 병렬 조회
        kr_candle_tasks = {}
        for c in kr_codes:
            if c in code_to_info:
                p = code_to_info[c]["current_price"]
                kr_candle_tasks[c] = fetch_kr_stock_candles(client, c, p)

        if kr_candle_tasks:
            kr_candle_results = await asyncio.gather(*kr_candle_tasks.values(), return_exceptions=True)
            for c, c_res in zip(kr_candle_tasks.keys(), kr_candle_results):
                if isinstance(c_res, dict):
                    code_to_info[c]["period_changes"] = c_res

    prices_by_holding_id: dict[str, float] = {}
    daily_changes: dict[str, float] = {}
    period_rates: dict[str, dict[str, float]] = {}
    session_obs: dict[str, dict] = {}

    for h in holdings:
        c = str(h.get("code", "")).strip()
        h_id = h.get("id")
        if c in code_to_info:
            info = code_to_info[c]
            p = info["current_price"]
            if p > 0:
                prices_by_holding_id[h_id] = p
            daily_changes[c.upper()] = info.get("day_change_rate", 0.0)
            if "period_changes" in info:
                period_rates[c.upper()] = info["period_changes"]
                as_of = info["period_changes"].get("_as_of")
                if as_of:
                    # Invariant 3: Coherent market-series pair
                    # Persisted pair must derive exclusively from candle series
                    candle_rate = float(info["period_changes"].get("candle_1d", info["period_changes"].get("1D", info.get("day_change_rate", 0.0))))
                    # Invariant 2: Only complete trustworthy pairs advance session_obs
                    session_obs[c.upper()] = {"rate": candle_rate, "as_of": as_of, "source": "candle_series"}

    session_dates = {code: obs["as_of"] for code, obs in session_obs.items() if obs.get("as_of")}

    return {
        "prices": prices_by_holding_id,
        "daily_changes": daily_changes,
        "period_rates": period_rates,
        "session_dates": session_dates,
        "session_obs": session_obs,
        "fx_rate": fx_rate,
    }


# ─────────────────────────────────────────────────────────────────────────────
# 6. 배당(분배금) 수집 및 1월~12월 캘린더 분석 엔진
# ─────────────────────────────────────────────────────────────────────────────


async def _legacy_get_web_dividend_summary(holdings: list[dict[str, Any]], fx_rate: float = 1385.0) -> dict[str, Any]:
    """
    전체 보유 종목에 대해 실시간 배당 정보를 집계하고,
    1월부터 12월까지의 월별 예상 배당금 캘린더 데이터를 계산합니다.
    """
    if not external_network_allowed():
        return {
            "total_annual_dividend_krw": None,
            "portfolio_yield": None,
            "monthly_avg_dividend_krw": None,
            "dividend_paying_count": 0,
            "monthly_schedule": {m: {"month": m, "total_krw": None, "items": []} for m in range(1, 13)},
            "holding_dividends": [],
            "unavailable": True,
        }
    if not holdings:
        return {
            "total_annual_dividend_krw": 0.0,
            "portfolio_yield": 0.0,
            "monthly_avg_dividend_krw": 0.0,
            "dividend_paying_count": 0,
            "monthly_schedule": {m: {"total_krw": 0.0, "items": []} for m in range(1, 13)},
            "holding_dividends": [],
        }

    async with httpx.AsyncClient(timeout=8.0) as client:
        # 중복 종목 코드 제거 후 병렬 조회
        unique_stocks = {}
        for h in holdings:
            code = str(h.get("code", "")).strip()
            if code and code not in unique_stocks:
                currency = str(h.get("currency", "KRW")).upper()
                curr_p = _to_float(h.get("current_price") or h.get("purchase_price"))
                unique_stocks[code] = (currency, curr_p)

        div_tasks = {}
        for code, (currency, curr_p) in unique_stocks.items():
            # 국내 종목 판별: 통화가 KRW이거나 6자리 단축코드(국내 신규 ETF 코드 0069M0, 0015B0, 0026S0 등 포함)
            is_kr = (currency == "KRW") or (len(code) == 6 and not code.isalpha())
            if is_kr:
                div_tasks[code] = fetch_kr_dividend(client, code, curr_p)
            else:
                div_tasks[code] = fetch_us_dividend(client, code)

        results = await asyncio.gather(*div_tasks.values(), return_exceptions=True)
        div_map = {}
        for code, res in zip(div_tasks.keys(), results):
            if isinstance(res, dict):
                div_map[code] = res
            else:
                div_map[code] = {"annual_div": 0.0, "payout_months": [], "div_yield": 0.0, "div_count": 0}

    total_annual_krw = 0.0
    total_eval_krw = 0.0
    dividend_paying_count = 0
    monthly_schedule = {m: {"month": m, "total_krw": 0.0, "items": []} for m in range(1, 13)}
    holding_dividends = []

    for h in holdings:
        code = str(h.get("code", "")).strip()
        name = str(h.get("name", code))
        qty = _to_float(h.get("quantity", 0))
        currency = str(h.get("currency", "KRW")).upper()
        curr_p = _to_float(h.get("current_price") or h.get("purchase_price"))
        market_val_krw = qty * curr_p * (fx_rate if currency == "USD" else 1.0)
        total_eval_krw += market_val_krw

        d_info = div_map.get(code, {"annual_div": 0.0, "payout_months": [], "div_yield": 0.0, "div_count": 0})
        annual_div_per_share = d_info.get("annual_div", 0.0)
        div_yield = d_info.get("div_yield", 0.0)
        payout_months = d_info.get("payout_months", [])

        annual_payout_orig = qty * annual_div_per_share
        annual_payout_krw = annual_payout_orig * (fx_rate if currency == "USD" else 1.0)

        if annual_payout_krw > 0:
            dividend_paying_count += 1
            total_annual_krw += annual_payout_krw

            # 월별 분배
            if payout_months:
                per_month_krw = annual_payout_krw / len(payout_months)
                per_month_orig = annual_payout_orig / len(payout_months)
                for m in payout_months:
                    if 1 <= m <= 12:
                        monthly_schedule[m]["total_krw"] += per_month_krw
                        monthly_schedule[m]["items"].append({
                            "account_id": h.get("account_id"),
                            "code": code,
                            "name": name,
                            "quantity": qty,
                            "currency": currency,
                            "payout_krw": round(per_month_krw, 0),
                            "payout_orig": round(per_month_orig, 2),
                            "div_yield": div_yield,
                        })

        holding_dividends.append({
            "account_id": h.get("account_id"),
            "code": code,
            "name": name,
            "quantity": qty,
            "currency": currency,
            "annual_div_per_share": annual_div_per_share,
            "div_yield": div_yield,
            "annual_payout_krw": round(annual_payout_krw, 0),
            "annual_payout_orig": round(annual_payout_orig, 2),
            "payout_months": payout_months,
            "dividend_history": d_info.get("dividend_history", []),
            "is_etf": bool(d_info.get("is_etf")),
        })

    portfolio_yield = round((total_annual_krw / total_eval_krw * 100), 2) if total_eval_krw > 0 else 0.0
    monthly_avg_krw = round(total_annual_krw / 12, 0)

    # 월별 일정 정렬
    monthly_list = []
    for m in range(1, 13):
        item = monthly_schedule[m]
        item["total_krw"] = round(item["total_krw"], 0)
        item["items"].sort(key=lambda x: x["payout_krw"], reverse=True)
        monthly_list.append(item)

    return {
        "total_annual_dividend_krw": round(total_annual_krw, 0),
        "total_evaluation_krw": round(total_eval_krw, 0),
        "portfolio_yield": portfolio_yield,
        "monthly_avg_dividend_krw": monthly_avg_krw,
        "dividend_paying_count": dividend_paying_count,
        "monthly_schedule": monthly_list,
        "holding_dividends": sorted(holding_dividends, key=lambda x: x["annual_payout_krw"], reverse=True),
    }


# Phase 10.5A-4.1 official dividend forecast source enrichment


async def get_web_dividend_summary(
    holdings: list[dict[str, Any]], fx_rate: float = 1385.0, *, username: str | None = None,
    force_refresh: bool = False, full_scan: bool = False
) -> dict[str, Any]:
    """Return the legacy forecast enriched with official domestic evidence.

    Official-source failures intentionally fail open so the existing Naver/Yahoo
    forecast remains available. OpenDART historical DPS is fill-only and never
    overwrites a non-zero legacy estimate.
    """
    summary = await _legacy_get_web_dividend_summary(holdings, fx_rate=fx_rate)
    try:
        from app.services.dividend_official_sources import (
            enrich_dividend_summary_with_official_sources,
        )

        return await enrich_dividend_summary_with_official_sources(
            summary,
            holdings,
            username=username,
            fx_rate=fx_rate,
            force_refresh=force_refresh, full_scan=full_scan,
        )
    except Exception:
        if isinstance(summary, dict):
            summary["forecast_source_policy"] = {
                "status": "official_enrichment_failed",
                "confirmed_amount_requires_structured_verification": True,
                "legacy_forecast_preserved": True,
            }
        return summary
