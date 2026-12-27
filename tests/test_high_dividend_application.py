from datetime import date
from unittest import TestCase

from app.services.dividend_event_identity import build_dividend_event_identity
from app.services.high_dividend_application import (
    annotate_actual, annotate_forecast, general_account, qualifies,
)
from app.services.tax.financial_income_projection import build_financial_income_projection


class HighDividendApplicationTests(TestCase):
    def test_legacy_general_account_and_current_year_record_date(self):
        account = {'id': 'legacy', 'broker': '토스증권', 'owner': '아빠', 'source': 'toss_api'}
        self.assertTrue(general_account({'broker': '토스증권', 'owner': '아빠',
                                        'account_name': '과거 명칭'}, [account]))
        event = {**self.event, 'record_date': '2026-06-30',
                 'event_identity': build_dividend_event_identity(code='005930', record_date='2026-06-30')}
        self.assertTrue(qualifies(event, self.qualification, as_of=self.day, general=True))

    def test_refreshed_evidence_shared_with_existing_forecast(self):
        from app.services.high_dividend_application import share_qualifications
        summary = {'dividend_intelligence': {'instruments': [{'code': '005930'}], 'high_dividend': {}}}
        share_qualifications(summary, {'005930': {'high_dividend_qualification': self.qualification}})
        self.assertEqual(summary['dividend_intelligence']['high_dividend']['official_qualified_count'], 1)

    def setUp(self):
        self.day = date(2026, 6, 1)
        self.accounts = [
            {"id": "a", "broker": "Broker", "name": "General", "owner": "아빠", "account_type": "general"},
            {"id": "b", "broker": "Broker", "name": "ISA", "owner": "아빠", "account_type": "isa"},
        ]
        self.qualification = {
            "status": "official_qualified", "source": "official_valueup_disclosure",
            "correction_review": "no_correction_indicated", "receipt_no": "123",
            "source_url": "https://dart.fss.or.kr/dsaf001/main.do?rcpNo=123",
            "business_year": 2025, "decision_date": "2026-03-20", "receipt_date": "20260321",
        }
        self.event = {
            "code": "005930", "currency": "KRW", "account_id": "a",
            "record_date": "2025-12-31", "payment_date": "2026-09-15",
            "receipt_no": "456", "event_identity_confidence": "official",
            "event_identity": build_dividend_event_identity(code="005930", record_date="2025-12-31"),
            "payout_krw": 100000,
        }

    def test_requires_matching_official_event_and_general_account(self):
        self.assertTrue(qualifies(self.event, self.qualification, as_of=self.day, general=True))
        for change in ({"record_date": "2024-12-31"}, {"event_identity_confidence": "estimated"},
                       {"payment_date": "2027-09-15"}, {"receipt_no": None}):
            self.assertFalse(qualifies({**self.event, **change}, self.qualification, as_of=self.day, general=True))
        self.assertFalse(general_account({"account_id": "b"}, self.accounts))
        self.assertFalse(qualifies(self.event, self.qualification, as_of=self.day, general=False))
        self.assertFalse(qualifies(self.event, {**self.qualification, "correction_review": "not_resolved"},
                                   as_of=self.day, general=True))

    def test_actual_and_forecast_share_evidence_without_mutating_deposit(self):
        record = {"code": "005930", "currency": "KRW", "date": "2026-09-15",
                  "amount": 84600, "owner": "아빠", "broker": "Broker", "account_name": "General"}
        evidence = {"005930": {"high_dividend_qualification": self.qualification,
            "structured_decision_disclosure": {"structured_verification": True,
                "confirmed_amount": True, "confirmed_payment_date": True, "payment_date": "2026-09-15",
                "record_date": "2025-12-31", "receipt_no": "456"}}}
        actual = annotate_actual([record], evidence, self.accounts, as_of=self.day)[0]
        self.assertTrue(actual["_high_dividend_auto"])
        self.assertEqual(actual["amount"], 84600)
        self.assertNotIn("_high_dividend_auto", record)
        self.assertFalse(annotate_actual([{**record, "account_name": ""}], evidence,
                                         self.accounts, as_of=self.day)[0]["_high_dividend_auto"])
        summary = {"dividend_intelligence": {"instruments": [
            {"code": "005930", "high_dividend_qualification": self.qualification}]},
            "monthly_schedule": [{"month": 9, "total_krw": 100000, "items": [dict(self.event)]}]}
        annotate_forecast(summary, self.accounts, as_of=self.day)
        self.assertTrue(summary["monthly_schedule"][0]["items"][0]["high_dividend_auto"])

    def test_projection_excludes_verified_future_from_comprehensive_income(self):
        forecast = {"monthly_schedule": [{"month": 9, "total_krw": 100000,
            "items": [{**self.event, "high_dividend_auto": True}]}]}
        actual = {"year": 2026, "total_actual_dividend_krw": 0, "total_actual_interest_krw": 0,
                  "records": [], "interest_records": []}
        result = build_financial_income_projection(actual, forecast, as_of=self.day, owner="아빠",
            expected_remaining_interest_gross_krw=0, current_month_remaining_dividend_gross_krw=0,
            official_evidence={})
        self.assertEqual(result["projected_gross_screening_income_krw"], 0)
        self.assertEqual(result["projected_high_dividend"]["future_excluded_krw"], 100000)
        self.assertIsNotNone(result["projected_high_dividend"]["special_tax"])
