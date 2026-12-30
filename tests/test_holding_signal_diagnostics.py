from app.services.holding_signal_diagnostics import diagnostics


def test_conflict_risk_relative_and_history():
    days = [f"d{i}" for i in range(65)]
    bars = {d:{"close":100+i} for i,d in enumerate(days)}
    history = [{"date":days[-1], "close":164, "events":["GOLDEN_CROSS","DEAD_CROSS"],
                "indicators":{"atr14":8.2}},
               {"date":days[-6], "events":["GOLDEN_CROSS"]}]
    benchmark = {"label":"Index", "closes":dict.fromkeys(days, 100)}
    result = diagnostics(history, days, bars, benchmark)
    assert result["conflict"]["state"] == "mixed"
    assert result["risk"]["level"] == "high"
    assert result["relative"]["values"]["20"]["difference_pp"] > 0
    outcome = result["history"][2]["outcomes"]["5"]
    assert outcome["state"] == "maintained"
    assert outcome["opposite_signal_date"] == days[-1]
    assert "20" not in result["history"][0]["outcomes"]


def test_missing_data_is_not_zero():
    result = diagnostics([{"date":"a", "close":100, "events":[]}], ["a"], {"a":{"close":100}})
    assert result["risk"]["status"] == "unavailable"
    assert result["relative"]["status"] == "unavailable"
    assert result["conflict"]["state"] == "neutral"
