from __future__ import annotations

from datetime import datetime, timedelta
from typing import Any

def _calculate_market_periods(
    valid_quotes_1y: list[tuple[float, float]],
    prev_close: float,
    current_price: float,
    quotes_5m: list[float] | None = None,
    quotes_60m: list[float] | None = None,
    quotes_monthly: list[float] | None = None,
) -> dict[str, Any]:
    """
    valid_quotes_1y: [(timestamp, close_price), ...]
    quotes_5m: 당일 5분봉 종가 리스트
    quotes_60m: 1주 60분봉 종가 리스트
    quotes_monthly: 전체 월봉(1mo) 종가 리스트 (3Y/5Y/10Y/MAX 장기용)
    """
    p = current_price or (valid_quotes_1y[-1][1] if valid_quotes_1y else (quotes_5m[-1] if quotes_5m else 0.0))
    if not valid_quotes_1y and not quotes_5m and not quotes_monthly:
        empty_stat = {"change": 0.0, "change_rate": 0.0, "series": [p, p] if p else []}
        return {k: empty_stat for k in ["1D", "1W", "1M", "3M", "YTD", "1Y", "3Y", "5Y", "10Y", "MAX", "ALL"]}

    now = datetime.now()
    cur_year = now.year
    last_price = p

    # 1D: 직전 거래일 대비 (5분봉 시리즈 적용)
    prev_1d = prev_close or (valid_quotes_1y[-2][1] if len(valid_quotes_1y) >= 2 else (quotes_5m[0] if quotes_5m else last_price))
    diff_1d = last_price - prev_1d
    rate_1d = (diff_1d / prev_1d * 100) if prev_1d else 0.0
    series_1d = quotes_5m if (quotes_5m and len(quotes_5m) >= 2) else [prev_1d, last_price]

    def _get_slice(days: int) -> list[float]:
        cutoff = (now - timedelta(days=days)).timestamp()
        sub = [v[1] for v in valid_quotes_1y if v[0] >= cutoff]
        if len(sub) < 2:
            sub = [v[1] for v in valid_quotes_1y[-min(len(valid_quotes_1y), max(2, days // 2)):]]
        return sub

    # 1W: 1주일 전 대비 (60분봉 시리즈 적용)
    if quotes_60m and len(quotes_60m) >= 2:
        base_1w = quotes_60m[0]
        diff_1w = last_price - base_1w
        rate_1w = (diff_1w / base_1w * 100) if base_1w else 0.0
        series_1w = quotes_60m
    else:
        sub_1w = _get_slice(7)
        base_1w = sub_1w[0] if sub_1w else last_price
        diff_1w = last_price - base_1w
        rate_1w = (diff_1w / base_1w * 100) if base_1w else 0.0
        series_1w = sub_1w

    # 1M (30일)
    sub_1m = _get_slice(30)
    base_1m = sub_1m[0] if sub_1m else last_price
    diff_1m = last_price - base_1m
    rate_1m = (diff_1m / base_1m * 100) if base_1m else 0.0

    # 3M (90일)
    sub_3m = _get_slice(90)
    base_3m = sub_3m[0] if sub_3m else last_price
    diff_3m = last_price - base_3m
    rate_3m = (diff_3m / base_3m * 100) if base_3m else 0.0

    # YTD (연초부터)
    sub_ytd = [v[1] for v in valid_quotes_1y if datetime.fromtimestamp(v[0]).year == cur_year]
    if len(sub_ytd) < 2:
        sub_ytd = _get_slice(60)
    base_ytd = sub_ytd[0] if sub_ytd else last_price
    diff_ytd = last_price - base_ytd
    rate_ytd = (diff_ytd / base_ytd * 100) if base_ytd else 0.0

    # 1Y (365일)
    sub_1y = [v[1] for v in valid_quotes_1y]
    base_1y = sub_1y[0] if sub_1y else last_price
    diff_1y = last_price - base_1y
    rate_1y = (diff_1y / base_1y * 100) if base_1y else 0.0

    # ── 월봉 기반 장기/전체 기간 (3Y, 5Y, 10Y, MAX) ─────────────────────────
    qm = quotes_monthly or []

    # 3Y: 최근 37개월
    sub_3y = qm[-37:] if len(qm) >= 2 else (sub_1y or [last_price, last_price])
    base_3y = sub_3y[0] if sub_3y else last_price
    diff_3y = last_price - base_3y
    rate_3y = (diff_3y / base_3y * 100) if base_3y else 0.0

    # 5Y: 최근 61개월
    sub_5y = qm[-61:] if len(qm) >= 2 else sub_3y
    base_5y = sub_5y[0] if sub_5y else last_price
    diff_5y = last_price - base_5y
    rate_5y = (diff_5y / base_5y * 100) if base_5y else 0.0

    # 10Y: 최근 121개월
    sub_10y = qm[-121:] if len(qm) >= 2 else sub_5y
    base_10y = sub_10y[0] if sub_10y else last_price
    diff_10y = last_price - base_10y
    rate_10y = (diff_10y / base_10y * 100) if base_10y else 0.0

    # MAX: 전체 월봉 (지수 전체 역사)
    sub_max = qm if len(qm) >= 2 else sub_10y
    base_max = sub_max[0] if sub_max else last_price
    diff_max = last_price - base_max
    rate_max = (diff_max / base_max * 100) if base_max else 0.0

    return {
        "1D": {"change": round(diff_1d, 2), "change_rate": round(rate_1d, 2), "series": series_1d},
        "1W": {"change": round(diff_1w, 2), "change_rate": round(rate_1w, 2), "series": series_1w},
        "1M": {"change": round(diff_1m, 2), "change_rate": round(rate_1m, 2), "series": sub_1m},
        "3M": {"change": round(diff_3m, 2), "change_rate": round(rate_3m, 2), "series": sub_3m},
        "YTD": {"change": round(diff_ytd, 2), "change_rate": round(rate_ytd, 2), "series": sub_ytd},
        "1Y": {"change": round(diff_1y, 2), "change_rate": round(rate_1y, 2), "series": sub_1y},
        "3Y": {"change": round(diff_3y, 2), "change_rate": round(rate_3y, 2), "series": sub_3y},
        "5Y": {"change": round(diff_5y, 2), "change_rate": round(rate_5y, 2), "series": sub_5y},
        "10Y": {"change": round(diff_10y, 2), "change_rate": round(rate_10y, 2), "series": sub_10y},
        "MAX": {"change": round(diff_max, 2), "change_rate": round(rate_max, 2), "series": sub_max},
        "ALL": {"change": round(diff_3y, 2), "change_rate": round(rate_3y, 2), "series": sub_3y},
    }
