from datetime import date
import asyncio
from unittest.mock import AsyncMock, patch

import pytest

from app.services.toss_income_forecast import fetch_income_forecast, project_income, compare_wts, compare_live_wts
from app.services.toss_openapi import TossOpenAPIError


def payment(**overrides):
    return {'transactionType': 'DIVIDEND', 'settled': True, 'isCancellation': False,
            'currency': 'KRW', 'symbol': '005930', 'netAmount': '3054',
            'settlementDate': '2026-04-20', **overrides}


def test_wts_comparison_is_candidate_only():
    items = [{'historical_date':'2026-04-20', 'symbol':'005930', 'currency':'KRW',
              'account_name':'계좌', 'owner':'아빠', 'type':'DIVIDEND', 'amount':'3054'}]
    records = [{'date':'2026-04-20', 'code':'005930', 'currency':'KRW', 'account_name':'계좌',
                'owner':'아빠', 'source':'toss_wts', 'income_type':'dividend', 'amount':3054}]
    assert compare_wts(items, records) == {'candidate_matches':1, 'api_only':0, 'wts_only':0, 'scope_verified':False}


def test_live_comparison_matches_net_amount_and_reports_differences():
    from tests.test_toss_wts_income import ledger_row
    api = [{'historical_date':'2026-09-01', 'symbol':'005930', 'currency':'KRW',
            'type':'DIVIDEND', 'amount':'8460'},
           {'historical_date':'2026-09-02', 'symbol':'005930', 'currency':'KRW',
            'type':'DIVIDEND', 'amount':'100'}]
    result = compare_live_wts(api, [ledger_row()], date(2026, 9, 1), date(2026, 9, 30))
    assert result['candidate_matches'] == 1
    assert result['api_only'] == 1 and result['wts_only'] == 0
    assert result['differences'][0]['date'] == '2026-09-02'
    assert {r['status'] for r in result['rows']} == {'일치 후보', 'API만'}
    assert result['scope_verified'] is False


def test_projects_only_settled_non_cancelled_income():
    rows = [payment(), payment(transactionType='INTEREST', symbol=None, netAmount='12.5', currency='USD'),
            payment(isCancellation=True), payment(settled=False), payment(netAmount='NaN'),
            payment(transactionType='BUY'), payment(settlementDate='2024-01-01')]
    result = project_income(rows, date(2026, 12, 24))
    assert len(result) == 2
    assert result[0]['estimated_date'] == '2027-04-20'
    assert result[0]['amount'] == '3054'
    assert result[1]['type'] == 'INTEREST'


def test_scoped_pagination_and_mapping():
    client = type('Client', (), {})()
    client.configured = True
    client._get = AsyncMock(side_effect=[
        [{'accountSeq': 42}],
        {'transactions': [payment()], 'hasNext': True, 'nextCursor': 'next'},
        {'transactions': [payment(transactionType='INTEREST', symbol=None)], 'hasNext': False},
    ])
    accounts = [{'broker': '토스증권', 'source': 'toss_api', 'account_key': '42', 'owner': '아빠', 'name': '계좌'},
                {'broker': '토스증권', 'source': 'toss_api', 'account_key': '99', 'owner': '엄마'}]
    with patch('app.services.toss_income_forecast.TossOpenAPI', return_value=client):
        result = asyncio.run(fetch_income_forecast('user', accounts, '아빠', date(2026, 12, 24)))
    assert result['status'] == 'ok' and len(result['items']) == 2
    assert client._get.await_args_list[1].kwargs['account_seq'] == 42
    assert client._get.await_args_list[2].kwargs['params']['cursor'] == 'next'


def test_incomplete_page_is_not_presented_as_complete():
    client = type('Client', (), {})()
    client.configured = True
    client._get = AsyncMock(side_effect=[[{'accountSeq': 42}],
        {'transactions': [payment()], 'hasNext': True, 'nextCursor': None}])
    accounts = [{'broker': '토스증권', 'source': 'toss_api', 'account_key': '42'}]
    with patch('app.services.toss_income_forecast.TossOpenAPI', return_value=client):
        with pytest.raises(TossOpenAPIError):
            asyncio.run(fetch_income_forecast('user', accounts, '모두', date(2026, 12, 24)))


def test_unverified_account_is_not_queried():
    client = type('Client', (), {})()
    client.configured = True
    client._get = AsyncMock(return_value=[{'accountSeq': 77}])
    accounts = [{'broker': '토스증권', 'source': 'toss_api', 'account_key': '42'}]
    with patch('app.services.toss_income_forecast.TossOpenAPI', return_value=client):
        with pytest.raises(TossOpenAPIError):
            asyncio.run(fetch_income_forecast('user', accounts, '모두', date(2026, 12, 24)))
    assert client._get.await_count == 1
