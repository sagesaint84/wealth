import unittest

from app.services.trade_journal_precision import (
    _precision_values_match, _value_only_difference,
)


def values(price, amount, commission=None, tax=None):
    return dict(average_price=price, amount=amount, commission=commission, tax=tax)


class PrecisionBoundaryTests(unittest.TestCase):
    def test_usd_rounding_boundary_and_strict_limit(self):
        base = values("1.001", "100")
        self.assertTrue(_precision_values_match(base, values("1.0059", "100"), "USD"))
        self.assertFalse(_precision_values_match(base, values("1.006", "100"), "USD"))
        self.assertFalse(_precision_values_match(base, values("1.007", "100"), "USD"))

    def test_krw_rounding_boundary_and_strict_limit(self):
        base = values("100.2", "200")
        self.assertTrue(_precision_values_match(base, values("100.69", "200"), "KRW"))
        self.assertFalse(_precision_values_match(base, values("100.7", "200"), "KRW"))

    def test_fees_and_tax_do_not_mask_execution_changes(self):
        base = values("72.515", "1812.875", "1.26", None)
        detail = values("72.51", "1812.87", "30", "100")
        self.assertTrue(_precision_values_match(base, detail, "USD"))
        self.assertFalse(_precision_values_match(base, dict(detail, amount="1813.87"), "USD"))
        self.assertFalse(_precision_values_match(base, dict(detail, amount=None), "USD"))

    def test_identity_changes_are_not_precision_only(self):
        listed = ("account", "symbol", "buy", "filled", values("1", "10"))
        changed = ("account", "symbol", "sell", "filled", values("1", "10"))
        self.assertFalse(_value_only_difference(listed, changed))
        self.assertFalse(_value_only_difference(None, changed))
