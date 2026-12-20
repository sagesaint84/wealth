import unittest

from app.services.historical_fx_lookup import quotes_on_or_before


class HistoricalFxLookupTests(unittest.TestCase):
    def test_exact_previous_and_before_first(self):
        rates = {"2026-10-02": 1400.0, "2026-10-05": 1410.0}
        self.assertEqual(quotes_on_or_before(rates, [
            "2026-10-01", "2026-10-02", "20261004", "2026-10-06",
        ]), {
            "2026-10-01": None,
            "2026-10-02": (1400.0, "2026-10-02"),
            "20261004": (1400.0, "2026-10-02"),
            "2026-10-06": (1410.0, "2026-10-05"),
        })

    def test_invalid_dates_and_rates(self):
        rates = {"2026-10-01": float("nan"), "2026-10-02": 0,
                 "2026-10-03": float("inf"), "invalid": 1300,
                 "2026-10-04": 1400}
        result = quotes_on_or_before(rates, ["2026-10-03", "2026-10-04", "2026-02-30", "bad"])
        self.assertIsNone(result["2026-10-03"])
        self.assertEqual(result["2026-10-04"], (1400, "2026-10-04"))
        self.assertIsNone(result["2026-02-30"])
        self.assertIsNone(result["bad"])

    def test_empty_inputs(self):
        self.assertEqual(quotes_on_or_before({}, []), {})
        self.assertEqual(quotes_on_or_before({}, ["2026-10-01"]), {"2026-10-01": None})
