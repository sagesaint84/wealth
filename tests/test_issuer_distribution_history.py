import asyncio
from datetime import date

import httpx

from app.services import dividend_history_projection as projection
from app.services import issuer_distribution_history as issuer


def test_exact_identity_and_valid_payment_only():
    assert issuer.parse_ace_history({"dividendList": [
        {"fund_CD": "A", "dividend_DT": "20260506", "dividend_PRI": 62},
        {"fund_CD": "B", "dividend_DT": "20260506", "dividend_PRI": 99},
        {"fund_CD": "A", "dividend_DT": "20260230", "dividend_PRI": 10},
        {"fund_CD": "A", "dividend_DT": "20260601", "dividend_PRI": "NaN"},
    ]}, "A") == [{"date": "2026-05-06", "amount": 62, "date_kind": "payment_date"}]
    assert issuer.parse_koact_history({"dividList": [
        {"stkTicker": "0015B0", "payD": "20260804", "dividA": "1,200"},
        {"stkTicker": "123456", "payD": "20260804", "dividA": "1"},
    ]}, "0015B0") == [{"date": "2026-08-04", "amount": 1200, "date_kind": "payment_date"}]


def test_issuer_histories_feed_forecast_and_paginate(monkeypatch):
    monkeypatch.setattr(issuer, "external_network_allowed", lambda: True)
    issuer._cache.clear()
    def respond(request):
        path = request.url.path
        if path == "/api/funds":
            return httpx.Response(200, json={"data": [
                {"stockCd": "KR7360200000", "fundCd": "K55101D78195"}]})
        if path.endswith("/dividend"):
            page = int(request.url.params["page"])
            return httpx.Response(200, json={"dividendList": [
                {"fund_CD": "K55101D78195", "dividend_DT": f"20260{page}04", "dividend_PRI": 60}
            ], "page": {"totalPages": 2, "totalElements": 2}})
        page = int(request.url.params["pageNo"])
        return httpx.Response(200, json={"dividList": [
            {"stkTicker": "0015B0", "payD": f"20260{page}04", "dividA": "100"}
        ], "totalCnt": 2})

    async def run():
        summary = {"holding_dividends": [
            {"code": "360200", "name": "ACE 미국S&P500", "currency": "KRW", "quantity": 10},
            {"code": "0015B0", "name": "KoAct 미국나스닥성장기업액티브", "currency": "KRW", "quantity": 2},
        ], "monthly_schedule": [{"month": m, "total_krw": 0, "items": []} for m in range(1, 13)]}
        async with httpx.AsyncClient(transport=httpx.MockTransport(respond)) as client:
            await projection.apply_history_projections(summary, as_of=date(2026, 12, 25),
                                                       fx_rate=1300, client=client)
        assert summary["total_annual_dividend_krw"] == 1600
        sources = {item["forecast_source"] for bucket in summary["monthly_schedule"] for item in bucket["items"]}
        assert sources == {"ace_distribution_history", "koact_distribution_history"}
    try:
        asyncio.run(run())
    finally:
        issuer._cache.clear()


def test_failed_or_disabled_source_preserves_fallback(monkeypatch):
    monkeypatch.setattr(issuer, "external_network_allowed", lambda: True)
    issuer._cache.clear()
    async def run():
        async with httpx.AsyncClient(transport=httpx.MockTransport(
                lambda request: httpx.Response(503))) as client:
            assert await issuer.ace_history(client, "360200") == []
            assert await issuer.koact_histories(client, {"0015B0"}) == {}
        monkeypatch.setattr(issuer, "external_network_allowed", lambda: False)
        async with httpx.AsyncClient(transport=httpx.MockTransport(
                lambda request: (_ for _ in ()).throw(AssertionError("network")))) as client:
            assert await issuer.ace_history(client, "360200") == []
            assert await issuer.koact_histories(client, {"0015B0"}) == {}
    asyncio.run(run())
    assert not issuer._cache


