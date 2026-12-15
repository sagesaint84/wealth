"""Read-only Toss order summaries. Never derive a fill from ledger cash flows."""
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
from collections import Counter
import hmac
import json
import re
import secrets

from app.services.portfolio import (
    canonical_broker_account_identity, normalize_broker_account_no, read_portfolio_readonly,
)
from app.services.toss_openapi import TossOpenAPI, TossOpenAPIError

_KST = timezone(timedelta(hours=9))
_MAX_PAGES = 10
_DISPLAY_KEY = secrets.token_bytes(32)


class AccountScopeError(Exception):
    pass


def _display_key(*parts):
    # Ephemeral UI identity only. Never send order IDs, account numbers or accountSeq.
    return hmac.digest(_DISPLAY_KEY, json.dumps(parts, sort_keys=True).encode(), "sha256").hex()


def _mapped_accounts(username, accounts):
    local = read_portfolio_readonly(username).get("accounts", [])
    broker = canonical_broker_account_identity("토스증권")
    candidates = [a for a in local if canonical_broker_account_identity(a.get("broker")) == broker]
    counts = Counter(a.get("accountSeq") for a in accounts if isinstance(a, dict))
    mapped = {}
    for account in accounts:
        if not isinstance(account, dict) or account.get("accountType") != "BROKERAGE":
            continue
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
        mapped[seq] = _display_key(username, account_id, seq, number, match.get("owner"))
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


async def read_orders(client: TossOpenAPI, start: date, end: date, market: str):
    accounts = await client._get("/api/v1/accounts")
    if not isinstance(accounts, list) or not accounts:
        raise AccountScopeError
    mapped = _mapped_accounts(client.username, accounts)
    if not mapped:
        raise AccountScopeError
    rows, seen = [], set()
    partial = len(mapped) != len(accounts)
    for seq, alias in mapped.items():
        for group in ("CLOSED", "OPEN"):
            params = {"from": start.isoformat(), "to": end.isoformat(), "status": group}
            if group == "CLOSED":
                params["limit"] = 100
            cursors = set()
            for _ in range(_MAX_PAGES):
                try:
                    page = await client._get("/api/v1/orders", params=params, account_seq=seq)
                except TossOpenAPIError as exc:
                    if getattr(exc, "status_code", None) in (401, 403):
                        raise
                    partial = True
                    break
                if not isinstance(page, dict) or not isinstance(page.get("orders"), list):
                    partial = True
                    break
                for order in page["orders"]:
                    key = order.get("orderId") if isinstance(order, dict) else None
                    if not isinstance(key, str) or not key or (seq, key) in seen:
                        partial = True
                        continue
                    try:
                        row = _project(order, start, end, market)
                    except (ValueError, TypeError):
                        partial = True
                        continue
                    if row:
                        seen.add((seq, key))
                        row["account_alias"] = alias
                        row["selection_key"] = _display_key(alias, key, row)
                        rows.append(row)
                cursor = page.get("nextCursor")
                if page.get("hasNext") is False and not cursor:
                    break
                if (group == "OPEN" or page.get("hasNext") is not True or
                        not isinstance(cursor, str) or not cursor or cursor in cursors):
                    partial = True
                    break
                cursors.add(cursor)
                params["cursor"] = cursor
            else:
                partial = True
    if not client.credentials_current() or mapped != _mapped_accounts(client.username, accounts):
        raise AccountScopeError
    if partial and not rows:
        raise AccountScopeError
    return {"kind": "orders", "source": "toss_openapi", "rows": rows, "partial": partial,
            "accounts": list(mapped.values()),
            "complete_verified": False, "scope_verified": False, "persisted": False}
