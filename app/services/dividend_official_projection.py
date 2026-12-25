"""Project confirmed dividend evidence into the existing forecast."""
from __future__ import annotations

from datetime import date
from typing import Any

from app.services.dividend_event_identity import build_dividend_event_identity
from app.services.dividend_official_parsing import _money, _stock_code

def _rebuild_summary_from_holdings(
    summary: dict[str, Any],
    holdings: list[dict[str, Any]],
    *,
    fx_rate: float,
) -> None:
    """Recalculate totals/schedule after official fill-only overrides."""
    rows = summary.get("holding_dividends")
    if not isinstance(rows, list):
        return
    original_by_key: dict[tuple[str, str], dict[str, Any]] = {}
    for holding in holdings:
        if not isinstance(holding, dict):
            continue
        key = (_stock_code(holding.get("code")), str(holding.get("currency") or "KRW").upper())
        original_by_key[key] = holding

    total_annual = 0.0
    total_eval = 0.0
    paying_count = 0
    monthly = {m: {"month": m, "total_krw": 0.0, "items": []} for m in range(1, 13)}

    for row in rows:
        if not isinstance(row, dict):
            continue
        code = _stock_code(row.get("code"))
        currency = str(row.get("currency") or "KRW").upper()
        holding = original_by_key.get((code, currency), {})
        qty = _money(row.get("quantity")) or _money(holding.get("quantity")) or 0.0
        price = _money(holding.get("current_price")) or _money(holding.get("purchase_price")) or 0.0
        multiplier = fx_rate if currency == "USD" else 1.0
        total_eval += qty * price * multiplier

        annual_per_share = _money(row.get("annual_div_per_share")) or 0.0
        annual_orig = qty * annual_per_share
        annual_krw = annual_orig * multiplier
        row["annual_payout_orig"] = round(annual_orig, 2)
        row["annual_payout_krw"] = round(annual_krw)
        if price > 0:
            row["div_yield"] = round((annual_per_share / price) * 100.0, 2)
        payout_months = row.get("payout_months") if isinstance(row.get("payout_months"), list) else []
        valid_months = [int(m) for m in payout_months if isinstance(m, (int, float)) and 1 <= int(m) <= 12]
        if annual_krw > 0:
            paying_count += 1
            total_annual += annual_krw
            if valid_months:
                per_month_krw = annual_krw / len(valid_months)
                per_month_orig = annual_orig / len(valid_months)
                for month in valid_months:
                    monthly[month]["total_krw"] += per_month_krw
                    monthly[month]["items"].append(
                        {
                            "code": code,
                            "name": row.get("name") or code,
                            "quantity": qty,
                            "currency": currency,
                            "payout_krw": round(per_month_krw),
                            "payout_orig": round(per_month_orig, 2),
                            "div_yield": row.get("div_yield") or 0.0,
                        }
                    )

    schedule: list[dict[str, Any]] = []
    for month in range(1, 13):
        item = monthly[month]
        item["total_krw"] = round(item["total_krw"])
        item["items"].sort(key=lambda value: value["payout_krw"], reverse=True)
        schedule.append(item)
    summary["total_annual_dividend_krw"] = round(total_annual)
    summary["monthly_avg_dividend_krw"] = round(total_annual / 12.0)
    summary["dividend_paying_count"] = paying_count
    summary["portfolio_yield"] = round((total_annual / total_eval) * 100.0, 2) if total_eval > 0 else 0.0
    summary["monthly_schedule"] = schedule
    rows.sort(key=lambda value: value.get("annual_payout_krw") or 0, reverse=True)


