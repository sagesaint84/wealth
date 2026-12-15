"""Read-only WTS transactions. Never interpret a list entry as a verified fill."""
from collections.abc import Callable
from datetime import date, datetime
from decimal import Decimal
from typing import Any

from app.services.toss_wts_adapter import TossWtsAdapter, TossWtsAdapterError


def project_wts_transaction(value: Any, market: str) -> dict[str, Any]:
    """Whitelist transaction fields. Neither compositeKey nor sort_key proves a fill."""

    if not isinstance(value, dict) or not isinstance(value.get("raw"), dict):
        raise TossWtsAdapterError("INVALID_SCHEMA")
    raw = value["raw"]
    key = raw.get("compositeKey")
    if key is None:
        key = {}
    if not isinstance(key, dict) or value.get("market") != market or value.get("category") != "trade":
        raise TossWtsAdapterError("INVALID_SCHEMA")

    def number(field: str) -> str | None:
        n = raw.get(field)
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
        value = text(raw.get("dateTime"))
        try:
            if len(value) < 16 or value[10] not in (" ", "T"):
                return None
            datetime.fromisoformat(value)
            return value
        except ValueError:
            return None

    sides = {text(v).lower() for v in (value.get("trade_type"), key.get("tradeType")) if v}
    tx = raw.get("transactionType")
    if isinstance(tx, dict):
        label = text(tx.get("displayName"))
        if label in ("매수", "매도"):
            sides.add("buy" if label == "매수" else "sell")
    side = next(iter(sides)) if len(sides) == 1 else None
    if (raw.get("cancelTradeYn") not in (None, False, "N")
            or raw.get("type") != "1" or value.get("type") != "1"):
        side = None
    currency = text(value.get("currency"))
    if currency != {"kr": "KRW", "us": "USD"}[market]:
        currency = None
    return {
        "market": market, "currency": currency,
        "side": side if side in ("buy", "sell") else None,
        "name": text(raw.get("stockName")) or text(value.get("stock_name")),
        "code": text(raw.get("stockCode")) or text(value.get("stock_code")),
        "order_day": day(key.get("orderDate")), "transaction_day": day(raw.get("date")),
        "transaction_datetime": transaction_time(),
        "settlement_day": day(raw.get("settlementDate")),
        # Presence is useful for diagnostics. No original keys leave the server.
        "has_summary_no": bool(text(raw.get("summaryNo"))),
        "has_composite_id": key.get("id") not in (None, ""),
        "has_composite_no": key.get("no") not in (None, ""),
        "quantity": number("quantity"), "amount": number("amount"),
        "commission": number("commissionAmount"), "tax": number("totalTaxAmount"),
        "fill_id": None, "filled_at": None, "fill_price": None,
    }


def read_wts_transactions(
    adapter: TossWtsAdapter, start: str, end: str, market: str, is_current: Callable[[], bool],
) -> dict[str, Any] | None:

    if market not in ("kr", "us", "all") or not 0 <= (date.fromisoformat(end) - date.fromisoformat(start)).days < 200:
        raise ValueError
    rows, failed = [], []
    markets = ("kr", "us") if market == "all" else (market,)
    for source in markets:
        if not is_current():
            return None
        try:
            rows.extend(adapter.get_transactions_list(start, end, market=source, transaction_filter="trade"))
        except TossWtsAdapterError as exc:
            if exc.code not in ("INVALID_SCHEMA", "INVALID_JSON", "TOSSCTL_TIMEOUT", "NONZERO_EXIT"):
                raise
            failed.append(source)
            if len(failed) == len(markets):
                raise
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
        "coverage": coverage,
        "source": "toss_wts", "kind": "transactions", "persisted": False,
        "scope_verified": False, "complete_verified": False,
        "failed_markets": failed, "rows": rows,
    }
