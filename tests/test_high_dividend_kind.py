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
    from app.services import network_policy
    monkeypatch.setattr(network_policy, 'external_network_allowed', lambda: True)
    monkeypatch.setattr(application, 'cached_evidence', lambda username: saved)
    monkeypatch.setattr(cache, 'save', lambda username, section, key, value: None)
    rows = [{'code':c,'currency':'KRW'} for c in ['005930','105560','055550']]
    result, snapshot = asyncio.run(application.refresh_kind_evidence(rows, 'test', as_of=date(2026,12,27)))
    assert result['qualified'] == 1 and result['failed'] == 1
    assert saved['005930']['high_dividend_qualification']['status'] == 'official_qualified'
    assert saved['055550']['high_dividend_qualification']['status'] == 'source_unavailable'
