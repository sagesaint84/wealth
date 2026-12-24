from datetime import date, timedelta
from urllib.parse import parse_qs
import unittest
import httpx

from app.services import dividend_official_sources as dart
from app.services import etf_kind_distributions as kind


class FullScanDateTests(unittest.IsolatedAsyncioTestCase):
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
