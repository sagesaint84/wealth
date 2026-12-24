"""Read delayed KSD rights schedules as context for dividend forecasts.

This API supplies rights dates, not verified cash amounts or payment dates.
It must never create a confirmed cash-flow forecast.
"""
import asyncio
import json
import time
from datetime import date, datetime, timedelta
from urllib.error import HTTPError, URLError
from urllib.parse import unquote, urlencode
from urllib.request import Request, urlopen

from app.services import dividend_disclosure_cache as cache
from app.services.network_policy import external_network_allowed
from app.services.user_stock_rights_credentials import ENDPOINT, load_credentials

SOURCE_URL = "https://www.data.go.kr/data/15059609/openapi.do"


def _date(value):
    text = str(value or "").strip()
    try:
        return datetime.strptime(text, "%Y%m%d").date().isoformat()
    except ValueError:
        return None


def parse_rights(payload, code, as_of):
    """Match the instrument code and retain only explicitly named dividends."""
    response = payload.get("response") if isinstance(payload, dict) else None
    if not isinstance(response, dict):
        raise ValueError("invalid_response")
    header = response.get("header") or {}
    result_code = str(header.get("resultCode", ""))
    if result_code == "03":
        return []
    if result_code not in ("00", "000"):
        raise ValueError("api_" + result_code if result_code.isdigit() else "invalid_response")
    body = response.get("body") or {}
    items = body.get("items") or {}
    rows = items.get("item", []) if isinstance(items, dict) else []
    if isinstance(rows, dict):
        rows = [rows]
    if not isinstance(rows, list):
        raise ValueError("invalid_response")
    events = []
    seen = set()
    for row in rows:
        if not isinstance(row, dict):
            continue
        row_code = str(row.get("scrsIssuMnbdCd") or "").strip().upper().zfill(6)
        if row_code != code:
            continue
        label = str(row.get("stckIssuRcdNm") or "").strip()
        if not any(word in label for word in ("배당", "분배")):
            continue
        start = _date(row.get("rgtExertSttgDt"))
        end = _date(row.get("rgtExertEdDt"))
        if not start or (end or start) < as_of.isoformat():
            continue
        reason = str(row.get("rgtExertRcdNm") or "").strip()
        identity = (label, reason, start, end)
        if identity in seen:
            continue
        seen.add(identity)
        events.append({"label": label, "rights_reason": reason, "start_date": start,
                       "end_date": end, "source_url": SOURCE_URL})
    return sorted(events, key=lambda event: event["start_date"])


def _request_page(key, day, page, timeout):
    params = urlencode({"serviceKey": unquote(key), "resultType": "json",
                        "basDt": day.strftime("%Y%m%d"), "numOfRows": "1000", "pageNo": str(page)})
    with urlopen(Request(ENDPOINT + "?" + params, headers={"Accept": "application/json"}), timeout=timeout) as response:
        return json.loads(response.read(8 * 1024 * 1024))


def _lookup_market(key, codes, day):
    # Fetch each recent source snapshot once for all holdings. basDt is a
    # source date, not a payment date. The source has a publication delay.
    deadline = time.monotonic() + 18
    result = {code: [] for code in codes}
    for offset in range(7):
        snapshot = day - timedelta(days=offset)
        if snapshot.weekday() >= 5:
            continue
        page = 1
        while True:
            remaining = deadline - time.monotonic()
            if remaining <= 0:
                raise TimeoutError("source_timeout")
            payload = _request_page(key, snapshot, page, min(6, remaining))
            response = payload.get("response") if isinstance(payload, dict) else None
            if not isinstance(response, dict):
                raise ValueError("invalid_response")
            header = response.get("header") or {}
            status = str(header.get("resultCode", ""))
            if status == "03":
                break
            if status not in ("00", "000"):
                raise ValueError("api_error")
            body = response.get("body") or {}
            items = body.get("items") or {}
            rows = items.get("item", []) if isinstance(items, dict) else []
            if isinstance(rows, dict):
                rows = [rows]
            if not isinstance(rows, list):
                raise ValueError("invalid_response")
            grouped = {}
            for row in rows:
                if isinstance(row, dict):
                    code = str(row.get("scrsIssuMnbdCd") or "").strip().upper().zfill(6)
                    if code in result:
                        grouped.setdefault(code, []).append(row)
            for code, matching in grouped.items():
                subset = {"response": {"header": {"resultCode": "00"}, "body": {"items": {"item": matching}}}}
                result[code].extend(parse_rights(subset, code, day))
            total = int(body.get("totalCount") or 0)
            page_size = int(body.get("numOfRows") or len(rows) or 1000)
            if page * page_size >= total:
                break
            if not rows:
                raise ValueError("incomplete_page")
            page += 1
    for code, events in result.items():
        unique = {tuple(e[k] for k in ("label", "rights_reason", "start_date", "end_date")): e for e in events}
        result[code] = sorted(unique.values(), key=lambda e: e["start_date"])
    return result


async def enrich_stock_rights_context(summary, *, username, as_of, force_refresh=False):
    policy = summary.setdefault("forecast_source_policy", {})
    if not username or not external_network_allowed():
        policy["stock_rights_status"] = "not_available"
        return
    try:
        key = load_credentials(username)["service_key"]
    except (ValueError, OSError):
        policy["stock_rights_status"] = "credential_error"
        return
    if not key:
        policy["stock_rights_status"] = "unconfigured"
        return
    rows_by_code = {}
    for row in summary.get("holding_dividends") or []:
        if not isinstance(row, dict) or str(row.get("currency") or "KRW").upper() != "KRW":
            continue
        code = str(row.get("code") or "").strip().upper()
        if len(code) == 6:
            rows_by_code.setdefault(code, []).append(row)
    if not rows_by_code:
        policy["stock_rights_status"] = "no_holdings"
        return
    values, missing = {}, []
    for code in rows_by_code:
        entry = cache.load_entry(username, "stock_rights_v1", code)
        fresh, _ = cache.refresh_window(entry, as_of, force_refresh=force_refresh)
        if fresh:
            values[code] = entry.get("value", [])
        else:
            missing.append(code)
    if missing:
        try:
            fetched = await asyncio.to_thread(_lookup_market, key, set(missing), as_of)
        except (HTTPError, URLError, OSError, ValueError, TypeError, KeyError, AttributeError):
            policy["stock_rights_status"] = "partial" if values else "unavailable"
            policy["stock_rights_failed_count"] = len(missing)
        else:
            values.update(fetched)
            for code, events in fetched.items():
                cache.save_entry(username, "stock_rights_v1", code, events, as_of, full_refresh=True)
    policy.setdefault("stock_rights_status", "ok")
    policy["stock_rights_event_count"] = sum(len(events) for events in values.values())
    for code, events in values.items():
        for row in rows_by_code[code]:
            source = row.get("forecast_source")
            if isinstance(source, dict):
                source["stock_rights_events"] = events
