from datetime import date
import unittest
from unittest.mock import patch

import httpx

from app.services import web_finance_dividend as provider
from app.services.dividend_official_projection import _apply_confirmed_future_overrides
from app.services.etf_kind_distributions import _apply_kind_events_to_row


class DomesticDividendMonthEvidenceTests(unittest.IsolatedAsyncioTestCase):
    async def test_yield_does_not_create_payment_months(self):
        def respond(request):
            if "integration" in str(request.url):
                return httpx.Response(200, json={
                    "stockEndType": "etf",
                    "stockName": "Example",
                    "etfKeyIndicator": {"dividendYieldTtm": "2.0"},
                })
            return httpx.Response(200, text="")

        with patch.object(provider, "external_network_allowed", return_value=True):
            async with httpx.AsyncClient(transport=httpx.MockTransport(respond)) as client:
                for code in ("379810", "005935", "395160"):
                    result = await provider.fetch_kr_dividend(client, code, 10000)
                    self.assertGreater(result["annual_div"], 0)
                    self.assertEqual(result["payout_months"], [])

    def test_confirmed_stock_event_replaces_unallocated_annual_estimate(self):
        row = {
            "code": "005935", "quantity": 10, "annual_payout_krw": 1000,
            "annual_payout_orig": 1000, "payout_months": [],
            "forecast_source": {"structured_decision_disclosure": {
                "confirmed_amount": True, "payment_date": "2026-11-27",
                "ordinary_cash_dps_krw": 50,
            }},
        }
        summary = {
            "holding_dividends": [row], "total_annual_dividend_krw": 1000,
            "monthly_schedule": [{"month": m, "items": [], "total_krw": 0} for m in range(1, 13)],
        }
        self.assertTrue(_apply_confirmed_future_overrides(
            summary, [], fx_rate=1400, as_of=date(2026, 11, 1)))
        self.assertEqual(summary["total_annual_dividend_krw"], 500)
        self.assertEqual(summary["monthly_schedule"][10]["total_krw"], 500)

    def test_kind_event_replaces_unallocated_annual_estimate(self):
        row = {"code": "379810", "quantity": 10, "annual_payout_krw": 1000,
               "annual_payout_orig": 1000, "payout_months": []}
        summary = {"monthly_schedule": [
            {"month": m, "items": [], "total_krw": 0} for m in range(1, 13)
        ]}
        events = [{"amount_per_unit_krw": 50, "record_date": "2026-10-30",
                   "payment_date": "2026-11-03"}]
        count, delta = _apply_kind_events_to_row(summary, row, events, as_of=date(2026, 11, 1))
        self.assertEqual((count, delta), (1, -500))
        self.assertEqual(row["annual_payout_krw"], 500)
