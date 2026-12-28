"""Apply verified KIND ETF results to dividend summary rows."""
from __future__ import annotations

from datetime import date
from typing import Any

from app.services.etf_kind_parsing import _stock_code, _money
from app.services.etf_kind_schedule import _apply_kind_events_to_row, _schedule_buckets


def apply_kind_results(
    summary: dict[str, Any], rows: list[Any], etf_rows: list[dict[str, Any]],
    results: list[Any], holdings: list[dict[str, Any]], *,
    day: date, fx_rate: float, policy: dict[str, Any],
) -> dict[str, Any]:
    total_delta = 0.0
    total_applied = 0
    structured_count = 0
    failed_count = 0
    failure_reasons = set()
    for row, result in zip(etf_rows, results):
        source = row.setdefault("forecast_source", {})
        if isinstance(result, Exception) or not isinstance(result, dict):
            failed_count += 1
            source["kind_etf_status"] = "kind_unavailable"
            source["kind_etf_distributions"] = []
            continue
        events = result.get("events") if isinstance(result.get("events"), list) else []
        source["kind_etf_status"] = result.get("refresh_status") or result.get("status")
        source["kind_etf_cache_stale"] = bool(result.get("cache_stale"))
        if source["kind_etf_status"] in ("kind_unavailable", "kind_partial"):
            failed_count += 1
            failure_reasons.update(result.get("failure_reasons") or ["response_error"])
        source["kind_etf_distributions"] = events
        source["kind_etf_confirmed_event_count"] = len(events)
        if events:
            source["official_data_available"] = True
        structured_count += len(events)
        applied, delta = _apply_kind_events_to_row(summary, row, events, as_of=day)
        source["kind_etf_numeric_override_count"] = applied
        if applied:
            source["numeric_source"] = "kind_etf_confirmed_overlay"
            holding = next(
                (
                    item
                    for item in holdings
                    if isinstance(item, dict)
                    and _stock_code(item.get("code")) == _stock_code(row.get("code"))
                    and str(item.get("currency") or "KRW").upper() == "KRW"
                ),
                {},
            )
            price = _money(holding.get("current_price")) or _money(holding.get("purchase_price")) or 0.0
            if price > 0:
                row["div_yield"] = round(
                    ((_money(row.get("annual_div_per_share")) or 0.0) / price) * 100.0,
                    2,
                )
                for bucket in _schedule_buckets(summary).values():
                    items = bucket.get("items") if isinstance(bucket, dict) else None
                    if not isinstance(items, list):
                        continue
                    for schedule_item in items:
                        if (
                            isinstance(schedule_item, dict)
                            and _stock_code(schedule_item.get("code")) == _stock_code(row.get("code"))
                        ):
                            schedule_item["div_yield"] = row["div_yield"]
        total_applied += applied
        total_delta += delta

    if total_applied:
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
            summary["portfolio_yield"] = round(total / total_eval * 100.0, 2)
        rows.sort(key=lambda value: value.get("annual_payout_krw") or 0, reverse=True)

    policy["kind_etf_status"] = "ok"
    policy["kind_etf_failed_code_count"] = failed_count
    policy["kind_etf_failure_reasons"] = sorted(failure_reasons)
    policy["kind_etf_structured_event_count"] = structured_count
    policy["kind_etf_numeric_override_count"] = total_applied
    return summary
