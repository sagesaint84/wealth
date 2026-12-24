from datetime import date
import unittest
from unittest.mock import AsyncMock, patch

import httpx

from app.services import dividend_official_sources as dart
from app.services import etf_kind_distributions as kind


class DisclosureRecoveryTests(unittest.IsolatedAsyncioTestCase):
    async def test_kind_search_denial_stops_remaining_searches(self):
        summary = {"holding_dividends": [
            {"code": code, "currency": "KRW", "is_etf": True}
            for code in ("069500", "379800", "102970", "091170", "229200")
        ]}
        denied = {"status": "kind_unavailable", "events": [],
                  "failure_reasons": ["http_403"], "search_access_denied": True}
        async with httpx.AsyncClient() as client:
            with patch.object(kind, "external_network_allowed", return_value=True), \
                 patch.object(kind, "fetch_kind_etf_distribution_events",
                              new=AsyncMock(return_value=denied)) as fetch:
                result = await kind.enrich_dividend_summary_with_kind_etf_distributions(
                    summary, [], as_of=date(2026, 12, 24), client=client, full_scan=True)
        self.assertEqual(fetch.await_count, 1)
        self.assertEqual(result["forecast_source_policy"]["kind_etf_failure_reasons"], ["http_403"])

    async def test_kind_keeps_successful_filings_when_another_times_out(self):
        event = {"short_code": "069500", "record_date": "2026-12-31",
                 "payment_date": "2027-01-05", "receipt_no": "1"}
        async with httpx.AsyncClient() as client:
            with patch.object(kind, "external_network_allowed", return_value=True), \
                 patch.object(kind, "_search_filings", new=AsyncMock(return_value=[{}, {}])), \
                 patch.object(kind, "_events_from_receipt",
                              new=AsyncMock(side_effect=[[event], httpx.ReadTimeout("private")])):
                result = await kind.fetch_kind_etf_distribution_events(
                    "069500", as_of=date(2026, 12, 24), client=client, full_scan=True)
        self.assertEqual(result["status"], "kind_partial")
        self.assertEqual(result["events"], [event])
        self.assertEqual(result["failure_reasons"], ["timeout"])
        self.assertNotIn("private", str(result))

    async def test_dart_periodic_failure_does_not_skip_recent_decision(self):
        recent = {"receipt_no": "123", "receipt_date": "20261223"}
        structured = {"payment_date": "2027-01-05", "confirmed_amount": True}
        async with httpx.AsyncClient() as client:
            with patch.object(dart, "external_network_allowed", return_value=True), \
                 patch.object(dart, "_load_corp_codes", new=AsyncMock(return_value={"005930": "00126380"})), \
                 patch.object(dart, "_fetch_periodic_dividend", new=AsyncMock(side_effect=httpx.ReadTimeout("private"))), \
                 patch.object(dart, "_fetch_recent_decision", new=AsyncMock(return_value=recent)), \
                 patch.object(dart, "_fetch_structured_decision", new=AsyncMock(return_value=structured)):
                result = await dart.get_official_dividend_evidence(
                    [{"code": "005930", "currency": "KRW"}], api_key="synthetic",
                    as_of=date(2026, 12, 24), client=client, full_scan=True)
        item = result["evidence"]["005930"]
        self.assertEqual(item["structured_decision_disclosure"]["payment_date"], "2027-01-05")
        self.assertEqual(item["failure_reason"], "timeout")
        self.assertNotIn("private", str(result))
