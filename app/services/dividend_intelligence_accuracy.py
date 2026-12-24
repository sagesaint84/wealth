from __future__ import annotations

from copy import deepcopy
from datetime import date
from typing import Any

def _accuracy_summary(
    username: str | None, *, as_of: date, owner: str
) -> dict[str, Any]:
    if not username:
        return {"status": "unavailable", "reason": "username_unavailable", "historical_point_in_time_only": True}
    try:
        from app.services.dividend_forecast_snapshots import (
            evaluate_dividend_forecast_snapshot,
            list_dividend_forecast_snapshots,
        )
        from app.services.dividend_records import read_dividend_records

        snapshots = [
            item
            for item in list_dividend_forecast_snapshots(username)
            if isinstance(item, dict) and str(item.get("owner") or "모두") == owner
        ]
        actual_records = read_dividend_records(username)
    except Exception:
        return {"status": "unavailable", "reason": "accuracy_storage_unavailable", "historical_point_in_time_only": True}
    snapshots.sort(
        key=lambda item: (str(item.get("as_of_date") or ""), str(item.get("captured_at") or "")),
        reverse=True,
    )
    if not snapshots:
        return {"status": "accumulating", "reason": "snapshot_not_available", "snapshot_count": 0, "scope_owner": owner, "historical_point_in_time_only": True}

    fallback: dict[str, Any] | None = None
    for snapshot in snapshots:
        try:
            evaluated = evaluate_dividend_forecast_snapshot(
                snapshot, actual_records, through_date=as_of.isoformat()
            )
        except Exception:
            continue
        fallback = fallback or evaluated
        if evaluated.get("status") == "ok" and evaluated.get("evaluated_months"):
            months = list(evaluated.get("evaluated_months") or [])
            return {
                "status": "ready",
                "scope_owner": owner,
                "snapshot_count": len(snapshots),
                "snapshot_id": evaluated.get("snapshot_id"),
                "snapshot_as_of_date": evaluated.get("snapshot_as_of_date"),
                "through_date": evaluated.get("through_date"),
                "evaluated_months": months,
                "evaluated_month_count": len(months),
                "amount_accuracy_complete": evaluated.get("amount_accuracy_complete") is True,
                "mae_krw": evaluated.get("mae_krw"),
                "wape_percent": evaluated.get("wape_percent"),
                "absolute_error_krw": evaluated.get("absolute_error_krw"),
                "predicted_remaining_krw": evaluated.get("predicted_remaining_krw"),
                "actual_comparable_gross_krw": evaluated.get("actual_comparable_gross_krw"),
                "gross_comparable_record_count": evaluated.get("gross_comparable_record_count"),
                "cash_only_record_count": evaluated.get("cash_only_record_count"),
                "forecast_attribution_complete": evaluated.get("forecast_attribution_complete"),
                "official_event_identity_match_count": evaluated.get("official_event_identity_match_count"),
                "source_metrics": deepcopy(evaluated.get("source_metrics") or {}),
                "historical_point_in_time_only": True,
                "current_month_excluded": True,
            }
    return {
        "status": "accumulating",
        "reason": str((fallback or {}).get("status") or "evaluation_horizon_unavailable"),
        "scope_owner": owner,
        "snapshot_count": len(snapshots),
        "latest_snapshot_as_of_date": snapshots[0].get("as_of_date"),
        "evaluated_months": list((fallback or {}).get("evaluated_months") or []),
        "historical_point_in_time_only": True,
        "current_month_excluded": True,
    }
