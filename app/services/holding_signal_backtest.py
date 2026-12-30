"""Historical signal outcomes, using the same prefix-only signal rules as the screen."""
from collections import defaultdict
from datetime import datetime, timezone
from statistics import mean

from app.services.holding_signal_scores import BUY_EVENTS, SELL_EVENTS
from app.services.holding_signals import analyze_sessions, exchange_calendar, technical_signals

HORIZONS = (5, 20, 60)


def summarize_outcomes(history, closes, days, cost_pct):
    """Enter at the next session close; measure subsequent close-to-close changes."""
    index = {day: i for i, day in enumerate(days)}
    samples = defaultdict(list)
    for signal in history:
        i = index[signal["date"]]
        entry = i + 1
        for event in set(signal.get("events") or ()) & (BUY_EVENTS | SELL_EVENTS):
            for horizon in HORIZONS:
                exit_index = entry + horizon
                if exit_index >= len(closes):
                    continue
                change = (closes[exit_index] / closes[entry] - 1) * 100
                samples[event, horizon].append(change)
    rows = []
    for (event, horizon), changes in sorted(samples.items()):
        buy = event in BUY_EVENTS
        rows.append({"event": event, "side": "buy" if buy else "sell", "sessions": horizon,
                     "count": len(changes), "mean_return_pct": round(mean(changes), 3),
                     "direction_hit_pct": round(100 * sum(v > 0 if buy else v < 0 for v in changes) / len(changes), 1),
                     "buy_net_pct": round(mean(changes) - cost_pct, 3) if buy else None})
    return rows


def backtest_series(series, *, now=None, observed_at=None, cost_pct=0.3):
    now = now or datetime.now(timezone.utc)
    if series.get("adjustment") != "adjusted_close":
        return {"status": "adjustment_unverified", "rows": []}
    calendar = exchange_calendar(series["calendar"])
    checked = analyze_sessions(series["candles"], series["calendar"], now=now,
                               observed_at=observed_at, calendar=calendar)
    if checked["status"] != "ok":
        return {"status": checked["status"], "rows": []}
    end = checked["as_of"]
    bars = {bar["date"]: bar for bar in series["candles"] if bar["date"] <= end}
    sessions = [s.date().isoformat() for s in calendar.sessions_in_range(min(bars), end)]
    continuous = []
    for day in reversed(sessions):
        if day not in bars:
            break
        continuous.append(day)
    days = continuous[:402][::-1]
    if len(days) < 102:
        return {"status": "insufficient_data", "rows": []}
    closes = [bars[day]["close"] for day in days]
    # The first 90 sessions warm up indicators. Each event is calculated from its own prefix.
    limit = min(252, len(days) - 90)
    history = technical_signals(days, closes, bars, history_limit=limit)
    return {"status": "ok", "as_of": end, "signal_sessions": limit, "cost_pct": cost_pct,
            "rows": summarize_outcomes(history, closes, days, cost_pct)}
