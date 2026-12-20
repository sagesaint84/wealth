"""Read-only stock chart provider queries and candle formatting."""
from __future__ import annotations

import asyncio
from datetime import datetime, timezone, timedelta
from typing import Any
import xml.etree.ElementTree as ET

import httpx

from app.services.web_finance_values import HEADERS


async def fetch_stock_chart_data(code: str, period: str = "3M", *, network_allowed) -> dict[str, Any]:
    """
    종목 코드와 기간(1D, 1W, 1M, 3M, YTD, 1Y)을 받아
    1D(5분봉), 1W(60분봉), 1M/3M/YTD/1Y(일봉) 데이터를 정확한 기간 크기로 반환합니다.
    """
    clean_code = str(code).strip().upper()
    if not network_allowed():
        return {"code": clean_code, "period": period, "candles": [], "unavailable": True}
    is_kr = len(clean_code) == 6 and any(ch.isdigit() for ch in clean_code)

    candles: list[dict[str, Any]] = []
    stock_name = clean_code
    currency = "KRW" if is_kr else "USD"
    current_price = 0.0

    async with httpx.AsyncClient() as client:
        # 1) 국내 주식 1D(5분봉) 또는 1W(60분봉)
        if is_kr and period in ("1D", "1W"):
            interval = "5m" if period == "1D" else "60m"
            range_param = "1d" if period == "1D" else "5d"
            tasks = [
                client.get(f"https://query1.finance.yahoo.com/v8/finance/chart/{clean_code}.KS?interval={interval}&range={range_param}", headers=HEADERS, timeout=5.0),
                client.get(f"https://query1.finance.yahoo.com/v8/finance/chart/{clean_code}.KQ?interval={interval}&range={range_param}", headers=HEADERS, timeout=5.0)
            ]
            resps = await asyncio.gather(*tasks, return_exceptions=True)
            for r in resps:
                if not isinstance(r, Exception) and getattr(r, "status_code", None) == 200:
                    try:
                        res = r.json().get("chart", {}).get("result", [{}])[0]
                        meta = res.get("meta", {})
                        stock_name = meta.get("shortName") or clean_code
                        ts_list = res.get("timestamp", [])
                        q = res.get("indicators", {}).get("quote", [{}])[0]
                        opens = q.get("open", [])
                        highs = q.get("high", [])
                        lows = q.get("low", [])
                        closes = q.get("close", [])
                        volumes = q.get("volume", [])
                        valid = []
                        for i, ts in enumerate(ts_list):
                            c_val = closes[i] if i < len(closes) else None
                            if c_val is not None and float(c_val) > 0:
                                dt = datetime.fromtimestamp(ts, timezone(timedelta(hours=9)))
                                d_str = dt.strftime("%H:%M" if period == "1D" else "%m-%d %H:%M")
                                valid.append({
                                    "date": d_str,
                                    "open": float(opens[i]) if i < len(opens) and opens[i] is not None else float(c_val),
                                    "high": float(highs[i]) if i < len(highs) and highs[i] is not None else float(c_val),
                                    "low": float(lows[i]) if i < len(lows) and lows[i] is not None else float(c_val),
                                    "close": round(float(c_val), 2),
                                    "volume": int(volumes[i]) if i < len(volumes) and volumes[i] is not None else 0,
                                })
                        if valid:
                            candles = valid
                            current_price = candles[-1]["close"]
                            break
                    except Exception:
                        pass

        # 2) 해외 주식 1D(5분봉) 또는 1W(60분봉)
        elif not is_kr and period in ("1D", "1W"):
            interval = "5m" if period == "1D" else "60m"
            range_param = "1d" if period == "1D" else "5d"
            url = f"https://query1.finance.yahoo.com/v8/finance/chart/{clean_code}?interval={interval}&range={range_param}"
            try:
                r = await client.get(url, headers=HEADERS, timeout=6.0)
                if r.status_code == 200:
                    res = r.json().get("chart", {}).get("result", [{}])[0]
                    meta = res.get("meta", {})
                    stock_name = meta.get("shortName") or clean_code
                    ts_list = res.get("timestamp", [])
                    q = res.get("indicators", {}).get("quote", [{}])[0]
                    opens = q.get("open", [])
                    highs = q.get("high", [])
                    lows = q.get("low", [])
                    closes = q.get("close", [])
                    volumes = q.get("volume", [])
                    for i, ts in enumerate(ts_list):
                        c_val = closes[i] if i < len(closes) else None
                        if c_val is not None and float(c_val) > 0:
                            dt = datetime.fromtimestamp(ts, timezone(timedelta(hours=9)))
                            d_str = dt.strftime("%H:%M" if period == "1D" else "%m-%d %H:%M")
                            candles.append({
                                "date": d_str,
                                "open": float(opens[i]) if i < len(opens) and opens[i] is not None else float(c_val),
                                "high": float(highs[i]) if i < len(highs) and highs[i] is not None else float(c_val),
                                "low": float(lows[i]) if i < len(lows) and lows[i] is not None else float(c_val),
                                "close": round(float(c_val), 2),
                                "volume": int(volumes[i]) if i < len(volumes) and volumes[i] is not None else 0,
                            })
                    if candles:
                        current_price = candles[-1]["close"]
            except Exception:
                pass

        # 3) 1M, 3M, YTD, 1Y 또는 1D/1W fallback (일봉 데이터)
        if not candles:
            if is_kr:
                url = f"https://fchart.stock.naver.com/sise.nhn?symbol={clean_code}&timeframe=day&count=300&requestType=0"
                try:
                    resp = await client.get(url, headers=HEADERS, timeout=6.0)
                    if resp.status_code == 200:
                        root = ET.fromstring(resp.text)
                        items = root.findall(".//item")
                        for it in items:
                            raw = it.attrib.get("data", "")
                            parts = raw.split("|")
                            if len(parts) >= 6:
                                d_str = parts[0]
                                if len(d_str) == 8:
                                    d_str = f"{d_str[:4]}-{d_str[4:6]}-{d_str[6:]}"
                                candles.append({
                                    "date": d_str,
                                    "open": float(parts[1]),
                                    "high": float(parts[2]),
                                    "low": float(parts[3]),
                                    "close": float(parts[4]),
                                    "volume": int(parts[5]),
                                })
                        if candles:
                            current_price = candles[-1]["close"]
                except Exception:
                    pass
            else:
                url = f"https://query1.finance.yahoo.com/v8/finance/chart/{clean_code}?interval=1d&range=1y"
                try:
                    resp = await client.get(url, headers=HEADERS, timeout=7.0)
                    if resp.status_code == 200:
                        res_json = resp.json()
                        result = res_json.get("chart", {}).get("result", [{}])[0]
                        meta = result.get("meta", {})
                        stock_name = meta.get("shortName") or clean_code
                        current_price = float(meta.get("regularMarketPrice") or 0.0)

                        timestamps = result.get("timestamp", [])
                        quote = result.get("indicators", {}).get("quote", [{}])[0]
                        opens = quote.get("open", [])
                        highs = quote.get("high", [])
                        lows = quote.get("low", [])
                        closes = quote.get("close", [])
                        volumes = quote.get("volume", [])

                        for i, ts in enumerate(timestamps):
                            c_val = closes[i] if i < len(closes) else None
                            if c_val is not None and float(c_val) > 0:
                                d_str = datetime.fromtimestamp(ts, tz=timezone.utc).strftime("%Y-%m-%d")
                                candles.append({
                                    "date": d_str,
                                    "open": float(opens[i]) if i < len(opens) and opens[i] is not None else float(c_val),
                                    "high": float(highs[i]) if i < len(highs) and highs[i] is not None else float(c_val),
                                    "low": float(lows[i]) if i < len(lows) and lows[i] is not None else float(c_val),
                                    "close": round(float(c_val), 2),
                                    "volume": int(volumes[i]) if i < len(volumes) and volumes[i] is not None else 0,
                                })
                except Exception:
                    pass

            # 일봉 캔들인 경우 기간별 슬라이싱
            if candles and period not in ("1D", "1W"):
                if period == "1M":
                    candles = candles[-22:] if len(candles) >= 22 else candles
                elif period == "3M":
                    candles = candles[-65:] if len(candles) >= 65 else candles
                elif period == "YTD":
                    now_year = datetime.now().year
                    ytd_str = f"{now_year}-01-01"
                    ytd_list = [c for c in candles if c.get("date", "") >= ytd_str]
                    candles = ytd_list if ytd_list else candles[-60:]
                elif period == "1Y":
                    candles = candles[-250:] if len(candles) >= 250 else candles
            elif candles and period in ("1D", "1W"):
                candles = candles[-5:] if period == "1W" else candles[-2:]

    return {
        "code": clean_code,
        "name": stock_name,
        "currency": currency,
        "period": period,
        "current_price": current_price,
        "candles": candles,
    }