def _apply_confirmed_future_overrides(
    summary: dict[str, Any],
    holdings: list[dict[str, Any]],
    *,
    fx_rate: float,
    as_of: date,
) -> bool:
    rows = summary.get("holding_dividends")
    schedule = summary.get("monthly_schedule")
    if not isinstance(rows, list) or not isinstance(schedule, list):
        return False

    bucket_by_month = {
        int(bucket.get("month")): bucket
        for bucket in schedule
        if isinstance(bucket, dict) and isinstance(bucket.get("month"), (int, float))
    }
    changed = False
    total_delta = 0.0

    for row in rows:
        if not isinstance(row, dict):
            continue
        source = row.get("forecast_source")
        if not isinstance(source, dict):
            continue
        structured = source.get("structured_decision_disclosure")
        if not isinstance(structured, dict) or structured.get("confirmed_amount") is not True:
            continue
        source["confirmed_numeric_override"] = False
        payment_text = str(structured.get("payment_date") or "").strip()
        if not payment_text:
            source["confirmed_numeric_override_reason"] = "payment_date_unavailable"
            continue
        try:
            payment_day = date.fromisoformat(payment_text)
        except ValueError:
            source["confirmed_numeric_override_reason"] = "payment_date_invalid"
            continue
        if payment_day < as_of or payment_day.year != as_of.year:
            source["confirmed_numeric_override_reason"] = "payment_date_outside_current_future_window"
            continue

        dps = _money(structured.get("ordinary_cash_dps_krw"))
        qty = _money(row.get("quantity")) or 0.0
        if dps is None or dps <= 0 or qty <= 0:
            source["confirmed_numeric_override_reason"] = "amount_or_quantity_unavailable"
            continue
        month = payment_day.month
        bucket = bucket_by_month.get(month)
        if not isinstance(bucket, dict):
            source["confirmed_numeric_override_reason"] = "monthly_schedule_unavailable"
            continue
        items = bucket.get("items")
        if not isinstance(items, list):
            items = []
            bucket["items"] = items
        code = _stock_code(row.get("code"))
        existing = next(
            (item for item in items if isinstance(item, dict) and _stock_code(item.get("code")) == code),
            None,
        )
        current_annual = _money(row.get("annual_payout_krw")) or 0.0
        has_schedule = any(
            isinstance(item, dict) and _stock_code(item.get("code")) == code
            for b in bucket_by_month.values()
            for item in (b.get("items") or [])
        )
        if existing is None and current_annual > 0 and has_schedule:
            source["confirmed_numeric_override_reason"] = "payment_month_not_in_existing_schedule"
            continue

        new_payout = round(qty * dps)
        # Replace an unallocated annual estimate with the sourced event.
        old_payout = _money(existing.get("payout_krw")) if existing else current_annual
        old_payout = old_payout or 0.0
        delta = new_payout - old_payout
        if existing is None:
            existing = {
                "account_id": row.get("account_id"),
                "code": code,
                "name": row.get("name") or code,
                "quantity": qty,
                "currency": "KRW",
                "payout_krw": 0,
                "payout_orig": 0,
                "div_yield": row.get("div_yield") or 0.0,
            }
            items.append(existing)
            payout_months = row.get("payout_months")
            if not isinstance(payout_months, list):
                payout_months = []
            if month not in payout_months:
                payout_months.append(month)
                payout_months.sort()
            row["payout_months"] = payout_months

        existing["payout_krw"] = new_payout
        existing["payout_orig"] = new_payout
        existing["forecast_source"] = "opendart_confirmed_disclosure"
        existing["event_identity"] = build_dividend_event_identity(
            code=code,
            record_date=structured.get("record_date"),
            source="opendart",
            source_event_id=structured.get("receipt_no"),
        )
        existing["event_identity_confidence"] = "official"
        existing["record_date"] = structured.get("record_date")
        existing["payment_date"] = payment_day.isoformat()
        existing["receipt_no"] = structured.get("receipt_no")
        existing["quantity_basis"] = "current_holding"
        existing["entitlement_confirmed"] = False
        bucket_delta = new_payout - old_payout if existing is not None and has_schedule else new_payout
        bucket["total_krw"] = round((_money(bucket.get("total_krw")) or 0.0) + bucket_delta)
        items.sort(key=lambda value: value.get("payout_krw") or 0, reverse=True)

        row["annual_payout_krw"] = round(current_annual + delta)
        current_orig = _money(row.get("annual_payout_orig")) or current_annual
        row["annual_payout_orig"] = round(current_orig + delta, 2)
        row["annual_div_per_share"] = round(row["annual_payout_orig"] / qty, 4)
        holding = next(
            (
                item
                for item in holdings
                if isinstance(item, dict)
                and _stock_code(item.get("code")) == code
                and str(item.get("currency") or "KRW").upper() == "KRW"
            ),
            {},
        )
        price = _money(holding.get("current_price")) or _money(holding.get("purchase_price")) or 0.0
        if price > 0:
            row["div_yield"] = round((row["annual_div_per_share"] / price) * 100.0, 2)
            existing["div_yield"] = row["div_yield"]
        source["numeric_source"] = "opendart_confirmed_disclosure"
        source["confirmed_numeric_override"] = True
        source["confirmed_numeric_override_reason"] = None
        source["confirmed_payment_month"] = month
        total_delta += delta
        changed = True

    if not changed:
        return False

    total = (_money(summary.get("total_annual_dividend_krw")) or 0.0) + total_delta
    summary["total_annual_dividend_krw"] = round(total)
    summary["monthly_avg_dividend_krw"] = round(total / 12.0)
    summary["dividend_paying_count"] = sum(
        1
        for row in rows
        if isinstance(row, dict) and (_money(row.get("annual_payout_krw")) or 0.0) > 0
    )

    total_eval = 0.0
    for holding in holdings:
        if not isinstance(holding, dict):
            continue
        qty = _money(holding.get("quantity")) or 0.0
        price = _money(holding.get("current_price")) or _money(holding.get("purchase_price")) or 0.0
        currency = str(holding.get("currency") or "KRW").upper()
        total_eval += qty * price * (fx_rate if currency == "USD" else 1.0)
    if total_eval > 0:
        summary["portfolio_yield"] = round((total / total_eval) * 100.0, 2)
    rows.sort(key=lambda value: value.get("annual_payout_krw") or 0, reverse=True)
    return True
