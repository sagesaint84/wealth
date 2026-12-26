import asyncio
from datetime import datetime
from types import SimpleNamespace
from unittest import TestCase
from unittest.mock import AsyncMock, patch
from zoneinfo import ZoneInfo

from app.services import dividend_forecast_live_cache as cache
from app.services.dividend_overview import create_dividend_overview


def sample():
    return {"checked_at": "2026-10-01T10:00:00+09:00", "summary": {
        "holding_dividends": [
            {"code": "ABC", "currency": "USD", "account_id": "a", "quantity": 10,
             "annual_div_per_share": 4},
            {"code": "ABC", "currency": "USD", "account_id": "b", "quantity": 20,
             "annual_div_per_share": 4}],
        "monthly_schedule": [{"month": 12, "total_krw": 120000, "items": [
            {"code": "ABC", "currency": "USD", "account_id": a, "quantity": q,
             "payout_orig": q * 4, "payout_krw": q * 4000, "forecast_source": "yahoo_history"}
            for a, q in [("a", 10), ("b", 20)]]}]}}


class LiveForecastTests(TestCase):
    def test_reprices_positions_and_fx_without_duplicate_events(self):
        result = cache.project(sample(), [
            {"code": "ABC", "currency": "USD", "account_id": "a", "quantity": 5, "current_price": 100},
            {"code": "ABC", "currency": "USD", "account_id": "c", "quantity": 15, "current_price": 100},
            {"code": "NEW", "currency": "KRW", "quantity": 1, "current_price": 1000}], 1400)
        self.assertEqual(result["total_annual_dividend_krw"], 112000)
        self.assertEqual(result["monthly_schedule"][11]["total_krw"], 112000)
        self.assertEqual(len(result["monthly_schedule"][11]["items"]), 2)
        self.assertEqual(result["forecast_cache"]["pending_codes"], ["NEW"])
        self.assertEqual(result["total_evaluation_krw"], 2801000)

    def test_regular_read_never_calls_external_provider(self):
        runtime = SimpleNamespace(datetime=datetime, ZoneInfo=ZoneInfo,
            get_dashboard=lambda **kw: {"holdings": [{"code": "ABC", "currency": "USD",
                "account_id": "a", "quantity": 5}], "accounts": [], "fx_rates": {"USD": 1400}},
            get_web_dividend_summary=AsyncMock(),
            _dividend_benefit_context=lambda *a, **kw: {})
        overview = create_dividend_overview(runtime)["_get_dividend_overview"]
        with patch.object(cache, "load", return_value=sample()), \
             patch("app.services.dividend_official_sources._attach_portfolio_after_tax"), \
             patch("app.services.dividend_official_sources._attach_dividend_intelligence"):
            result = asyncio.run(overview("alice", "모두"))
        self.assertEqual(result["total_annual_dividend_krw"], 28000)
        runtime.get_web_dividend_summary.assert_not_awaited()

    def test_refresh_calls_provider_and_saves(self):
        runtime = SimpleNamespace(datetime=datetime, ZoneInfo=ZoneInfo,
            get_dashboard=lambda **kw: {"holdings": [], "accounts": []},
            get_web_dividend_summary=AsyncMock(return_value={"holding_dividends": []}),
            _dividend_benefit_context=lambda *a, **kw: {})
        overview = create_dividend_overview(runtime)["_get_dividend_overview"]
        with patch.object(cache, "load", return_value=None), patch.object(cache, "save") as save, \
             patch("app.services.dividend_records.get_actual_dividend_summary", return_value={"records": []}):
            result = asyncio.run(overview("alice", "모두", force_refresh=True))
        runtime.get_web_dividend_summary.assert_awaited_once()
        save.assert_called_once()
        self.assertEqual(result["forecast_cache"]["status"], "refreshed")

    def test_no_cache_requires_explicit_refresh(self):
        runtime = SimpleNamespace(datetime=datetime, ZoneInfo=ZoneInfo,
            get_dashboard=lambda **kw: {"holdings": [], "accounts": []},
            get_web_dividend_summary=AsyncMock(), _dividend_benefit_context=lambda *a, **kw: {})
        with patch.object(cache, "load", return_value=None):
            result = asyncio.run(create_dividend_overview(runtime)["_get_dividend_overview"]("alice", "모두"))
        self.assertEqual(result["forecast_cache"]["status"], "not_cached")
        runtime.get_web_dividend_summary.assert_not_awaited()
