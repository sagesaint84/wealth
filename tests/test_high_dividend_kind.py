from datetime import date
from app.services.high_dividend_kind import parse_kind_listing
from app.services.high_dividend_application import annotate_actual, annotate_forecast

HTML = """<table><tr><td>1</td><td>삼성전자</td><td><a onclick="openDisclsViewer('20260319001333','')">기업가치 제고 계획</a></td><td>2025</td><td>12</td><td>25.1</td><td>13.2</td></tr></table>"""


def test_kind_listing_and_application():
    assert parse_kind_listing(HTML) == ('20260319001333', 2025, 12)
    assert parse_kind_listing('<table><tr><td>없음</td></tr></table>') is None
    qualification = {'status':'official_qualified', 'source':'kind_high_dividend_list',
        'source_url':'https://kind.krx.co.kr/valueup/dividend.do?method=valueupHighDividendMain',
        'receipt_no':'20260319001333', 'receipt_date':'2026-03-19',
        'business_year':2025, 'fiscal_month':12, 'correction_review':'latest_kind_listing'}
    accounts = [{'id':'a','account_type':'general'}, {'id':'isa','account_type':'isa'}]
    records = [{'code':'005930','currency':'KRW','date':'2026-11-27','account_id':'a'},
               {'code':'005930','currency':'KRW','date':'2026-11-27','account_id':'isa'},
               {'code':'005930','currency':'KRW','date':'2025-11-27','account_id':'a'}]
    evidence = {'005930':{'high_dividend_qualification':qualification}}
    rows = annotate_actual(records, evidence, accounts, as_of=date(2026,12,27))
    assert [r['_high_dividend_auto'] for r in rows] == [True,False,False]
    summary = {'dividend_intelligence':{'instruments':[{'code':'005930','high_dividend_qualification':qualification}]},
        'monthly_schedule':[{'month':12,'items':[{'code':'005930','currency':'KRW','quantity':10}]}]}
    annotate_forecast(summary, accounts, as_of=date(2026,12,27),
        holdings=[{'code':'005930','currency':'KRW','quantity':10,'account_id':'a'}])
    assert summary['monthly_schedule'][0]['items'][0]['high_dividend_auto']

def test_kind_refresh_replaces_stale_qualification_without_waiting_for_dart(monkeypatch):
    import asyncio
    from app.services import high_dividend_kind, high_dividend_application as application
    from app.services import dividend_forecast_live_cache as cache
    saved = {'055550': {'high_dividend_qualification': {'source':'kind_high_dividend_list',
        'status':'official_qualified'}}}
    async def lookup(codes, *, as_of):
        return {'005930': {'source':'kind_high_dividend_list','status':'official_qualified'}}, {
            'checked':2, 'failed':1, 'qualified':1, 'checked_codes':['005930','105560']}
    monkeypatch.setattr(high_dividend_kind, 'fetch_kind_qualifications_with_status', lookup)
    monkeypatch.setattr(high_dividend_kind, 'recent_kind_snapshot', lambda codes, *, as_of: {})
    from app.services import network_policy
    monkeypatch.setattr(network_policy, 'external_network_allowed', lambda: True)
    monkeypatch.setattr(application, 'cached_evidence', lambda username: saved)
    monkeypatch.setattr(cache, 'save', lambda username, section, key, value: None)
    rows = [{'code':c,'currency':'KRW'} for c in ['005930','105560','055550']]
    result, snapshot = asyncio.run(application.refresh_kind_evidence(rows, 'test', as_of=date(2026,12,27)))
    assert result['qualified'] == 1 and result['failed'] == 1
    assert saved['005930']['high_dividend_qualification']['status'] == 'official_qualified'
    assert saved['055550']['high_dividend_qualification']['status'] == 'source_unavailable'


def test_kind_snapshot_used_only_for_recent_positive_official_records(monkeypatch):
    from app.services import high_dividend_kind as kind
    import asyncio
    import json
    from types import SimpleNamespace
    from pathlib import Path
    snapshot = {'checked_at':'2026-12-27', 'qualifications':{
        '005930': {'status':'official_qualified', 'receipt_date':'2026-03-19'}}}
    monkeypatch.setattr(kind, '_read_snapshot', lambda as_of: snapshot if as_of == date(2026,12,28) else None)
    found = kind.recent_kind_snapshot({'005930','999999'}, as_of=date(2026,12,28))
    assert set(found) == {'005930'} and found['005930']['live_lookup_failed']
    assert not kind.recent_kind_snapshot({'005930'}, as_of=date(2027,2,1))
    assert not kind.recent_kind_snapshot({'005930'}, as_of=date(2026,12,26))


def test_kind_get_failure_retries_post():
    import asyncio
    import httpx
    from app.services.high_dividend_kind import fetch_kind_qualifications_with_status
    class Client:
        async def get(self, *args, **kwargs):
            raise httpx.ConnectError('blocked')
        async def post(self, *args, **kwargs):
            return httpx.Response(200, text='<table class="list type-00">' + HTML + '</table>',
                                  request=httpx.Request('POST','https://kind.krx.co.kr'))
    found, stats = asyncio.run(fetch_kind_qualifications_with_status(
        {'005930'}, as_of=date(2026,12,27), client=Client()))
    assert '005930' in found and stats['checked'] == 1


def test_live_failure_uses_bundled_official_snapshot_for_actual_and_forecast(monkeypatch):
    import asyncio
    from app.services import high_dividend_kind as kind, high_dividend_application as application
    from app.services import network_policy, dividend_forecast_live_cache as cache
    saved = {}
    async def failed(codes, *, as_of):
        return {}, {'checked':0, 'failed':len(codes), 'qualified':0, 'checked_codes':[]}
    monkeypatch.setattr(kind, 'fetch_kind_qualifications_with_status', failed)
    monkeypatch.setattr(network_policy, 'external_network_allowed', lambda: True)
    monkeypatch.setattr(application, 'cached_evidence', lambda username: saved)
    monkeypatch.setattr(cache, 'save', lambda *args: None)
    day = date(2026,12,27)
    result, snapshot = asyncio.run(application.refresh_kind_evidence(
        [{'code':'005930','currency':'KRW'}], 'test', as_of=day))
    assert result['status'] == 'ok' and result['snapshot_count'] == 1 and result['failed'] == 1
    assert snapshot['005930']['live_lookup_failed']
    accounts = [{'id':'a','account_type':'general'}]
    actual = application.annotate_actual([{'code':'005930','currency':'KRW','date':'2026-11-27',
        'account_id':'a'}], saved, accounts, as_of=day)
    assert actual[0]['_high_dividend_auto']
    summary = {'dividend_intelligence':{'instruments':[{'code':'005930'}]},
               'monthly_schedule':[{'month':12,'items':[{'code':'005930','currency':'KRW','account_id':'a'}]}]}
    application.share_qualifications(summary, saved)
    application.annotate_forecast(summary, accounts, as_of=day)
    assert summary['monthly_schedule'][0]['items'][0]['high_dividend_auto']
