import unittest
from decimal import Decimal

from app.services.toss_remaining_cost_estimate import remaining_position_estimates


class RemainingCostEstimateTests(unittest.TestCase):
    def test_last_sale_uses_remaining_average(self):
        holding = {"account_id": "a", "source": "toss_api", "broker": "토스증권",
                   "code": "005930", "currency": "KRW", "quantity": 3, "avg_price": 100}
        sale = {"market": "kr", "currency": "KRW", "code": "005930", "side": "sell",
                "order_day": "2026-12-01", "quantity": 2, "average_price": 120,
                "commission": 1, "tax": 2}
        result = remaining_position_estimates([sale], [holding], "a")
        row = result[("2026-12-01", "kr", "KRW", "005930")]
        self.assertEqual(row["net_pnl"], Decimal(37))

    def test_later_purchase_or_other_account_prevents_estimate(self):
        holding = {"account_id": "a", "source": "toss_api", "broker": "토스증권",
                   "code": "AAPL", "currency": "USD", "quantity": 3, "avg_price": 100}
        sale = {"market": "us", "currency": "USD", "code": "AAPL", "side": "sell",
                "order_day": "2026-12-01", "quantity": 2, "average_price": 120}
        buy = {**sale, "side": "buy", "order_day": "2026-12-02"}
        self.assertEqual(remaining_position_estimates([sale, buy], [holding], "a"), {})
        self.assertEqual(remaining_position_estimates([sale], [holding], "b"), {})
