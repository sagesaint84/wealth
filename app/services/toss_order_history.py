"""Read-only Toss order summaries. Never derive a fill from ledger cash flows."""
from contextvars import ContextVar
import logging
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
from collections import Counter
import hmac
import json
import re

import httpx

from app.services.portfolio import (
    canonical_broker_account_identity, normalize_broker_account_no, read_portfolio_readonly,
)
from app.services.toss_openapi import TossOpenAPI, TossOpenAPIError, TossResponseFormatError

_KST = timezone(timedelta(hours=9))


# httpx logs complete URLs at INFO. Hide only order requests in this task,
# including cursors and opaque order IDs, without changing other providers.
_private_request = ContextVar("toss_order_request", default=False)


def _allow_http_log(record):
    return not _private_request.get()


for _name in ("httpx", "httpcore.http11", "httpcore.http2", "httpcore.connection"):
    logging.getLogger(_name).addFilter(_allow_http_log)


class OrderReadError(Exception):
    def __init__(self, code):
        super().__init__(code)
        self.code = code


async def _read(client, path, **kwargs):
    token = _private_request.set(True)
    try:
        return await client._get(path, journal=True, **kwargs)
    except (TossResponseFormatError, ValueError):
        raise OrderReadError("ORDER_FORMAT_INVALID") from None
    except (TossOpenAPIError, httpx.RequestError) as exc:
        if not client.credentials_current():
            raise OrderReadError("ORDER_AUTH_CHANGED") from None
        status = getattr(exc, "status_code", None)
        if status in (401, 403):
            raise OrderReadError("ORDER_ACCESS_DENIED") from None
        code = "ORDER_RATE_LIMITED" if status == 429 else "ORDER_READ_FAILED"
        raise OrderReadError(code) from None
    finally:
        _private_request.reset(token)


def _display_key(secret, *parts):
    return hmac.digest(secret, json.dumps(parts, sort_keys=True).encode(), "sha256").hex()


def _instant(value):
    # Preserve sub-microsecond digits too. Never equate missing and invalid timestamps.
    if not isinstance(value, str) or not re.fullmatch(
            r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})", value):
        return value
    stamp = _timestamp(value)
    if stamp is None:
        return value
    fraction = re.search(r"\.(\d+)", value)
    return stamp.replace(microsecond=0).isoformat(), fraction[1].rstrip("0") if fraction else ""


def _selection_fields(order, row):
    # List and detail may use equivalent decimal scales and UTC offsets.
    # Include full timestamps, even though the view only shows seconds.
    # Settlement is checked separately after identity and execution match.
    fields = {k: v for k, v in row.items() if k != "settlement_day"}
    for key in ("quantity", "average_price", "amount", "commission", "tax"):
        value = fields[key]
        if value is not None:
            whole, _, fraction = value.partition(".")
            fields[key] = (whole.lstrip("0") or "0", fraction.rstrip("0"))
    return (_instant(order["orderedAt"]), order.get("status"), _instant(order.get("canceledAt")),
            _instant(order["execution"].get("filledAt")), fields)


def order_selection_key(secret, nonce, alias, order, row, *, comparisons=None):
    parts = _selection_fields(order, row)
    key = _display_key(secret, "order", nonce, alias, order["orderId"], *parts)
    # Keep only selected projections in this request, never in the response or ticket.
    if comparisons is not None and key in comparisons:
        comparisons[key] = parts
    return key


def detail_differences(listed, detail, latest):
    """Return only fixed labels, never provider values, identifiers or arbitrary JSON keys."""
    if listed is None:
        return "comparison_unavailable"
    current = _selection_fields(detail, latest)
    changed = []

    def compare(label, before, after):
        if before != after:
            suffix = "_list_absent" if before is None else "_detail_absent" if after is None else ""
            changed.append(label + suffix)

    for i, label in enumerate(("orderedAt", "status", "canceledAt", "filledAt")):
        compare(label, listed[i], current[i])
    for field, label in (("code", "symbol"), ("side", "side"), ("currency", "currency"),
                         ("quantity", "filledQuantity"), ("average_price", "averageFilledPrice"),
                         ("amount", "filledAmount"), ("commission", "commission"), ("tax", "tax")):
        compare(label, listed[-1][field], current[-1][field])
    return ",".join(changed) or "projection_mismatch"


