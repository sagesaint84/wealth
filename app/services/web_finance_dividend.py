"""Naver and Yahoo dividend provider adapters."""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

import httpx
from app.services.network_policy import external_network_allowed
from app.services.web_finance_values import HEADERS, _to_float

async def fetch_us_dividend(client: httpx.AsyncClient, symbol: str) -> dict[str, Any]:
    """미국 주식/ETF의 1년치 배당 이력, 배당월, 주당 배당금 수집"""
    if not external_network_allowed():
        return {}
    url = f"https://query1.finance.yahoo.com/v8/finance/chart/{symbol}?interval=1d&range=1y&events=div"
    try:
        resp = await client.get(url, headers=HEADERS, timeout=6.0)
        if resp.status_code != 200:
            return {"annual_div": 0.0, "payout_months": [], "div_yield": 0.0, "div_count": 0}
        data = resp.json()
        result = (data.get("chart", {}).get("result") or [{}])[0]
        meta = result.get("meta", {})
        price = _to_float(meta.get("regularMarketPrice"))
        divs = result.get("events", {}).get("dividends", {})
        if not divs:
            return {"annual_div": 0.0, "payout_months": [], "div_yield": 0.0, "div_count": 0}

        amounts = [float(d["amount"]) for d in divs.values() if "amount" in d]
        annual_div = round(sum(amounts), 4)
        div_count = len(amounts)

        months = set()
        for d in divs.values():
            if "date" in d:
                dt = datetime.fromtimestamp(d["date"], tz=timezone.utc)
                months.add(dt.month)

        payout_months = sorted(list(months))
        if not payout_months and div_count >= 10:
            payout_months = list(range(1, 13))
        elif not payout_months and div_count == 4:
            payout_months = [3, 6, 9, 12]

        div_yield = round((annual_div / price * 100), 2) if price > 0 else 0.0

        return {
            "annual_div": annual_div,
            "payout_months": payout_months,
            "div_yield": div_yield,
            "div_count": div_count,
        }
    except Exception:
        return {"annual_div": 0.0, "payout_months": [], "div_yield": 0.0, "div_count": 0}


async def fetch_kr_dividend(client: httpx.AsyncClient, code: str, current_price: float) -> dict[str, Any]:
    """국내 주식/ETF의 배당수익률 및 배당월 수집 (일반 주식 + 국내 상장 ETF TTM 배당수익률 지원)"""
    clean_code = str(code).strip().zfill(6)
    if not external_network_allowed():
        return {}
    dvd_yield = 0.0
    dvd_amt = 0.0
    is_etf = False
    stock_name = ""

    # 1. 네이버 모바일 증권 API (ETF 배당수익률 TTM 수집)
    try:
        m_url = f"https://m.stock.naver.com/api/stock/{clean_code}/integration"
        m_resp = await client.get(m_url, headers=HEADERS, timeout=5.0)
        if m_resp.status_code == 200:
            m_data = m_resp.json()
            stock_name = m_data.get("stockName", "")
            if m_data.get("stockEndType") == "etf":
                is_etf = True
                etf_info = m_data.get("etfKeyIndicator") or {}
                etf_yield_raw = etf_info.get("dividendYieldTtm")
                if etf_yield_raw is not None:
                    dvd_yield = _to_float(etf_yield_raw)
    except Exception:
        pass

    # 2. 일반 주식이거나 ETF에서 배당수익률을 못 찾은 경우 PC 웹(main.naver) 파싱
    if dvd_yield == 0.0:
        url = f"https://finance.naver.com/item/main.naver?code={clean_code}"
        try:
            resp = await client.get(url, headers=HEADERS, timeout=6.0)
            if resp.status_code == 200:
                import re
                html = resp.text
                dvd_yield_match = re.findall(r"배당수익률.*?<em[^>]*>([^<]+)</em>", html, re.DOTALL)
                dvd_yield = _to_float(dvd_yield_match[0]) if dvd_yield_match else 0.0

                dvd_amt_match = re.findall(r"주당배당금.*?<td[^>]*>([^<]+)</td>", html, re.DOTALL)
                dvd_amt = _to_float(dvd_amt_match[0]) if dvd_amt_match else 0.0
        except Exception:
            pass

    if dvd_amt == 0.0 and dvd_yield > 0.0 and current_price > 0:
        dvd_amt = round(current_price * (dvd_yield / 100), 0)

    # 주요 분기배당 및 ETF 분배금 지급월 판별
    quarterly_codes = {"005930", "005935", "005380", "005385", "005387", "005490", "055550", "105560", "086790"}
    if clean_code in quarterly_codes:
        payout_months = [4, 5, 8, 11]  # 국내 분기배당 실제 지급월 (4월, 5월, 8월, 11월)
    elif is_etf and dvd_yield > 0:
        # 하나자산운용 1Q ETF (3, 6, 9, 12월 분기분배 추구)
        if "1q" in stock_name.lower():
            payout_months = [3, 6, 9, 12]
        elif any(w in stock_name for w in ["월배당", "커버드콜", "7%"]):
            payout_months = list(range(1, 13))
        else:
            payout_months = [1, 4, 7, 10]  # 국내 ETF 일반 분기분배월 (1, 4, 7, 10월)
    elif dvd_yield > 0:
        payout_months = [4]  # 12월 결산법인 일반 배당 지급월 (4월)
    else:
        payout_months = []

    return {
        "annual_div": dvd_amt,
        "payout_months": payout_months,
        "div_yield": dvd_yield,
        "div_count": len(payout_months),
        "is_etf": is_etf,
    }
