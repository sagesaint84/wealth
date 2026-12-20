import unittest
from copy import deepcopy

from app.services.broker_holdings_sync import (
    DOMESTIC_MARKET, OVERSEAS_MARKET, ResolvedHoldingScope,
    UnverifiedHoldingMarketError, holding_market_group, holding_matches_scope,
    replace_holdings_in_scopes,
)
from app.services.ledger_import_identity import _document_duplicate_flags


class HoldingMarketScopeTests(unittest.TestCase):
    def test_known_and_unknown_markets(self):
        self.assertEqual(holding_market_group({"market": "KRX"}), DOMESTIC_MARKET)
        for market in ("US", "TOSS_US", "NH_JP", "NH_HK", "NH_CN"):
            self.assertEqual(holding_market_group({"market": market}), OVERSEAS_MARKET)
        self.assertEqual(holding_market_group({"currency": "KRW"}), DOMESTIC_MARKET)
        self.assertIsNone(holding_market_group({"market": "UNRECOGNIZED", "currency": "USD"}))
        self.assertIsNone(holding_market_group({}))

    def test_unknown_does_not_match_overseas(self):
        row = {"account_id": "a", "market": "UNRECOGNIZED"}
        self.assertFalse(holding_matches_scope(row, ResolvedHoldingScope("a", OVERSEAS_MARKET)))

    def test_unknown_existing_holding_preserves_data(self):
        data = {"holdings": [{"account_id": "a", "source": "kb_api", "market": "UNRECOGNIZED"}]}
        before = deepcopy(data)
        with self.assertRaises(UnverifiedHoldingMarketError):
            replace_holdings_in_scopes(data, [], source="kb_api",
                scopes=[ResolvedHoldingScope("a", OVERSEAS_MARKET)])
        self.assertEqual(data, before)


class DocumentDuplicateIndexTests(unittest.TestCase):
    def test_existing_and_repeated_rows_are_warnings(self):
        row = {"date": "2026-10-01", "type": "expense", "owner": "a", "amount": "100.00"}
        other = {**row, "amount": "200"}
        self.assertEqual(_document_duplicate_flags([row, other, other], [row]), [True, False, True])

    def test_empty_selection(self):
        self.assertEqual(_document_duplicate_flags([], []), [])
