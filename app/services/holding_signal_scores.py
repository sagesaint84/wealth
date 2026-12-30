"""Explainable directional evidence scores for completed technical signals."""
import math
from app.services.holding_chart_patterns import PATTERN_BUY, PATTERN_SELL
from app.services.holding_extra_indicators import INDICATOR_BUY, INDICATOR_SELL
from app.services.holding_divergences import DIVERGENCE_BUY, DIVERGENCE_SELL

BUY_EVENTS = frozenset({
    "GOLDEN_CROSS", "SMA20_RECOVERY", "SMA50_RECOVERY", "HIGH20", "RSI_RECOVERY", "MACD_UP",
})
SELL_EVENTS = frozenset({
    "SMA20_BREAKDOWN", "SMA50_BREAKDOWN", "DEAD_CROSS", "LOW20", "RSI_COOLING", "MACD_DOWN",
})
BUY_EVENTS = BUY_EVENTS | PATTERN_BUY | INDICATOR_BUY | DIVERGENCE_BUY
SELL_EVENTS = SELL_EVENTS | PATTERN_SELL | INDICATOR_SELL | DIVERGENCE_SELL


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
        volume_note = None
        for key in sorted(events.intersection(DIVERGENCE_BUY if side == "buy" else DIVERGENCE_SELL)):
            comparison = (day.get("divergences") or {}).get(key, {})
            if comparison.get("volume_change") in {"lower", "higher", "similar"}:
                # Reserve 10 of the 30 volume points for quieter second pivots.
                session_points = 20 if volume >= 1.2 else 15 if volume >= 1 else 10 if volume >= .8 else 0
                volume_points = session_points + (10 if comparison["volume_change"] == "lower" else 0)
                volume_note = "확인일 거래량 최대 20점 + 두 번째 지점 상대 거래량 20% 이상 감소 시 10점"
                break
        result[side] = {"total": 40 + trend + volume_points, "trigger": 40,
                        "trend": trend, "volume": volume_points, "volume_ratio": volume}
        if volume_note:
            result[side]["volume_note"] = volume_note
    return result
