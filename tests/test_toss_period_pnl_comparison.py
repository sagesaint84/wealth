from decimal import Decimal
from datetime import date
from types import SimpleNamespace
import asyncio

from app.services.toss_period_pnl_comparison import compare_period


def test_period_comparison_keeps_missing_cost_unknown_and_normalizes_codes():
    orders = [
        {"side": "sell", "filled_at": "2026-12-10 10:00:00", "market": "kr",
         "currency": "KRW", "code": "005930", "quantity": "3"},
        {"side": "buy", "order_day": "2026-12-10", "market": "kr",
         "currency": "KRW", "code": "005930", "quantity": "5"},
    ]
    wts = [{"date": "2026-12-10", "market_type": "KR", "product_code": "A005930",
            "quantity": 3, "profit_loss": {"krw": 1200}}]
    result = compare_period(orders, wts, "2026-12-01", "2026-12-25")
    assert len(result) == 1
    assert result[0]["status"] == "매입 원가 확인 필요"
    assert result[0]["api_pnl"] is None
    assert result[0]["wts_pnl"] == "1200"
    key = ("2026-12-10", "kr", "KRW", "005930")
    result = compare_period(orders, wts, "2026-12-01", "2026-12-25",
                            {key: {"quantity": Decimal(3), "net_pnl": Decimal(1200)}})
    assert result[0]["status"] == "일치"
    assert result[0]["difference"] == "0"


def test_period_comparison_includes_unmatched_and_filters_dates():
    wts = [{"date": "2026-12-12", "market_type": "us", "symbol": "AAPL",
            "quantity": 1, "profit_loss": {"usd": -2.5}},
           {"date": "2026-11-30", "market_type": "us", "symbol": "MSFT",
            "quantity": 1, "profit_loss": {"usd": 2}}]
    result = compare_period([], wts, "2026-12-01", "2026-12-25")
    assert len(result) == 1
    assert result[0]["status"] == "API 자료 없음"
    assert result[0]["wts_pnl"] == "-2.5"


def test_history_without_snapshot_is_labeled_estimate(monkeypatch):
    from app.services import toss_period_pnl_comparison as service
    monkeypatch.setattr(service, "_read", lambda *_: {"seeded_at": None})
    async def orders(*args, **kwargs):
        kwargs["sources"].update({"b": ("account",), "s": ("account",)})
        common = {"market": "kr", "currency": "KRW", "code": "005930", "quantity": "2",
                  "order_time": "10:00:00", "filled_at": None, "commission": "0", "tax": "0"}
        return {"partial": False, "rows": [
            {**common, "selection_key": "b", "side": "buy", "order_day": "2026-11-01", "average_price": "100"},
            {**common, "selection_key": "s", "side": "sell", "order_day": "2026-12-10", "average_price": "110"}]}
    monkeypatch.setattr(service, "read_orders", orders)
    runtime = SimpleNamespace(TossOpenAPI=lambda **_: SimpleNamespace(configured=True),
                              get_dashboard=lambda **_: {'holdings': []})
    class Adapter:
        def get_profit_daily(self, first, last, currency):
            rows = [{"date": "2026-12-10", "market_type": "kr", "product_code": "A005930",
                     "quantity": 2, "profit_loss": {"krw": 20}}] if currency == "KRW" else []
            return {"stocks": rows}
    result = asyncio.run(service.fetch_period(runtime, "user", "account", date(2026, 12, 1),
                                               date(2026, 12, 25), Adapter()))
    assert result["cost_basis"] == "history_estimate"
    assert result["comparisons"][0]["status"] == "추정 · 일치"
    assert Decimal(result["comparisons"][0]["api_pnl"]) == 20
