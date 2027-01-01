from copy import deepcopy
from unittest.mock import patch
from app.services import planning, portfolio
from regression_support import IsolatedDataTestCase, empty_portfolio


class NetWorthCompositionTests(IsolatedDataTestCase):
    def setUp(self):
        super().setUp()
        portfolio.write_portfolio(empty_portfolio(), 'A')

    def add(self, revision, day, **extra):
        return planning.mutate('A', 'snapshot-manual', dict(
            revision=revision, owner='모두', date=day, assets=100, debt=10,
            net_worth=90, **extra))

    def test_fill_stops_before_existing_record(self):
        self.add(0, '2025-01-04')
        result = self.add(1, '2025-01-01', fill_until_next=True)
        self.assertEqual([r['date'] for r in result['history']],
                         ['2025-01-01', '2025-01-02', '2025-01-03', '2025-01-04'])
        self.assertEqual(result['history'][1]['carried_from'], '2025-01-01')
        self.assertEqual(result['history'][-1]['source'], 'manual')

    def test_retired_stock_restore_is_rejected_without_changing_history(self):
        self.add(0, '2025-01-01')
        before = planning.read_planning('A')
        with self.assertRaises(ValueError):
            planning.mutate('A', 'snapshot-restore-stocks', dict(revision=1, confirm=True))
        self.assertEqual(planning.read_planning('A'), before)

    def test_component_mismatch_rejected(self):
        with self.assertRaises(ValueError):
            self.add(0, '2025-01-01', components=dict(domestic_stock=99))
