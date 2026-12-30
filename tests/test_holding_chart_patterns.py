from app.services.holding_chart_patterns import detect_chart_patterns
from app.services.holding_extra_indicators import extra_indicators


def bars_from_points(points):
    closes = []
    for (start, a), (end, b) in zip(points, points[1:]):
        closes.extend(a + (b-a)*(i-start)/(end-start) for i in range(start, end))
    closes.append(points[-1][1])
    return [{"close": c, "high": c+1, "low": c-1, "volume": 100} for c in closes]


def test_double_bottom_requires_a_close_above_neckline():
    bars = bars_from_points([(0, 125), (12, 100), (18, 110), (25, 100), (31, 111), (32, 112)])
    assert "DOUBLE_BOTTOM" in detect_chart_patterns(bars)
    assert "DOUBLE_BOTTOM" not in detect_chart_patterns(bars[:-1])
    assert detect_chart_patterns([{"close": 100}] * 40) == {}


def test_indicator_gaps_reset_volume_and_ohlc_state():
    bars = [{"close": 100+i, "high": 101+i, "low": 99+i, "volume": 100} for i in range(40)]
    result = extra_indicators(bars + [{"close": 100}, bars[0]])
    assert "adx14" in result[35]
    assert result[-1]["events"] == [] and "obv" not in result[-1]
