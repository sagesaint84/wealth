import asyncio
from datetime import date

import httpx
import pytest

from app.services import hana_distribution_history as hana
from app.services import issuer_distribution_history as issuer


def notice(schedule):
    return {"seq": 157, "title": "1Q ETF 분배금 지급안내", "registeredDate": "2026-12-26T00:00:00",
            "content": "<table><tr><td>종목코드</td><td>분배금(좌당, 원)</td></tr>"
                       "<tr><td>0069M0</td><td>1,200</td></tr></table>" + schedule}


def test_hana_parses_labeled_payment_across_year_boundary():
    data = notice("<table><tr><td>12/30</td><td>1/4</td></tr>"
                  "<tr><td>분배금 지급기준일</td><td>분배금 지급일</td></tr></table>")
    assert hana.parse_notice(data, date(2027, 1, 5))["0069M0"] == {
        "date": "2027-01-04", "amount": 1200, "date_kind": "payment_date",
        "source_url": "https://www.hanaam.com/1qetf/cs/notice/detail?seq=157"}
    assert hana.parse_notice(data, date(2026, 12, 30)) == {}


def test_hana_requires_explicit_payment_date_and_code():
    data = notice("<table><tr><td>12/30</td><td>분배금 지급기준일</td></tr></table>")
    assert hana.parse_notice(data, date(2027, 1, 5)) == {}
    data = notice("<table><tr><td>1/4</td><td>분배금 지급일</td></tr></table>")
    data["content"] = data["content"].replace("0069M0", "invalid")
    assert hana.parse_notice(data, date(2027, 1, 5)) == {}


def test_hana_pagination_and_failure():
    def respond(request):
        if request.url.path.endswith("/Notice"):
            page = int(request.url.params["Page"])
            return httpx.Response(200, json={"success": True, "totalCount": 2,
                "items": [{"seq": page, "title": "ETF 분배금 지급안내", "registeredDate": "2026-12-26"}]})
        seq = int(request.url.path.rsplit("/", 1)[1])
        data = notice("<table><tr><td>12/28</td><td>분배금 지급일</td></tr></table>")
        data["seq"] = seq
        return httpx.Response(200, json={"success": True, "data": data})

    async def run():
        async with httpx.AsyncClient(transport=httpx.MockTransport(respond)) as client:
            result = await hana.fetch_hana_histories(client, date(2026, 12, 29))
            assert result["0069M0"][0]["amount"] == 1200
        async with httpx.AsyncClient(transport=httpx.MockTransport(
                lambda request: httpx.Response(200, json={"success": True, "totalCount": 2, "items": []}))) as client:
            with pytest.raises(ValueError):
                await hana.fetch_hana_histories(client, date(2026, 12, 29))
    asyncio.run(run())


def test_oneq_prefers_hana_and_coalesces_requests(monkeypatch):
    calls = []
    async def fetch(client, as_of):
        calls.append(1)
        await asyncio.sleep(0)
        return {"0069M0": [{"date": "2026-12-16", "amount": 19, "date_kind": "payment_date"}],
                "451060": [{"date": "2026-11-03", "amount": 31, "date_kind": "payment_date"}]}
    monkeypatch.setattr(issuer, "external_network_allowed", lambda: True)
    monkeypatch.setattr(issuer, "fetch_hana_histories", fetch)
    issuer._cache.clear()
    async def run():
        async with httpx.AsyncClient() as client:
            results = await asyncio.gather(*(issuer.oneq_history(client, code, date(2026, 12, 26))
                                             for code in ("0069M0", "451060")))
            assert [rows[0]["amount"] for rows in results] == [19, 31]
            assert len(calls) == 1
    try:
        asyncio.run(run())
    finally:
        issuer._cache.clear()
