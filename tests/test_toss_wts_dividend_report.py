import pytest

from app.services.toss_wts_adapter import TossWtsAdapterError
from app.services.toss_wts_dividend_report import project_annual_report


def test_annual_report_preserves_estimates_and_paid_separately():
    report = project_annual_report({'year': 2027, 'by_payment_date': True, 'monthly': [
        {'month': 4, 'summary': {'estimated': {'krw': 100, 'usd': 0}, 'paid': {'krw': 20}},
         'stocks': [{'product_code': '449450', 'name': 'PLUS K방산', 'amount': {'krw': 120}}]}
    ]}, 2027)
    assert report['monthly'][0]['estimated']['krw'] == 100
    assert report['monthly'][0]['paid']['krw'] == 20
    assert report['monthly'][0]['stocks'][0]['name'] == 'PLUS K방산'


def test_rejects_wrong_year_or_date_basis():
    with pytest.raises(TossWtsAdapterError):
        project_annual_report({'year': 2027, 'by_payment_date': False, 'monthly': []}, 2027)


def test_resolves_names_by_verified_code_and_marks_missing_identity():
    report = project_annual_report({'year': 2027, 'by_payment_date': True, 'monthly': [
        {'month': 4, 'summary': {'estimated': {'krw': 100}, 'paid': {}},
         'stocks': [{'productCode': '449450', 'amount': {'krw': 50}},
                    {'amount': {'krw': 50}}]}]}, 2027,
        [{'code': '449450', 'name': 'PLUS K방산'}])
    assert report['monthly'][0]['stocks'][0]['name'] == 'PLUS K방산'
    assert report['missing_identity_count'] == 1

def test_projects_wts_stock_fields_from_original_response():
    from app.services.toss_wts_annual_report_source import project_wts_annual_payload

    raw = {'result': {'calendar': {'year': 2027, 'monthlySchedule': [
        {'month': 1, 'summary': {'estimatedAmount': {'krw': 75150, 'usd': None},
                                 'paidAmount': {'krw': 0, 'usd': None}},
         'details': [{'stockCode': 'A091170', 'stockName': 'KODEX 은행',
                      'isin': 'KR7091170001', 'stockQuantity': 1670,
                      'amount': {'krw': 45, 'usd': None},
                      'totalAmount': {'krw': 75150, 'usd': None}, 'paid': False}]}
    ]}}}
    projected = project_wts_annual_payload(raw, 2027)
    report = project_annual_report(projected, 2027)
    stock = report['monthly'][0]['stocks'][0]
    assert stock['code'] == '091170'
    assert stock['name'] == 'KODEX 은행'
    assert stock['quantity'] == 1670
    assert stock['amount'] == {'krw': 45, 'usd': 0}
    assert stock['total_amount'] == {'krw': 75150, 'usd': 0}
    assert stock['paid'] is False
    assert report['missing_identity_count'] == 0
    assert report['monthly'][0]['estimated']['krw'] == 75150
