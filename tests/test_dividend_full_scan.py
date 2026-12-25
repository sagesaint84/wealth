from datetime import date, timedelta
from urllib.parse import parse_qs
import unittest
from unittest.mock import AsyncMock, patch
import httpx

from app.services import dividend_official_sources as dart
from app.services import etf_kind_distributions as kind
from app.services import web_finance


class FullScanDateTests(unittest.IsolatedAsyncioTestCase):
    async def test_full_scan_recollects_market_estimates(self):
        holdings = [
            {"code": "005930", "currency": "KRW", "quantity": 10},
            {"code": "AAPL", "currency": "USD", "quantity": 2},
        ]
        kr = AsyncMock(side_effect=[
            {"annual_div": 100, "payout_months": [4]},
            {"annual_div": 200, "payout_months": [4]},
        ])
        us = AsyncMock(return_value={"annual_div": 4, "payout_months": [3, 6, 9, 12]})
        async def enrich(summary, *args, **kwargs):
            return summary
        with patch.object(web_finance, "external_network_allowed", return_value=True), \
             patch.object(web_finance, "fetch_kr_dividend", kr), \
             patch.object(web_finance, "fetch_us_dividend", us), \
             patch("app.services.dividend_official_sources.enrich_dividend_summary_with_official_sources", side_effect=enrich):
            first = await web_finance.get_web_dividend_summary(holdings)
            refreshed = await web_finance.get_web_dividend_summary(holdings, full_scan=True)
        self.assertEqual(kr.await_count, 2)
        self.assertEqual(us.await_count, 2)
        self.assertEqual(first["monthly_schedule"][3]["total_krw"], 1000)
        self.assertEqual(refreshed["monthly_schedule"][3]["total_krw"], 2000)

    async def test_dart_370_day_window(self):
        day = date(2026, 12, 24)
        requests = []
        def respond(request):
            requests.append(request)
            return httpx.Response(200, json={"status": "013"})
        async with httpx.AsyncClient(transport=httpx.MockTransport(respond)) as client:
            self.assertIsNone(await dart._fetch_recent_decision(client, "test", "12345678", as_of=day, lookback_days=370))
        self.assertEqual(requests[0].url.params["bgn_de"], (day - timedelta(days=370)).strftime("%Y%m%d"))

    async def test_kind_370_day_window(self):
        day = date(2026, 12, 24)
        requests = []
        def respond(request):
            requests.append(request)
            return httpx.Response(200, text="<table></table>")
        async with httpx.AsyncClient(transport=httpx.MockTransport(respond)) as client:
            await kind._search_filings(client, "069500", as_of=day, lookback_days=370)
        fields = parse_qs(requests[0].content.decode())
        self.assertEqual(fields["fromDate"], [(day - timedelta(days=370)).isoformat()])
        self.assertEqual(fields["toDate"], [day.isoformat()])
