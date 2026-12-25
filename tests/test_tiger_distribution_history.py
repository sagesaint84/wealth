import asyncio
from datetime import date

import httpx

from app.services import dividend_history_projection as projection
from app.services import tiger_distribution_history as tiger


def table_row(code="133690", paid="2026-05-06", amount="235"):
    return (f'<tr data-tot-cnt="1"><td><p>TIGER 미국나스닥100</p><p>({code})</p></td>'
            f'<td>해외지수</td><td>2026-04-30</td><td>{paid}</td>'
            f'<td>{amount}</td><td>235</td><td>0.13%</td></tr>')


def test_parse_uses_exact_ticker_and_payment_date():
    html = table_row() + table_row("123456") + table_row(paid="") + table_row(amount="-")
    assert tiger.parse_tiger_history(html, "133690") == [
        {"date": "2026-05-06", "amount": 235, "date_kind": "payment_date"}]


def test_tiger_history_integrates_into_account_forecast(monkeypatch):
    monkeypatch.setattr(tiger, "external_network_allowed", lambda: True)
    tiger._cache.clear()
    requests = []

    def respond(request):
        requests.append(request)
        params = request.url.params
        if params["selectYear"] == "2026" and params["selectMonth"] == "4":
            return httpx.Response(200, text=table_row())
        return httpx.Response(200, text="")

    async def run():
        summary = {"holding_dividends": [
            {"code": "133690", "name": "TIGER 미국나스닥100", "account_id": "a",
             "currency": "KRW", "quantity": 10}],
            "monthly_schedule": [{"month": m, "total_krw": 0, "items": []} for m in range(1, 13)]}
        async with httpx.AsyncClient(transport=httpx.MockTransport(respond)) as client:
            await projection.apply_history_projections(summary, as_of=date(2026, 12, 25),
                                                       fx_rate=1300, client=client)
        item = summary["monthly_schedule"][4]["items"][0]
        assert item["payout_krw"] == 2350
        assert item["estimated_payment_date"] == "2027-05-06"
        assert item["forecast_source"] == "tiger_distribution_history"
        assert summary["total_annual_dividend_krw"] == 2350

    try:
        asyncio.run(run())
        assert requests
    finally:
        tiger._cache.clear()


def test_failed_request_does_not_cache_partial_history(monkeypatch):
    monkeypatch.setattr(tiger, "external_network_allowed", lambda: True)
    tiger._cache.clear()
    async def run():
        async with httpx.AsyncClient(transport=httpx.MockTransport(
                lambda request: httpx.Response(503))) as client:
            assert await tiger.tiger_history(client, "133690", date(2026, 12, 25)) == []
    asyncio.run(run())
    assert not tiger._cache
