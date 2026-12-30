from datetime import timedelta
from contextlib import nullcontext

import exchange_calendars
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.services.holding_signal_backtest import backtest_series, summarize_outcomes
from app.services.holding_signals import technical_signals


def test_outcomes_use_next_close_and_only_mature_horizons():
    days = [str(i) for i in range(8)]
    closes = [100, 200, 200, 200, 200, 200, 220, 180]
    rows = summarize_outcomes([{"date": "0", "events": ["GOLDEN_CROSS", "DEAD_CROSS"]},
                               {"date": "7", "events": ["GOLDEN_CROSS"]}], closes, days, .3)
    assert len(rows) == 2
    by_event = {r["event"]: r for r in rows}
    assert by_event["GOLDEN_CROSS"]["mean_return_pct"] == 10
    assert by_event["GOLDEN_CROSS"]["buy_net_pct"] == 9.7
    assert by_event["DEAD_CROSS"]["direction_hit_pct"] == 0
    assert by_event["DEAD_CROSS"]["buy_net_pct"] is None
    assert all(r["sessions"] == 5 and r["count"] == 1 for r in rows)


def test_signal_events_are_unchanged_when_future_bars_are_removed():
    days = [f"day-{i}" for i in range(110)]
    bars = {day: {"date": day, "close": 100 + i * .1 + (i % 9),
                  "high": 102 + i * .1 + (i % 9), "low": 98 + i * .1 + (i % 9),
                  "volume": 1000 + i} for i, day in enumerate(days)}
    closes = [bars[d]["close"] for d in days]
    full = {r["date"]: r["events"] for r in technical_signals(days, closes, bars, history_limit=20)}
    prefix = technical_signals(days[:100], closes[:100], bars, history_limit=10)
    assert all(full[r["date"]] == r["events"] for r in prefix)


def test_unverified_adjustment_is_not_backtested():
    assert backtest_series({"adjustment": "raw"}) == {"status": "adjustment_unverified", "rows": []}


def test_full_backtest_with_completed_exchange_sessions():
    calendar = exchange_calendars.get_calendar("XNYS")
    sessions = calendar.sessions_in_range("2025-01-02", "2026-10-22")[-180:]
    candles = []
    for i, session in enumerate(sessions):
        close = 100 + (i % 18) * .5
        candles.append({"date": session.date().isoformat(), "close": close,
                        "high": close + 1, "low": close - 1, "volume": 1000 + i})
    now = calendar.session_close(sessions[-1]).to_pydatetime() + timedelta(minutes=31)
    result = backtest_series({"adjustment": "adjusted_close", "calendar": "XNYS", "candles": candles}, now=now)
    assert result["status"] == "ok"
    assert result["as_of"] == candles[-1]["date"]
    assert result["rows"]
    assert all(row["sessions"] in (5, 20, 60) and row["count"] > 0 for row in result["rows"])


def test_backtest_route_restricts_owner_and_symbol(monkeypatch):
    from app.routers.holdings import create_holdings_routers
    from app.services import portfolio, web_finance, holding_signal_backtest

    snapshot = {"accounts": [{"id": "a", "owner": "아빠"}],
                "holdings": [{"account_id": "a", "code": "TEST", "currency": "USD", "quantity": 1}]}
    monkeypatch.setattr(portfolio, "read_portfolio_readonly", lambda **kwargs: snapshot)
    calls = []
    async def fetch(code, currency, market):
        calls.append((code, currency, market))
        return {"value": {"adjustment": "adjusted_close"}}
    monkeypatch.setattr(web_finance, "fetch_signal_daily_series", fetch)
    monkeypatch.setattr(holding_signal_backtest, "backtest_series", lambda *a, **kw: {"status": "ok", "rows": []})
    routers = create_holdings_routers(get_current_username=lambda request: "test",
        financial_user_locks=lambda *a: nullcontext(), read_portfolio=lambda **kw: snapshot,
        write_portfolio=lambda *a, **kw: None, get_family_members=lambda data: ["아빠", "엄마"],
        get_dashboard=lambda **kw: {})
    app = FastAPI()
    for router in routers:
        app.include_router(router)
    client = TestClient(app)
    path = "/api/holdings/signal-backtest"
    assert client.get(path, params={"code": "TEST", "currency": "USD", "owner": "엄마"}).status_code == 404
    assert client.get(path, params={"code": "OTHER", "currency": "USD", "owner": "아빠"}).status_code == 404
    assert not calls
    response = client.get(path, params={"code": "TEST", "currency": "USD", "owner": "아빠"})
    assert response.status_code == 200 and response.headers["cache-control"] == "no-store"
    assert calls == [("TEST", "USD", "US")]
