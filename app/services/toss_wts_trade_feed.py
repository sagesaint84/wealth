"""Read-only WTS transactions. Never interpret a list entry as a verified fill."""
from collections import Counter
from collections.abc import Callable
from datetime import date, datetime
from decimal import Decimal
from typing import Any

from app.services.toss_wts_adapter import TossWtsAdapter, TossWtsAdapterError


class TradeReadError(TossWtsAdapterError):
    """Only fixed validation stages and counts may cross the HTTP boundary."""

    def __init__(self, issues: dict[str, dict[str, int]], code: str = "INVALID_SCHEMA"):
        super().__init__(code)
        self.issues = issues


def project_wts_transactions(payload: Any, market: str, issues: dict[str, int] | None) -> list[dict[str, Any]]:
    if not isinstance(payload, list):
        raise TradeReadError({market: {"response_not_list": 1}})
    rows = []
    counts: Counter[str] = Counter()
    for value in payload:
        try:
            rows.append(project_wts_transaction(value, market))
        except TradeReadError as exc:
            counts.update(exc.issues[market])
    if counts and (not rows or issues is None):
        raise TradeReadError({market: counts})
    if issues is not None:
        issues.update(counts)
    return rows


def project_wts_transaction(value: Any, market: str) -> dict[str, Any]:
    """Project trade rows only. Never use a sort key as a fill identity."""
    def reject(stage: str):
        raise TradeReadError({market: {stage: 1}})

    if not isinstance(value, dict):
        reject("row_not_object")
    if value.get("market") != market:
        reject("market_mismatch")
    raw = value.get("raw")
    if raw is not None and not isinstance(raw, dict):
        reject("raw_not_object")
    raw = raw or {}
    key = raw.get("compositeKey")
    if key is None:
        key = {}
    if not isinstance(key, dict):
        reject("composite_not_object")

    # v0.50.3 parseTransaction returns early with market and raw intact
    # when Go cannot decode any one field of its typed payload.
    category, kind = value.get("category"), value.get("type")
    raw_kind = raw.get("type")
    if category not in ("trade", "", None):
        reject("category_mismatch")
    if kind not in ("1", "", None) or raw_kind not in ("1", "", None):
        reject("type_mismatch")
    if raw_kind != "1" and (category != "trade" or kind != "1"):
        reject("trade_unconfirmed")

    def number(field: str) -> str | None:
        n = raw.get(field)
        # Normalized numeric fields can be Go zero values when the source omitted them.
        if field not in raw and field in ("quantity", "amount") and value.get(field):
            n = value[field]
        if type(n) not in (Decimal, int) or not Decimal(n).is_finite():
            return None
        return str(n)

    def text(v: Any) -> str:
        return v.strip() if isinstance(v, str) else ""

    def day(v: Any) -> str | None:
        try:
            return date.fromisoformat(text(v)).isoformat()
        except ValueError:
            return None

    def transaction_time() -> str | None:
        stamp = text(raw.get("dateTime", value.get("datetime")))
        try:
            if len(stamp) < 16 or stamp[10] not in (" ", "T"):
                return None
            datetime.fromisoformat(stamp)
            return stamp
        except ValueError:
            return None

    sides = {text(v).lower() for v in (value.get("trade_type"), key.get("tradeType")) if v}
    tx = raw.get("transactionType")
    for label in (text(value.get("display_name")), text(tx.get("displayName")) if isinstance(tx, dict) else ""):
        if label in ("매수", "매도"):
            sides.add("buy" if label == "매수" else "sell")
    side = next(iter(sides)) if len(sides) == 1 else None
    if raw.get("cancelTradeYn") not in (None, False, "N"):
        side = None
    code = text(raw.get("stockCode")) or text(value.get("stock_code"))
    name = text(raw.get("stockName")) or text(value.get("stock_name"))
    quantity, amount = number("quantity"), number("amount")
    if not (code or name) or (quantity is None and amount is None):
        reject("trade_fields_missing")
    currency = text(value.get("currency"))
    if currency != {"kr": "KRW", "us": "USD"}[market]:
        currency = None
    return {
        "market": market, "currency": currency,
        "side": side if side in ("buy", "sell") else None,
        "name": name, "code": code,
        "order_day": day(key.get("orderDate", value.get("order_date"))),
        "transaction_day": day(raw.get("date", value.get("date"))),
        "transaction_datetime": transaction_time(),
        "settlement_day": day(raw.get("settlementDate", value.get("settlement_date"))),
        # Presence is useful for diagnostics. No original keys leave the server.
        "has_summary_no": bool(text(raw.get("summaryNo"))),
        "has_composite_id": key.get("id") not in (None, ""),
        "has_composite_no": key.get("no") not in (None, ""),
        "quantity": quantity, "amount": amount,
        "commission": number("commissionAmount"), "tax": number("totalTaxAmount"),
        "fill_id": None, "filled_at": None, "fill_price": None,
    }


def read_wts_transactions(
    adapter: TossWtsAdapter, start: str, end: str, market: str, is_current: Callable[[], bool],
) -> dict[str, Any] | None:

    if market not in ("kr", "us", "all") or not 0 <= (date.fromisoformat(end) - date.fromisoformat(start)).days < 200:
        raise ValueError
    rows, failed = [], []
    failure_code = None
    issues: dict[str, dict[str, int]] = {}
    markets = ("kr", "us") if market == "all" else (market,)
    for source in markets:
        if not is_current():
            return None
        try:
            skipped: dict[str, int] = {}
            rows.extend(adapter.get_transactions_list(
                start, end, market=source, transaction_filter="trade", trade_issues=skipped,
            ))
            if skipped:
                issues[source] = skipped
        except TossWtsAdapterError as exc:
            if exc.code not in ("INVALID_SCHEMA", "INVALID_JSON", "TOSSCTL_TIMEOUT", "NONZERO_EXIT"):
                raise
            failed.append(source)
            if isinstance(exc, TradeReadError):
                issues.update(exc.issues)
            elif exc.code == "INVALID_SCHEMA":
                issues[source] = {"adapter_schema": 1}
            else:
                issues[source] = {"market_request": 1}
            if failure_code != "INVALID_SCHEMA":
                failure_code = exc.code
    if failure_code and not rows:
        raise TradeReadError(issues, failure_code)
    # CLI --all can stop on a cursor boundary without exposing lastPage.
    fields = ("quantity", "amount", "transaction_datetime", "has_summary_no", "has_composite_id", "has_composite_no")
    coverage = {
        field: sum(row[field] is not None and row[field] is not False for row in rows)
        for field in fields
    }
    for row in rows:
        for field in ("has_summary_no", "has_composite_id", "has_composite_no"):
            row.pop(field)
    return {
        "coverage": coverage, "trade_issues": issues,
        "source": "toss_wts", "kind": "transactions", "persisted": False,
        "scope_verified": False, "complete_verified": False,
        "failed_markets": failed, "rows": rows,
    }
