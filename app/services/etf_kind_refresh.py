"""Refresh and reconcile user-scoped KIND ETF disclosure evidence."""
from __future__ import annotations

from app.services import dividend_disclosure_cache as cache
from app.services.etf_kind_parsing import _stock_code


async def load_kind_events(
    row, *, username, day, full_scan, force_refresh, scan_limit,
    access_denied, http, fetch_events,
):
    code = _stock_code(row.get("code"))
    entry = cache.load_entry(username, "kind", code)
    previous = entry.get("value") or {}
    fresh, since = (False, None) if full_scan else cache.refresh_window(entry, day, force_refresh=force_refresh)
    if fresh and isinstance(previous.get("events"), list):
        return previous
    async with scan_limit:
        if access_denied.is_set():
            result = {"status": "kind_unavailable", "events": [],
                      "failure_reasons": ["http_403"]}
        else:
            result = await fetch_events(
                code, as_of=day, client=http, since=since,
                force_refresh=force_refresh or full_scan, full_scan=full_scan)
            if result.get("search_access_denied"):
                # Avoid repeating denied requests across the remaining holdings.
                access_denied.set()
    if result.get("status") not in ("ok", "no_official_filing", "no_structured_distribution", "kind_partial"):
        return {**previous, "cache_stale": True, "refresh_status": result.get("status"),
                "failure_reasons": result.get("failure_reasons", [])} if previous else result
    partial = result.get("status") == "kind_partial"
    if since or previous.get("events"):
        merged = {}
        retained = [event for event in (previous.get("events") or [])
                    if since or partial or str(event.get("payment_date") or "") >= day.isoformat()]
        for event in [*retained, *(result.get("events") or [])]:
            identity = str(event.get("record_date") or event.get("receipt_no") or "")
            old = merged.get(identity, {})
            if identity and (str(event.get("filing_datetime") or ""), str(event.get("receipt_no") or "")) >= (str(old.get("filing_datetime") or ""), str(old.get("receipt_no") or "")):
                merged[identity] = event
        result = {**result, "events": list(merged.values())}
        if merged and not partial:
            result["status"] = "ok"
    if partial:
        return {**result, "cache_stale": bool(previous)}
    cache.save_entry(username, "kind", code, result, day, full_refresh=since is None)
    return result
