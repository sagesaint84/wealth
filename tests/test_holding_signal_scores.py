from app.services.holding_signal_scores import signal_scores


def test_directional_scores_use_price_and_relative_volume():
    scores = signal_scores({"events": ["HIGH20", "MACD_DOWN"], "close": 110,
                            "sma20": 105, "sma50": 100, "volume_ratio": 1.5})
    assert scores["buy"]["total"] == 100
    assert scores["sell"]["total"] == 70
    assert scores["buy"]["volume"] == 30


def test_missing_inputs_do_not_become_zero_or_a_score():
    assert signal_scores({"events": ["DEAD_CROSS"], "close": 100})["sell"]["total"] is None
    assert signal_scores({"events": [], "close": 100}) == {}


def test_volume_thresholds_and_duplicate_events():
    for ratio, points in [(0.79, 0), (0.8, 10), (1.2, 20), (1.5, 30)]:
        score = signal_scores({"events": ["DEAD_CROSS", "MACD_DOWN"], "close": 90,
                               "sma20": 95, "sma50": 100, "volume_ratio": ratio})["sell"]
        assert score["total"] == 70 + points