def test_sol_search_verifies_ticker_and_reads_payment_date(monkeypatch):
    monkeypatch.setattr(issuer, "external_network_allowed", lambda: True)
    issuer._cache.clear()
    def respond(request):
        if request.url.path.endswith("/search"):
            return httpx.Response(200, json={"items": [
                {"ETF_CD6": "446720", "FUND_CD": "210942"},
                {"ETF_CD6": "446721", "FUND_CD": "other"},
            ]})
        assert request.url.path.endswith("/dividend/210942")
        return httpx.Response(200, json={"items": [
            {"FUND_CD": "210942", "DIVIDEND_DT": "20261102", "DIVIDEND_PRI": 32},
            {"FUND_CD": "other", "DIVIDEND_DT": "20261102", "DIVIDEND_PRI": 999},
        ]})
    async def run():
        async with httpx.AsyncClient(transport=httpx.MockTransport(respond)) as client:
            assert await issuer.sol_history(client, "446720", "SOL 미국배당다우존스") == [
                {"date": "2026-11-02", "amount": 32, "date_kind": "payment_date"}]
    try:
        asyncio.run(run())
    finally:
        issuer._cache.clear()


def test_oneq_only_uses_complete_verified_krx_events(monkeypatch):
    from app.services import etf_kind_distributions as kind
    monkeypatch.setattr(issuer, "external_network_allowed", lambda: True)
    issuer._cache.clear()
    async def unavailable_hana(client, as_of):
        return {}
    monkeypatch.setattr(issuer, "fetch_hana_histories", unavailable_hana)
    async def fetch(code, **kwargs):
        assert code == "451060" and kwargs["full_scan"]
        return {"status": "ok", "events": [
            {"short_code": code, "payment_date": "2026-05-04", "amount_per_unit_krw": 143,
             "confirmed_amount": True, "confirmed_payment_date": True},
            {"short_code": "123456", "payment_date": "2026-05-04", "amount_per_unit_krw": 999,
             "confirmed_amount": True, "confirmed_payment_date": True},
        ]}
    monkeypatch.setattr(kind, "fetch_kind_etf_distribution_events", fetch)
    async def run():
        async with httpx.AsyncClient() as client:
            assert await issuer.oneq_history(client, "451060", date(2026, 12, 26)) == [
                {"date": "2026-05-04", "amount": 143, "date_kind": "payment_date",
                 "source_url": "https://kind.krx.co.kr/disclosure/disclosurebystocktype.do?method=searchDisclosureByStockTypeEtf"}]
    try:
        asyncio.run(run())
    finally:
        issuer._cache.clear()


def test_sol_and_oneq_project_per_account(monkeypatch):
    async def sol(client, code, name):
        return [{"date": "2026-11-02", "amount": 32, "date_kind": "payment_date"}]
    async def oneq(client, code, as_of):
        return [{"date": "2026-05-04", "amount": 143, "date_kind": "payment_date"}]
    monkeypatch.setattr(projection, "sol_history", sol)
    monkeypatch.setattr(projection, "oneq_history", oneq)
    async def run():
        summary = {"holding_dividends": [
            {"code": "446720", "name": "SOL 미국배당다우존스", "currency": "KRW", "quantity": 10, "account_id": "a"},
            {"code": "451060", "name": "1Q 200액티브", "currency": "KRW", "quantity": 2, "account_id": "b"},
        ], "monthly_schedule": [{"month": m, "total_krw": 0, "items": []} for m in range(1, 13)]}
        async with httpx.AsyncClient() as client:
            await projection.apply_history_projections(summary, as_of=date(2026, 12, 26), fx_rate=1300, client=client)
        assert summary["total_annual_dividend_krw"] == 606
        assert summary["monthly_schedule"][10]["items"][0]["forecast_source"] == "sol_distribution_history"
        assert summary["monthly_schedule"][4]["items"][0]["forecast_source"] == "1q_distribution_history"
    asyncio.run(run())


def test_koact_malformed_distribution_list_returns_mapping(monkeypatch):
    monkeypatch.setattr(issuer, "external_network_allowed", lambda: True)
    issuer._cache.clear()

    async def run():
        async with httpx.AsyncClient(transport=httpx.MockTransport(
                lambda request: httpx.Response(200, json={"dividList": {"invalid": True}}))) as client:
            assert await issuer.koact_histories(client, {"0015B0"}) == {}

    try:
        asyncio.run(run())
    finally:
        issuer._cache.clear()
