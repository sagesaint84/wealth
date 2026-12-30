from app.services.holding_divergences import detect_divergences
from app.services.holding_signal_scores import signal_scores


def fixture(points):
    prices = []
    for (start, a), (end, b) in zip(points, points[1:]):
        prices.extend(a+(b-a)*(i-start)/(end-start) for i in range(start, end))
    prices.append(points[-1][1])
    return [{"date": str(i), "high": p+1, "low": p-1, "close": p, "volume": 100}
            for i,p in enumerate(prices)]


def test_regular_bull_uses_confirmed_pivots_and_relative_volume():
    bars = fixture([(0, 120), (25, 100), (34, 110), (45, 95), (47, 101)])
    for bar in bars[43:46]:
        bar["volume"] = 50
    oscillators = [{} for _ in bars]
    oscillators[25]["RSI"], oscillators[45]["RSI"] = 30, 40
    assert detect_divergences(bars[:-1], oscillators[:-1]) == {}
    result = detect_divergences(bars, oscillators)
    assert result["RSI_REG_BULL"]["volume_change"] == "lower"
    day = {"events": list(result), "divergences": result, "close": 101,
           "sma20": 99, "sma50": 98, "volume_ratio": 1.2}
    assert signal_scores(day)["buy"]["volume"] == 30


def test_regular_bear_and_missing_indicator():
    bars = fixture([(0, 90), (25, 110), (34, 100), (45, 115), (47, 109)])
    oscillators = [{} for _ in bars]
    oscillators[25]["MACD"], oscillators[45]["MACD"] = 3, 2
    assert "MACD_REG_BEAR" in detect_divergences(bars, oscillators)
    assert detect_divergences(bars, [{} for _ in bars]) == {}
