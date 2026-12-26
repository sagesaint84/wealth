"""Public issuer distribution histories, keyed by exact KRX ticker."""
import asyncio
from datetime import date
import math
import re
import time

import httpx

from app.services.network_policy import external_network_allowed
from app.services.hana_distribution_history import fetch_hana_histories
from app.services.additional_etf_issuers import (
    WON_LIST, fetch_kiwoom, fetch_plus, fetch_won, won_products,
)

ACE_API = "https://papi.aceetf.co.kr/api/funds"
KOACT_API = "https://www.samsungactive.co.kr/api/v1/koact/distribution.do"
SOL_API = "https://www.soletf.com/api/etf/pds"
ISSUER_URLS = {
    "ace": "https://www.aceetf.co.kr/fund/",
    "koact": "https://www.samsungactive.co.kr/etf/distribution.do",
    "sol": "https://www.soletf.com/ko/fund/etf/",
    "1q": "https://www.hanaam.com/1qetf/cs/notice",
    "kiwoom": "https://www.kiwoometf.com/service/report/KO03020000M",
    "plus": "https://www.plusetf.co.kr/",
    "won": "https://www.wooriam.kr/investment/etf-list",
}
_cache: dict[tuple[str, str], tuple[float, object]] = {}
_hana_tasks = {}
TTL = 6 * 3600


def _paid_event(day, value):
    try:
        raw = str(day)
        if not re.fullmatch(r"\d{8}", raw):
            return None
        paid = date(int(raw[:4]), int(raw[4:6]), int(raw[6:]))
        amount = float(str(value).replace(",", ""))
        if not math.isfinite(amount) or amount <= 0:
            return None
        return {"date": paid.isoformat(), "amount": amount, "date_kind": "payment_date"}
    except (ValueError, TypeError):
        return None


def parse_ace_history(payload, fund_code):
    return [event for row in payload.get("dividendList", [])
            if isinstance(row, dict) and row.get("fund_CD") == fund_code
            and (event := _paid_event(row.get("dividend_DT"), row.get("dividend_PRI")))]


def parse_koact_history(payload, code):
    return [event for row in payload.get("dividList", [])
            if isinstance(row, dict) and str(row.get("stkTicker") or "").upper() == code
            and (event := _paid_event(row.get("payD"), row.get("dividA")))]


def parse_sol_history(payload, fund_code):
    return [event for row in payload.get("items", [])
            if isinstance(row, dict) and row.get("FUND_CD") == fund_code
            and (event := _paid_event(row.get("DIVIDEND_DT"), row.get("DIVIDEND_PRI")))]


async def sol_history(client: httpx.AsyncClient, code: str, name: str) -> list[dict]:
    if not external_network_allowed() or not re.fullmatch(r"[0-9A-Z]{6}", code):
        return []
    key = ("sol", code)
    cached = _cached(key)
    if cached is not None:
        return cached
    try:
        # SOL's search accepts the product name. Validate the returned KRX code
        # before using the internal fund code.
        response = await client.get(f"{SOL_API}/search", params={"keyword": name}, timeout=12)
        response.raise_for_status()
        matches = {str(row.get("FUND_CD") or "") for row in response.json().get("items", [])
                   if isinstance(row, dict) and str(row.get("ETF_CD6") or "").upper() == code}
        matches.discard("")
        if len(matches) != 1:
            return []
        fund_code = matches.pop()
        if not re.fullmatch(r"[0-9A-Z]+", fund_code):
            return []
        response = await client.get(f"{SOL_API}/dividend/{fund_code}", timeout=12)
        response.raise_for_status()
        events = parse_sol_history(response.json(), fund_code)
        if events:
            _store(key, events)
        return events
    except (httpx.HTTPError, ValueError, TypeError, AttributeError):
        return []


async def oneq_history(client: httpx.AsyncClient, code: str, as_of: date) -> list[dict]:
    """Prefer Hana notices; use verified KRX filings when unavailable."""
    if not external_network_allowed() or not re.fullmatch(r"[0-9A-Z]{6}", code):
        return []
    key = ("1q", f"{code}:{as_of.isoformat()}")
    cached = _cached(key)
    if cached is not None:
        return cached
    hana_key = ("hana", as_of.isoformat())
    histories = _cached(hana_key)
    if histories is None:
        task_key = (asyncio.get_running_loop(), as_of)
        task = _hana_tasks.get(task_key)
        if task is None:
            task = asyncio.create_task(fetch_hana_histories(client, as_of))
            _hana_tasks[task_key] = task
            task.add_done_callback(lambda done: _hana_tasks.pop(task_key, None))
        try:
            histories = await asyncio.shield(task)
            _store(hana_key, histories)
        except (httpx.HTTPError, ValueError, TypeError, AttributeError, KeyError):
            histories = {}
    if histories.get(code):
        return histories[code]
    events = await kind_history(client, code, as_of)
    if events:
        _store(key, events)
    return events