def _mapped_accounts(username, accounts, identities=None, *, secret, local=None):
    if local is None:
        local = read_portfolio_readonly(username).get("accounts", [])
    broker = canonical_broker_account_identity("토스증권")
    candidates = [a for a in local if canonical_broker_account_identity(a.get("broker")) == broker]
    counts = Counter(a.get("accountSeq") for a in accounts if type(a.get("accountSeq")) is int)
    mapped = {}
    for account in accounts:
        seq = account.get("accountSeq")
        if type(seq) is not int or counts[seq] != 1:
            continue
        matches = [a for a in candidates if a.get("account_key") == str(seq)]
        if len(matches) != 1:
            continue
        match = matches[0]
        account_id = match.get("id")
        if not account_id or sum(a.get("id") == account_id for a in local) != 1:
            continue
        suffix = normalize_broker_account_no(match.get("account_no"))
        number = normalize_broker_account_no(account.get("accountNo"))
        if match.get("source") != "toss_api" or len(suffix) < 4 or not number.endswith(suffix):
            continue
        if identities is not None:
            identities[seq] = (account_id, number)
        mapped[seq] = _display_key(secret, "account", username, account_id, seq, number, match.get("owner"))
    return mapped


def _timestamp(value):
    if not isinstance(value, str) or "T" not in value:
        return None
    try:
        stamp = datetime.fromisoformat(value.replace("Z", "+00:00"))
        return stamp.astimezone(_KST) if stamp.tzinfo else None
    except (ValueError, OverflowError):
        return None


def _number(value):
    return value if isinstance(value, str) and re.fullmatch(r"-?[0-9]+(?:\.[0-9]+)?", value) else None


def _project(order, start, end, market):
    execution = order.get("execution")
    qty = _number(execution.get("filledQuantity")) if isinstance(execution, dict) else None
    if qty is None or Decimal(qty) < 0:
        raise ValueError
    if not Decimal(qty):
        return None
    stamp = _timestamp(order.get("orderedAt"))
    currency = order.get("currency")
    symbol = order.get("symbol")
    if not stamp or not start <= stamp.date() <= end or currency not in ("KRW", "USD"):
        raise ValueError
    if not isinstance(symbol, str) or not re.fullmatch(r"[A-Za-z0-9.-]+", symbol):
        raise ValueError
    region = "kr" if currency == "KRW" else "us"
    if market != "all" and market != region:
        return None
    status = order.get("status")
    if status == "CANCELED":
        label = "일부 체결 후 취소"
    elif status == "REJECTED":
        label = "일부 체결 후 거부"
    elif status == "FILLED":
        label = "전량 체결"
    elif status == "PARTIAL_FILLED" and _timestamp(order.get("canceledAt")):
        label = "일부 체결 후 취소"
    elif status == "PARTIAL_FILLED":
        label = "일부 체결"
    elif status in ("PENDING_CANCEL", "PENDING_REPLACE", "REPLACED"):
        label = {"PENDING_CANCEL": "체결분 있음 · 취소 대기", "PENDING_REPLACE": "체결분 있음 · 정정 대기",
                 "REPLACED": "체결분 있음 · 정정됨"}[status]
    else:
        label = "체결분 있음 · 상태 확인 필요"
    last = _timestamp(execution.get("filledAt"))
    settlement = execution.get("settlementDate")
    if settlement is not None:
        settlement = date.fromisoformat(settlement).isoformat()
    return {
        "order_day": stamp.date().isoformat(), "order_time": stamp.strftime("%H:%M:%S"),
        "filled_at": last.strftime("%Y-%m-%d %H:%M:%S") if last else None,
        "settlement_day": settlement, "status_label": label,
        "market": region, "currency": currency, "code": symbol,
        "side": {"BUY": "buy", "SELL": "sell"}.get(order.get("side")),
        "quantity": qty, "average_price": _number(execution.get("averageFilledPrice")),
        "amount": _number(execution.get("filledAmount")),
        "commission": _number(execution.get("commission")), "tax": _number(execution.get("tax")),
    }


def valid_execution_fields(order, row):
    execution = order["execution"]
    return (row["side"] is not None and isinstance(order.get("status"), str)
            and (execution.get("filledAt") is None or row["filled_at"] is not None)
            and (order.get("canceledAt") is None or _timestamp(order["canceledAt"]) is not None)
            and all(execution.get(field) is None or _number(execution[field]) is not None
                    for field in ("averageFilledPrice", "filledAmount", "commission", "tax")))


async def brokerage_accounts(client: TossOpenAPI):
    accounts = await _read(client, "/api/v1/accounts")
    if not isinstance(accounts, list) or any(
        not isinstance(a, dict) or not isinstance(a.get("accountType"), str) or not a["accountType"]
        for a in accounts
    ):
        raise OrderReadError("ORDER_FORMAT_INVALID")
    accounts = [a for a in accounts if a["accountType"] == "BROKERAGE"]
    if any(type(a.get("accountSeq")) is not int for a in accounts):
        raise OrderReadError("ORDER_FORMAT_INVALID")
    return accounts


