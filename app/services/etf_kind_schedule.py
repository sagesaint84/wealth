"""Apply verified KIND ETF events to existing dividend schedules."""
from __future__ import annotations

from datetime import date
from typing import Any, Iterable

from app.services.dividend_event_identity import build_dividend_event_identity
from app.services.etf_kind_parsing import _stock_code, _money, _date_value


def _schedule_buckets(summary: dict[str, Any]) -> dict[int, dict[str, Any]]:
    schedule = summary.get("monthly_schedule")
    if not isinstance(schedule, list):
        return {}
    result: dict[int, dict[str, Any]] = {}
    for bucket in schedule:
        if not isinstance(bucket, dict):
            continue
        month = bucket.get("month")
        if isinstance(month, (int, float)) and 1 <= int(month) <= 12:
            result[int(month)] = bucket
    return result


def _find_item(bucket: dict[str, Any] | None, code: str) -> dict[str, Any] | None:
    if not isinstance(bucket, dict) or not isinstance(bucket.get("items"), list):
        return None
    return next(
        (
            item
            for item in bucket["items"]
            if isinstance(item, dict) and _stock_code(item.get("code")) == code
        ),
        None,
    )


def _find_replaceable_item(
    bucket: dict[str, Any] | None, code: str
) -> dict[str, Any] | None:
    """Find only a legacy/heuristic item, never a KIND event added earlier."""
    if not isinstance(bucket, dict) or not isinstance(bucket.get("items"), list):
        return None
    return next(
        (
            item
            for item in bucket["items"]
            if isinstance(item, dict)
            and _stock_code(item.get("code")) == code
            and item.get("forecast_source") != "kind_etf_distribution"
        ),
        None,
    )


def _remove_item(bucket: dict[str, Any], item: dict[str, Any]) -> float:
    old = _money(item.get("payout_krw")) or 0.0
    bucket["items"].remove(item)
    bucket["total_krw"] = round((_money(bucket.get("total_krw")) or 0.0) - old)
    return old


def _recompute_row_months(summary: dict[str, Any], row: dict[str, Any]) -> None:
    code = _stock_code(row.get("code"))
    months: list[int] = []
    for month, bucket in _schedule_buckets(summary).items():
        if _find_item(bucket, code) is not None:
            months.append(month)
    row["payout_months"] = sorted(months)


def _apply_kind_events_to_row(
    summary: dict[str, Any],
    row: dict[str, Any],
    events: Iterable[dict[str, Any]],
    *,
    as_of: date,
) -> tuple[int, float]:
    code = _stock_code(row.get("code"))
    qty = _money(row.get("quantity")) or 0.0
    if qty <= 0:
        return 0, 0.0
    buckets = _schedule_buckets(summary)
    if not buckets:
        return 0, 0.0

    original_annual = _money(row.get("annual_payout_krw")) or 0.0
    has_schedule = any(_find_item(bucket, code) is not None for bucket in buckets.values())
    unallocated_annual = original_annual if not has_schedule else 0.0
    allow_create = original_annual <= 0 or not has_schedule
    applied = 0
    total_delta = 0.0

    for event in events:
        amount = _money(event.get("amount_per_unit_krw"))
        record_day = _date_value(event.get("record_date"))
        payment_day = _date_value(event.get("payment_date"))
        if (
            amount is None
            or amount <= 0
            or record_day is None
            or payment_day is None
            or payment_day.year != as_of.year
        ):
            continue

        record_bucket = buckets.get(record_day.month)
        payment_bucket = buckets.get(payment_day.month)
        if payment_bucket is None:
            continue
        existing = _find_replaceable_item(record_bucket, code)
        if existing is None:
            existing = _find_replaceable_item(payment_bucket, code)
            source_bucket = payment_bucket if existing is not None else None
        else:
            source_bucket = record_bucket

        if existing is None and not allow_create:
            event["numeric_override"] = False
            event["numeric_override_reason"] = "no_safe_legacy_schedule_match"
            continue

        # Consume the unallocated annual estimate once when sourced events arrive.
        old_payout = unallocated_annual
        unallocated_annual = 0.0
        if existing is not None and source_bucket is not None:
            old_payout = _remove_item(source_bucket, existing)

        new_payout = round(qty * amount)
        target_item = {
            "code": code,
            "name": row.get("name") or code,
            "quantity": qty,
            "currency": "KRW",
            "payout_krw": new_payout,
            "payout_orig": new_payout,
            "div_yield": row.get("div_yield") or 0.0,
            "forecast_source": "kind_etf_distribution",
            "record_date": record_day.isoformat(),
            "payment_date": payment_day.isoformat(),
            "receipt_no": event.get("receipt_no"),
            "event_identity": build_dividend_event_identity(
                code=code,
                record_date=record_day.isoformat(),
                source="kind",
                source_event_id=event.get("receipt_no"),
            ),
            "event_identity_confidence": "official",
            "quantity_basis": "current_holding",
            "entitlement_confirmed": False,
        }
        payment_bucket.setdefault("items", []).append(target_item)
        payment_bucket["items"].sort(
            key=lambda value: value.get("payout_krw") or 0,
            reverse=True,
        )
        payment_bucket["total_krw"] = round(
            (_money(payment_bucket.get("total_krw")) or 0.0) + new_payout
        )

        delta = new_payout - old_payout
        current_annual = _money(row.get("annual_payout_krw")) or 0.0
        row["annual_payout_krw"] = round(current_annual + delta)
        row["annual_payout_orig"] = round(
            (_money(row.get("annual_payout_orig")) or current_annual) + delta,
            2,
        )
        row["annual_div_per_share"] = round(row["annual_payout_orig"] / qty, 4)
        event["numeric_override"] = True
        event["numeric_override_reason"] = None
        total_delta += delta
        applied += 1

    if applied:
        _recompute_row_months(summary, row)
    return applied, total_delta