async def kind_history(client: httpx.AsyncClient, code: str, as_of: date) -> list[dict]:
    from app.services.etf_kind_distributions import fetch_kind_etf_distribution_events
    result = await fetch_kind_etf_distribution_events(code, as_of=as_of, client=client, full_scan=True)
    if result.get("status") != "ok":
        return []
    events = []
    for row in result.get("events") or []:
        if (row.get("short_code") != code or row.get("confirmed_amount") is not True
                or row.get("confirmed_payment_date") is not True):
            continue
        try:
            paid = date.fromisoformat(row["payment_date"])
            event = _paid_event(paid.strftime("%Y%m%d"), row["amount_per_unit_krw"])
            if event:
                event["source_url"] = "https://kind.krx.co.kr/disclosure/disclosurebystocktype.do?method=searchDisclosureByStockTypeEtf"
                events.append(event)
        except (KeyError, ValueError, TypeError):
            continue
    return events


async def additional_histories(client: httpx.AsyncClient, brand: str, codes: set[str], as_of: date):
    codes = {code for code in codes if re.fullmatch(r"[0-9A-Z]{6}", code)}
    if not external_network_allowed() or brand not in ("kiwoom", "plus", "won") or not codes:
        return {}
    result = {}
    pending = set()
    for code in codes:
        cached = _cached((brand, f"{code}:{as_of.isoformat()}"))
        if cached is None:
            pending.add(code)
        else:
            result[code] = cached
    if not pending:
        return result
    products = {}
    if brand == "won":
        try:
            response = await client.get(WON_LIST, timeout=12)
            response.raise_for_status()
            products = won_products(response.text)
        except (httpx.HTTPError, ValueError, TypeError):
            pass
    semaphore = asyncio.Semaphore(4)

    async def fetch(code):
        async with semaphore:
            try:
                if brand == "kiwoom":
                    events = await fetch_kiwoom(client, code, as_of)
                elif brand == "plus":
                    events = await fetch_plus(client, code, as_of)
                else:
                    events = await fetch_won(client, code, as_of, products)
            except (httpx.HTTPError, ValueError, TypeError, AttributeError):
                events = []
            if not events:
                events = await kind_history(client, code, as_of)
            if events:
                _store((brand, f"{code}:{as_of.isoformat()}"), events)
            return code, events

    result.update(await asyncio.gather(*(fetch(code) for code in pending)))
    return result


def _cached(key):
    entry = _cache.get(key)
    return entry[1] if entry and time.monotonic() - entry[0] < TTL else None


def _store(key, value):
    if len(_cache) >= 512:
        _cache.clear()
    _cache[key] = (time.monotonic(), value)


async def ace_history(client: httpx.AsyncClient, code: str) -> list[dict]:
    if not external_network_allowed() or not re.fullmatch(r"[0-9A-Z]{6}", code):
        return []
    key = ("ace", code)
    cached = _cached(key)
    if cached is not None:
        return cached
    try:
        response = await client.get(ACE_API, params={"searchValue": code, "size": 100}, timeout=12)
        response.raise_for_status()
        matches = {str(row.get("fundCd") or "") for row in response.json().get("data", [])
                   if isinstance(row, dict) and str(row.get("stockCd") or "")[3:9] == code}
        matches.discard("")
        if len(matches) != 1:
            return []
        fund_code = matches.pop()
        if not re.fullmatch(r"[A-Z0-9]+", fund_code):
            return []
        events = []
        received = 0
        for page in range(1, 101):
            response = await client.get(f"{ACE_API}/{fund_code}/dividend",
                                        params={"page": page, "size": 100}, timeout=12)
            response.raise_for_status()
            payload = response.json()
            events.extend(parse_ace_history(payload, fund_code))
            received += len(payload.get("dividendList") or [])
            page_info = payload.get("page") or {}
            total = page_info.get("totalElements")
            if (page >= int(page_info.get("totalPages") or 1)
                    or (total is not None and received >= int(total))):
                break
        else:
            return []
        if events:
            _store(key, events)
        return events
    except (httpx.HTTPError, ValueError, TypeError, AttributeError):
        return []


async def koact_histories(client: httpx.AsyncClient, codes: set[str]) -> dict[str, list[dict]]:
    codes = {code for code in codes if re.fullmatch(r"[0-9A-Z]{6}", code)}
    if not codes or not external_network_allowed():
        return {}
    key = ("koact", "all")
    cached = _cached(key)
    if isinstance(cached, list):
        return {code: parse_koact_history({"dividList": cached}, code) for code in codes}
    try:
        # Search by ticker is not supported by the public page. Fetch its
        # distribution pages and match the returned ticker exactly.
        all_rows = []
        received = 0
        for page in range(1, 101):
            response = await client.get(KOACT_API, params={
                "pageNo": page, "ordrColm": "DIVID_1", "period": "18",
                "ordrSort": "DESC", "srchVal": "",
            }, timeout=12)
            response.raise_for_status()
            payload = response.json()
            rows = payload.get("dividList") or []
            if not isinstance(rows, list):
                return []
            received += len(rows)
            all_rows.extend(rows)
            if received >= int(payload["totalCnt"]):
                break
            if not rows:
                return {}
        else:
            return {}
        if all_rows:
            _store(key, all_rows)
        return {code: parse_koact_history({"dividList": all_rows}, code) for code in codes}
    except (httpx.HTTPError, ValueError, TypeError, AttributeError, KeyError):
        return {}