async def read_orders(client: TossOpenAPI, start: date, end: date, market: str, *,
                      secret, nonce, sources=None, comparisons=None, open_days=None, capture_comparisons=False):
    accounts = await brokerage_accounts(client)
    identities = {}
    mapped = _mapped_accounts(client.username, accounts, identities, secret=secret)
    if not mapped:
        raise OrderReadError("ACCOUNT_SCOPE_CHANGED")
    rows, seen = [], set()
    issues = set()
    if len(mapped) != len(accounts):
        issues.add("ACCOUNT_SCOPE_CHANGED")
    for seq, alias in mapped.items():
        for group in ("CLOSED", "OPEN"):
            if "ORDER_RATE_LIMITED" in issues:
                break
            params = {"from": start.isoformat(), "to": end.isoformat(), "status": group}
            if group == "CLOSED":
                params["limit"] = 100
            cursors = set()
            page_ids = set()
            while True:
                try:
                    page = await _read(client, "/api/v1/orders", params=params, account_seq=seq)
                except OrderReadError as exc:
                    if exc.code in ("ORDER_AUTH_CHANGED", "ORDER_ACCESS_DENIED"):
                        raise
                    issues.add(exc.code)
                    break
                if not isinstance(page, dict) or not isinstance(page.get("orders"), list):
                    issues.add("ORDER_FORMAT_INVALID")
                    break
                # Track progress before market/zero-fill filtering. A valid page
                # may contain no rows for the requested market.
                previous_count = len(page_ids)
                for order in page["orders"]:
                    key = order.get("orderId") if isinstance(order, dict) else None
                    if not isinstance(key, str) or not key:
                        issues.add("ORDER_FORMAT_INVALID")
                        continue
                    if key in page_ids:
                        issues.add("ORDER_PAGE_INCOMPLETE")
                        continue
                    page_ids.add(key)
                    if (seq, key) in seen:
                        issues.add("ORDER_PAGE_INCOMPLETE")
                        continue
                    try:
                        row = _project(order, start, end, market)
                    except (ValueError, TypeError):
                        issues.add("ORDER_FORMAT_INVALID")
                        continue
                    if group == "OPEN" and open_days is not None:
                        stamp = _timestamp(order.get("orderedAt"))
                        if stamp is None:
                            issues.add("ORDER_FORMAT_INVALID")
                        elif start <= stamp.date() <= end:
                            open_days.add(stamp.date())
                    if row:
                        if not valid_execution_fields(order, row):
                            issues.add("ORDER_FORMAT_INVALID")
                        seen.add((seq, key))
                        row["account_alias"] = alias
                        row["selection_key"] = order_selection_key(
                            secret, nonce, alias, order, row, comparisons=comparisons)
                        if capture_comparisons and comparisons is not None:
                            comparisons[row["selection_key"]] = _selection_fields(order, {k: v for k, v in row.items() if k != "selection_key"})
                        if sources is not None:
                            sources[row["selection_key"]] = (*identities[seq], seq, key, order["orderedAt"])
                        rows.append(row)
                cursor = page.get("nextCursor")
                if page.get("hasNext") is False and cursor in (None, ""):
                    break
                if (group == "OPEN" or len(page_ids) == previous_count or page.get("hasNext") is not True or
                        not isinstance(cursor, str) or not cursor.strip() or cursor in cursors):
                    issues.add("ORDER_PAGE_INCOMPLETE")
                    break
                cursors.add(cursor)
                params["cursor"] = cursor
    if not client.credentials_current():
        raise OrderReadError("ORDER_AUTH_CHANGED")
    if mapped != _mapped_accounts(client.username, accounts, secret=secret):
        raise OrderReadError("ACCOUNT_SCOPE_CHANGED")
    if issues and not rows:
        for code in ("ORDER_RATE_LIMITED", "ORDER_READ_FAILED", "ORDER_FORMAT_INVALID",
                     "ORDER_PAGE_INCOMPLETE", "ACCOUNT_SCOPE_CHANGED"):
            if code in issues:
                raise OrderReadError(code)
    return {"kind": "orders", "source": "toss_openapi", "rows": rows,
            "partial": bool(issues), "issues": sorted(issues),
            "accounts": list(mapped.values()),
            "complete_verified": False, "scope_verified": False, "persisted": False}
