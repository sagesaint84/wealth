"""Explainable directional evidence scores for completed technical signals."""
import math

BUY_EVENTS = frozenset({
    "GOLDEN_CROSS", "SMA20_RECOVERY", "SMA50_RECOVERY", "HIGH20", "RSI_RECOVERY", "MACD_UP",
})
SELL_EVENTS = frozenset({
    "SMA20_BREAKDOWN", "SMA50_BREAKDOWN", "DEAD_CROSS", "LOW20", "RSI_COOLING", "MACD_DOWN",
})


def signal_scores(day):
    """Score each triggered direction separately using completed-session data."""
    events = set(day.get("events") or ())
    close = day.get("close")
    averages = (day.get("sma20"), day.get("sma50"))
    volume = day.get("volume_ratio")

    def valid(value):
        return type(value) in (int, float) and math.isfinite(value) and value >= 0

    result = {}
    for side, codes in (("buy", BUY_EVENTS), ("sell", SELL_EVENTS)):
        if not events.intersection(codes):
            continue
        if not valid(close) or not all(valid(a) and a > 0 for a in averages) or not valid(volume):
            result[side] = {"total": None, "reason": "이동평균 또는 거래량 자료 부족"}
            continue
        trend = sum(15 for average in averages
                    if (close > average if side == "buy" else close < average))
        volume_points = 30 if volume >= 1.5 else 20 if volume >= 1.2 else 10 if volume >= 0.8 else 0
        result[side] = {"total": 40 + trend + volume_points, "trigger": 40,
                        "trend": trend, "volume": volume_points, "volume_ratio": volume}
    return result
