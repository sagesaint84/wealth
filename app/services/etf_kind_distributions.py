"""Official KIND distribution events for Korean-listed ETFs.

KIND publishes ``ETF이익금분배신고(분배금안내)(일괄공시)`` filings without a
separate API credential.  This module treats those filings as event-level
official evidence and overlays only structurally verified distribution events
onto the existing Naver-based annual forecast.

Safety policy:
- Only rows already identified as ETFs by the existing Naver integration are
  queried/enriched.
- A search-result title is not enough.  The official external document must
  contain the target ETF ISIN, record date, payment date, and per-unit amount.
- Existing heuristic schedule items are matched by the official record-date
  month first, then moved to the official payment month.  This avoids counting
  both the old heuristic month and the official payment event.
- If an existing positive forecast has no safely matchable schedule item, the
  official event is retained as evidence but is not added numerically.
- Network/parser failure preserves the legacy forecast.
"""

from __future__ import annotations

import asyncio
from datetime import date, datetime, timedelta, timezone
import time
from typing import Any

from app.services.dividend_disclosure_diagnostics import source_failure

import httpx

# Public parsing exports remain available through this compatibility entry point.
from app.services.etf_kind_parsing import (
    KIND_ETF_DISTRIBUTION_TITLE, _stock_code, short_code_from_isin,
    parse_kind_etf_search_results, extract_external_document_paths,
    extract_kind_viewer_document_number, extract_kind_setpath_document_paths,
    parse_kind_distribution_document,
)
from app.services.etf_kind_query import query_kind_filings
from app.services.etf_kind_refresh import load_kind_events
from app.services.etf_kind_summary import apply_kind_results
from app.services.etf_kind_event_cache import read_cached_events, write_cached_events
from app.services.etf_kind_schedule import _apply_kind_events_to_row
from app.services.network_policy import external_network_allowed

from app.services.etf_kind_transport import (
    KIND_ETF_SEARCH_PAGE, _search_filings, _events_from_receipt,
)

KST = timezone(timedelta(hours=9))
KIND_EVENT_CACHE_TTL_SECONDS = 30 * 60
_KIND_EVENT_CACHE: dict[tuple[str, int], tuple[float, dict[str, Any]]] = {}


def _now_kst() -> datetime:
    return datetime.now(KST)


async def fetch_kind_etf_distribution_events(
    code: str,
    *,
    as_of: date | datetime | None = None,
    client: httpx.AsyncClient | None = None,
    since: date | None = None,
    force_refresh: bool = False,
    full_scan: bool = False,
    use_pc_cache: bool = True,
) -> dict[str, Any]:
    """Fetch official KIND distribution events for one ETF."""
    clean_code = _stock_code(code)
    day = as_of.date() if isinstance(as_of, datetime) else (as_of or _now_kst().date())
    if len(clean_code) != 6:
        return {"status": "invalid_code", "events": []}
    from app.services.kind_pc_aux_cache import etf_events, remember_etf_code
    remember_etf_code(clean_code)
    pc_cached = etf_events(clean_code, day=day) if use_pc_cache else None
    if pc_cached is not None:
        return pc_cached
    if not external_network_allowed():
        return {"status": "network_disabled", "events": []}

    cache_key = (clean_code, day.year)
    cached_payload = read_cached_events(
        _KIND_EVENT_CACHE, cache_key, now=time.monotonic(),
        ttl=KIND_EVENT_CACHE_TTL_SECONDS,
        bypass=force_refresh or full_scan or since is not None,
    )
    if cached_payload is not None:
        return cached_payload

    own_client = client is None
    from app.services.kind_proxy import kind_proxy_options
    http = client or httpx.AsyncClient(**kind_proxy_options())
    try:
        payload = await query_kind_filings(
            http, clean_code, day=day, since=since, full_scan=full_scan,
            search_filings=_search_filings, read_receipt=_events_from_receipt,
        )
        if (since is None and not full_scan
                and payload.get("status") in ("ok", "no_official_filing", "no_structured_distribution")):
            write_cached_events(_KIND_EVENT_CACHE, cache_key, payload, now=time.monotonic())
        return {**payload, "events": [dict(event) for event in payload["events"]]}
    except Exception as exc:
        reason = source_failure(exc)
        return {"status": "kind_unavailable", "events": [], "failure_reasons": [reason],
                "search_access_denied": reason == "http_403"}
    finally:
        if own_client:
            await http.aclose()




async def enrich_dividend_summary_with_kind_etf_distributions(
    summary: dict[str, Any],
    holdings: list[dict[str, Any]],
    *,
    as_of: date | datetime | None = None,
    fx_rate: float = 1385.0,
    client: httpx.AsyncClient | None = None,
    username: str | None = None,
    force_refresh: bool = False,
    full_scan: bool = False,
) -> dict[str, Any]:
    """Overlay structurally verified KIND ETF distribution events."""
    if not isinstance(summary, dict):
        return summary
    day = as_of.date() if isinstance(as_of, datetime) else (as_of or _now_kst().date())
    policy = summary.setdefault("forecast_source_policy", {})
    policy.update(
        {
            "kind_etf_reference_url": KIND_ETF_SEARCH_PAGE,
            "kind_etf_requires_no_additional_credential": True,
            "kind_etf_structured_distribution_required": True,
        }
    )
    rows = summary.get("holding_dividends")
    if not isinstance(rows, list):
        policy["kind_etf_status"] = "no_holding_rows"
        return summary

    etf_rows = [
        row
        for row in rows
        if isinstance(row, dict)
        and row.get("is_etf") is True
        and str(row.get("currency") or "KRW").upper() == "KRW"
        and len(_stock_code(row.get("code"))) == 6
    ]
    if not etf_rows:
        policy["kind_etf_status"] = "no_domestic_etf"
        return summary
    from app.services.kind_pc_aux_cache import remember_etf_code
    for code in {_stock_code(row.get("code")) for row in etf_rows}:
        remember_etf_code(code)
    if not external_network_allowed():
        policy["kind_etf_status"] = "network_disabled"
        return summary

    own_client = client is None
    from app.services.kind_proxy import kind_proxy_options
    http = client or httpx.AsyncClient(**kind_proxy_options())
    try:
        scan_limit = asyncio.Semaphore(3)
        access_denied = asyncio.Event()

        results = await asyncio.gather(
            *(load_kind_events(
                row, username=username, day=day, full_scan=full_scan,
                force_refresh=force_refresh, scan_limit=scan_limit,
                access_denied=access_denied, http=http,
                fetch_events=fetch_kind_etf_distribution_events,
            ) for row in etf_rows),
            return_exceptions=True,
        )

        return apply_kind_results(
            summary, rows, etf_rows, results, holdings,
            day=day, fx_rate=fx_rate, policy=policy,
        )
    except Exception:
        policy["kind_etf_status"] = "kind_unavailable"
        return summary
    finally:
        if own_client:
            await http.aclose()


__all__ = [
    "KIND_ETF_DISTRIBUTION_TITLE",
    "KIND_ETF_SEARCH_PAGE",
    "enrich_dividend_summary_with_kind_etf_distributions",
    "extract_external_document_paths",
    "fetch_kind_etf_distribution_events",
    "parse_kind_distribution_document",
    "parse_kind_etf_search_results",
    "short_code_from_isin",
]
