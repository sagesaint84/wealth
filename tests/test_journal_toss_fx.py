import unittest
from unittest.mock import AsyncMock, patch

from app.services import historical_fx, journal_toss_fx
from app.services.toss_openapi import TossOpenAPI, TossOpenAPIError


class JournalFxTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        journal_toss_fx._cache.clear()

    async def test_toss_reference_is_cached_only_inside_valid_window(self):
        class Client:
            configured = True

            def credentials_current(self):
                return True

        client = Client()
        client.get_exchange_rate = AsyncMock(return_value={
            "mid_rate": 1350.25, "valid_from": "2026-10-05T09:30:00+09:00",
            "valid_until": "2026-10-05T09:31:00+09:00"})
        first = await journal_toss_fx.journal_reference_rate(client, "test", "2026-10-05 09:30:15")
        second = await journal_toss_fx.journal_reference_rate(client, "test", "2026-10-05 09:30:50")
        self.assertEqual(first, second)
        self.assertEqual(first["display_fx_rate"], 1350.25)
        self.assertEqual(first["display_fx_source"], "TOSS")
        client.get_exchange_rate.assert_awaited_once_with(
            "USD", "KRW", date_time="2026-10-05T09:30:15+09:00")
        self.assertIsNone(await journal_toss_fx.journal_reference_rate(client, "test", "2026-10-05 09:31:00"))

    async def test_unavailable_or_unverified_rates_fall_back(self):
        class Client:
            configured = True

            def credentials_current(self):
                return False

        client = Client()
        client.get_exchange_rate = AsyncMock(side_effect=TossOpenAPIError("unavailable"))
        self.assertIsNone(await journal_toss_fx.journal_reference_rate(client, "test", "2026-10-05 09:30:15"))
        self.assertIsNone(await journal_toss_fx.journal_reference_rate(client, "test", None))

    async def test_toss_request_includes_historical_timestamp(self):
        client = object.__new__(TossOpenAPI)
        client._get = AsyncMock(return_value={"baseCurrency": "USD", "quoteCurrency": "KRW",
            "rate": "1351", "midRate": "1350.25", "validFrom": "2026-10-05T09:30:00+09:00",
            "validUntil": "2026-10-05T09:31:00+09:00"})
        result = await client.get_exchange_rate("USD", "KRW", date_time="2026-10-05T09:30:15+09:00")
        self.assertEqual(result["mid_rate"], 1350.25)
        self.assertEqual(client._get.await_args.kwargs["params"]["dateTime"], "2026-10-05T09:30:15+09:00")

    def test_daily_fallback_never_uses_future_rate(self):
        with patch.object(historical_fx, "load_cached_fx", return_value={"2026-10-02": 1400, "2026-10-05": 1390}):
            self.assertEqual(historical_fx.lookup_historical_fx_strict("2026-10-03"), (1400, "2026-10-02"))
            self.assertIsNone(historical_fx.lookup_historical_fx_strict("2026-10-01"))


if __name__ == "__main__":
    unittest.main()
