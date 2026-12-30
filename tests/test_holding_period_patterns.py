from datetime import timedelta
import exchange_calendars as xcals
from app.services import holding_signals as signals


def test_period_patterns_use_only_complete_exchange_bars(monkeypatch):
    calendar = xcals.get_calendar("XNYS")
    days = calendar.sessions_in_range("2021-01-04", "2026-11-25")
    candles = {d.date().isoformat(): {"close": 100+i/100, "high": 102+i/100,
               "low": 98+i/100} for i, d in enumerate(days)}
    captured = []
    def detect(bars):
        captured.append(bars)
        return {"DOUBLE_BOTTOM": {"direction": "buy"}}
    monkeypatch.setattr(signals, "detect_chart_patterns", detect)
    trends = signals.completed_trends(calendar, {k:v["close"] for k,v in candles.items()}, days[-1], candles)
    assert trends["weekly"]["date"] == "2026-11-20"
    assert trends["monthly"]["date"] == "2026-10-30"
    assert trends["weekly"]["patterns"]["DOUBLE_BOTTOM"]["direction"] == "buy"
    assert trends["monthly"]["pattern_status"] == "ok"
    assert {bars[-1]["date"] for bars in captured} == {"2026-11-20", "2026-10-30"}
    assert all(32 <= len(bars) <= 91 for bars in captured)


def test_period_patterns_do_not_invent_missing_ohlc():
    calendar = xcals.get_calendar("XNYS")
    days = calendar.sessions_in_range("2021-01-04", "2026-11-27")
    closes = {d.date().isoformat(): 100 for d in days}
    trends = signals.completed_trends(calendar, closes, days[-1], {k:{"close":v} for k,v in closes.items()})
    assert trends["weekly"]["pattern_status"] == "insufficient_data"
    assert trends["monthly"]["patterns"] == {}
