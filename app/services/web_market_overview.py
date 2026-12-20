"""Implementation delegated by the public service facade.

Runtime service references retain existing integration hooks.
"""
from __future__ import annotations

async def get_web_market_overview():
    """
    코스피, 코스닥, S&P 500, 나스닥 종합 4개 지수 및 USD/KRW 환율에 대해
    1D(5분봉), 1W(60분봉), 1M/3M/YTD/1Y(일봉)를 비동기 병렬 조회하여 제공합니다.
    """
    import app.services.web_finance as services
    from app.services.market_indicators import get_market_indicators, unavailable_market_indicators
    from app.services.cnn_fear_greed import get_cnn_fear_greed, unavailable as unavailable_cnn
    if not services.external_network_allowed():
        return {"markets": [], "exchange_rate": None, "unavailable": True, **unavailable_market_indicators()}

    indices = [
        {"symbol": "^KS11", "label": "코스피", "market": "KRX", "currency": "KRW"},
        {"symbol": "^KQ11", "label": "코스닥", "market": "KRX", "currency": "KRW"},
        {"symbol": "^GSPC", "label": "S&P", "market": "US", "currency": "USD"},
        {"symbol": "^IXIC", "label": "나스닥", "market": "US", "currency": "USD"},
        {"symbol": "^SOX", "label": "반도체", "market": "US", "currency": "USD"},
    ]
    symbols = [idx["symbol"] for idx in indices] + ["KRW=X"]

    async with services.httpx.AsyncClient() as client:
        tasks = []
        for sym in symbols:
            # 1) 당일 5분봉
            tasks.append(client.get(f"https://query1.finance.yahoo.com/v8/finance/chart/{sym}?interval=5m&range=1d", headers=services.HEADERS, timeout=6.0))
            # 2) 1주 60분봉
            tasks.append(client.get(f"https://query1.finance.yahoo.com/v8/finance/chart/{sym}?interval=60m&range=5d", headers=services.HEADERS, timeout=6.0))
            # 3) 1년 일봉
            tasks.append(client.get(f"https://query1.finance.yahoo.com/v8/finance/chart/{sym}?interval=1d&range=1y", headers=services.HEADERS, timeout=6.0))
            # 4) 전체 월봉 (3Y, 5Y, 10Y, MAX 장기용)
            tasks.append(client.get(f"https://query1.finance.yahoo.com/v8/finance/chart/{sym}?interval=1mo&range=max", headers=services.HEADERS, timeout=6.0))
        responses = await services.asyncio.gather(*tasks, get_market_indicators(client), get_cnn_fear_greed(), return_exceptions=True)
        cnn = responses.pop()
        indicators = responses.pop()
        if isinstance(indicators, Exception):
            indicators = unavailable_market_indicators()
        indicators['fear_greed'] = unavailable_cnn() if isinstance(cnn, Exception) else cnn

    overview = []
    for i, idx in enumerate(indices):
        r_5m = responses[i * 4]
        r_60m = responses[i * 4 + 1]
        r_1y = responses[i * 4 + 2]
        r_max = responses[i * 4 + 3]

        q_5m = services._extract_quotes(r_5m)
        q_60m = services._extract_quotes(r_60m)
        q_max = services._extract_quotes(r_max)

        price = 0.0
        prev_close = 0.0
        valid_quotes_1y: list[tuple[float, float]] = []
        if not isinstance(r_1y, Exception) and getattr(r_1y, "status_code", None) == 200:
            try:
                res_data = r_1y.json().get("chart", {}).get("result", [{}])[0]
                meta = res_data.get("meta", {})
                timestamps = res_data.get("timestamp", [])
                raw_quotes = res_data.get("indicators", {}).get("quote", [{}])[0].get("close", [])
                for t, q in zip(timestamps, raw_quotes):
                    if q is not None and float(q) > 0:
                        valid_quotes_1y.append((float(t), float(q)))
                price = float(meta.get("regularMarketPrice") or (valid_quotes_1y[-1][1] if valid_quotes_1y else 0.0))
                prev_close = float(meta.get("previousClose") or (valid_quotes_1y[-2][1] if len(valid_quotes_1y) >= 2 else price))
            except Exception:
                pass

        if not price and q_5m:
            price = q_5m[-1]

        periods = services._calculate_market_periods(valid_quotes_1y, prev_close, price, quotes_5m=q_5m, quotes_60m=q_60m, quotes_monthly=q_max)
        stat_1d = periods.get("1D", {})

        overview.append({
            "symbol": idx["symbol"],
            "label": idx["label"],
            "name": idx["label"],
            "market": idx["market"],
            "currency": idx["currency"],
            "price": price,
            "current_price": price,
            "change": stat_1d.get("change", 0.0),
            "change_price": stat_1d.get("change", 0.0),
            "change_rate": stat_1d.get("change_rate", 0.0),
            "series": stat_1d.get("series", [price, price]),
            "periods": periods,
        })

    # USD/KRW 환율 처리 (마지막 심볼)
    fx_idx = len(indices)
    fx_5m = responses[fx_idx * 4]
    fx_60m = responses[fx_idx * 4 + 1]
    fx_1y = responses[fx_idx * 4 + 2]
    fx_max = responses[fx_idx * 4 + 3]

    fx_q_5m = services._extract_quotes(fx_5m)
    fx_q_60m = services._extract_quotes(fx_60m)
    fx_q_max = services._extract_quotes(fx_max)

    from app.services.fx_validation import valid_usd_krw_rate
    fx_price = None
    fx_prev = None
    fx_valid_quotes_1y: list[tuple[float, float]] = []
    if not isinstance(fx_1y, Exception) and getattr(fx_1y, "status_code", None) == 200:
        try:
            res_data = fx_1y.json().get("chart", {}).get("result", [{}])[0]
            meta = res_data.get("meta", {})
            timestamps = res_data.get("timestamp", [])
            raw_quotes = res_data.get("indicators", {}).get("quote", [{}])[0].get("close", [])
            for t, q in zip(timestamps, raw_quotes):
                rate = valid_usd_krw_rate(q)
                if rate is not None:
                    fx_valid_quotes_1y.append((float(t), rate))
            fx_price = valid_usd_krw_rate(meta.get("regularMarketPrice")) or (valid_usd_krw_rate(fx_valid_quotes_1y[-1][1]) if fx_valid_quotes_1y else None)
            fx_prev = valid_usd_krw_rate(meta.get("previousClose"))
            if fx_prev is None:
                fx_prev = fx_valid_quotes_1y[-2][1] if len(fx_valid_quotes_1y) >= 2 else fx_price
        except Exception:
            pass

    if not fx_price and fx_q_5m:
        fx_price = valid_usd_krw_rate(fx_q_5m[-1])
    if fx_price is None:
        return {**indicators, "markets": overview, "exchange_rate": None}
    fx_prev = valid_usd_krw_rate(fx_prev) or fx_price

    fx_periods = services._calculate_market_periods(fx_valid_quotes_1y, fx_prev, fx_price, quotes_5m=fx_q_5m, quotes_60m=fx_q_60m, quotes_monthly=fx_q_max)
    fx_stat_1d = fx_periods.get("1D", {})

    return {
        **indicators,
        "markets": overview,
        "exchange_rate": {
            "rate": fx_price,
            "change": fx_stat_1d.get("change", 0.0),
            "change_rate": fx_stat_1d.get("change_rate", 0.0),
            "series": fx_stat_1d.get("series", [fx_price, fx_price]),
            "periods": fx_periods,
        }
    }
