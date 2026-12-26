import asyncio
from datetime import date

import httpx

from app.services import additional_etf_issuers as providers
from app.services import issuer_distribution_history as issuer
from app.services import dividend_history_projection as projection

AS_OF = date(2026, 12, 26)
TABLE = """<table><tr><th>분배금 지급 기준일</th><th>분배금 지급일</th>
<th>주당분배금</th></tr><tr><td>2026.04.30</td><td>2026.05.06</td><td>75</td></tr>
<tr><td>2026.10.30</td><td>-</td><td>0</td></tr></table>"""


def test_payment_table_uses_payment_date_and_skips_missing():
    assert providers.parse_payment_table(TABLE, AS_OF, "official") == [
        {"date": "2026-05-06", "amount": 75, "date_kind": "payment_date", "source_url": "official"}]
    assert providers.parse_payment_table(TABLE, date(2026, 5, 1), "official") == []


def test_won_listing_maps_exact_code():
    html = '<a href="etf-view/abc123"><h2>WON 예시 (0088N0)</h2></a>'
    assert providers.won_products(html) == {"0088N0": "abc123"}


def test_provider_identity_and_fallback(monkeypatch):
    monkeypatch.setattr(issuer, "external_network_allowed", lambda: True)
    issuer._cache.clear()
    calls = []
    async def kind(client, code, as_of):
        calls.append(code)
        return [{"date": "2026-05-06", "amount": 75, "date_kind": "payment_date"}]
    monkeypatch.setattr(issuer, "kind_history", kind)

    def respond(request):
        if "kiwoometf" in request.url.host:
            return httpx.Response(200, text='<p class="fund-code">(종목코드 : 104530)</p>' + TABLE)
        if "plusetf" in request.url.host:
            return httpx.Response(302, headers={"Location": "/"})
        if request.url.path.endswith("etf-list"):
            return httpx.Response(200, text='<a href="etf-view/abc123"><h2>WON (0088N0)</h2></a>')
        return httpx.Response(200, text='<h1>WON (0088N0)</h1>' + TABLE)

    async def run():
        async with httpx.AsyncClient(transport=httpx.MockTransport(respond)) as client:
            k = await issuer.additional_histories(client, "kiwoom", {"104530"}, AS_OF)
            p = await issuer.additional_histories(client, "plus", {"449450"}, AS_OF)
            w = await issuer.additional_histories(client, "won", {"0088N0"}, AS_OF)
            assert k["104530"][0]["amount"] == p["449450"][0]["amount"] == w["0088N0"][0]["amount"] == 75
            assert calls == ["449450"]
    try:
        asyncio.run(run())
    finally:
        issuer._cache.clear()


def test_new_brands_project_per_account(monkeypatch):
    async def fetch(client, brand, codes, as_of):
        return {code: [{"date": "2026-05-06", "amount": 75, "date_kind": "payment_date"}]
                for code in codes}
    monkeypatch.setattr(projection, "additional_histories", fetch)
    async def run():
        summary = {"holding_dividends": [
            {"code": "0190M0", "name": "KIWOOM 예시", "quantity": 2, "currency": "KRW"},
            {"code": "449450", "name": "PLUS K방산", "quantity": 3, "currency": "KRW"},
            {"code": "0088N0", "name": "WON 예시", "quantity": 4, "currency": "KRW"},
        ], "monthly_schedule": [{"month": m, "total_krw": 0, "items": []} for m in range(1, 13)]}
        async with httpx.AsyncClient() as client:
            await projection.apply_history_projections(summary, as_of=AS_OF, fx_rate=1300, client=client)
        assert summary["total_annual_dividend_krw"] == 675
        assert {x["forecast_source"] for x in summary["monthly_schedule"][4]["items"]} == {
            "kiwoom_distribution_history", "plus_distribution_history", "won_distribution_history"}
    asyncio.run(run())
