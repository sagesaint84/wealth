"""Official-source enrichment for domestic dividend forecasts.

The existing forecast engine remains the numeric fallback.  This module adds
OpenDART evidence without ever turning a report-title match into a confirmed
future dividend amount.

Policy:
- OpenDART periodic-report dividend data is official historical evidence.
- A recent dividend-decision filing is evidence that a decision exists, but the
  amount is *not* marked confirmed unless it is structurally verified.
- Historical official DPS may fill a missing domestic-stock estimate, but does
  not overwrite a non-zero Naver/Yahoo estimate.
- Missing API credentials, blocked network, or upstream errors must not make the
  existing dividend forecast unavailable.
"""

from __future__ import annotations

from datetime import date, datetime, timedelta, timezone
import io
import math
import time
from typing import Any, Iterable
import xml.etree.ElementTree as ET
import zipfile

import httpx

from app.services.dividend_official_attachments import (
    _attach_portfolio_after_tax, _attach_dividend_intelligence,
    _attach_high_dividend_qualification,
)
from app.services.dividend_disclosure_diagnostics import source_failure
from app.services.network_policy import external_network_allowed
from app.services.dividend_disclosure_cache import FULL_LOOKBACK_DAYS
from app.services.dividend_confirmed_disclosures import (
    PARSER_VERSION, parse_dividend_decision_document,
    parse_dividend_payment_components,
)
from app.services.dividend_capital_evidence import (
    _capital_revision_context, _capital_evidence as _build_capital_evidence,
)
from app.services.dividend_decision_lookup import (
    OPENDART_LIST_URL, _DecisionLookupError, _fetch_recent_decision,
)
from app.services.dividend_event_identity import build_dividend_event_identity
from app.services.ipo.dart_client import DartClient, extract_document_text_from_zip
from app.services.dividend_official_parsing import (
    DART_VIEWER_URL,
    _money,
    _stock_code,
    _is_domestic_stock_code,
    _parse_corp_code_xml,
    _parse_corp_code_zip,
    _normalize_label,
    _extract_ordinary_cash_dps,
    _latest_dividend_decision,
)
from app.services.dividend_official_projection import (
    _rebuild_summary_from_holdings,
    _apply_confirmed_future_overrides,
)

KST = timezone(timedelta(hours=9))

OPENDART_CORP_CODE_URL = "https://opendart.fss.or.kr/api/corpCode.xml"
OPENDART_DIVIDEND_URL = "https://opendart.fss.or.kr/api/alotMatter.json"
OPENDART_DOCUMENT_URL = "https://opendart.fss.or.kr/api/document.xml"
KIND_DIVIDEND_INFO_URL = (
    "https://kind.krx.co.kr/dividendsinfo/dividendinfo.do?method=searchDividendInfoMain"
)
OPENDART_GUIDE_URL = (
    "https://opendart.fss.or.kr/guide/detail.do?apiGrpCd=DS003&apiId=2019009"
)

_CORP_CODE_CACHE: dict[str, str] = {}
_CORP_CODE_CACHE_AT = 0.0
_CORP_CODE_CACHE_TTL_SECONDS = 24 * 60 * 60


def _now_kst() -> datetime:
    return datetime.now(KST)


async def _load_corp_codes(client: httpx.AsyncClient, api_key: str) -> dict[str, str]:
    global _CORP_CODE_CACHE, _CORP_CODE_CACHE_AT
    now = time.monotonic()
    if _CORP_CODE_CACHE and now - _CORP_CODE_CACHE_AT < _CORP_CODE_CACHE_TTL_SECONDS:
        return dict(_CORP_CODE_CACHE)
    response = await client.get(
        OPENDART_CORP_CODE_URL,
        params={"crtfc_key": api_key},
        timeout=10.0,
    )
    response.raise_for_status()
    mapping = _parse_corp_code_zip(response.content)
    if mapping:
        _CORP_CODE_CACHE = dict(mapping)
        _CORP_CODE_CACHE_AT = now
    return mapping


async def _fetch_periodic_dividend(
    client: httpx.AsyncClient,
    api_key: str,
    corp_code: str,
    business_year: int,
) -> dict[str, Any]:
    response = await client.get(
        OPENDART_DIVIDEND_URL,
        params={
            "crtfc_key": api_key,
            "corp_code": corp_code,
            "bsns_year": str(business_year),
            "reprt_code": "11011",
        },
        timeout=7.0,
    )
    response.raise_for_status()
    payload = response.json()
    status = str(payload.get("status") or "")
    if status not in {"", "000"}:
        return {"available": False, "status": status, "business_year": business_year}
    dps = _extract_ordinary_cash_dps(payload.get("list"))
    return {
        "available": dps is not None,
        "ordinary_cash_dps_krw": dps,
        "business_year": business_year,
        "report_code": "11011",
        "source_url": OPENDART_GUIDE_URL,
    }


def _capital_evidence(
    document_text: str | None, decision: dict[str, Any] | None, *, as_of: date,
    revision_context: dict[str, Any] | None = None, unavailable_reason: str | None = None,
) -> dict[str, Any]:
    return _build_capital_evidence(document_text, decision, as_of=as_of,
        revision_context=revision_context, unavailable_reason=unavailable_reason,
        parse_components=parse_dividend_payment_components)


def _unavailable_structured_decision(decision: dict[str, Any], reason: str) -> dict[str, Any]:
    return {**decision, 'structured_verification': False, 'confirmed_amount': False,
        'confirmed_payment_date': False, 'ordinary_cash_dps_krw': None,
        'record_date': None, 'payment_date': None, 'future_payment': None, 'reason': reason}


async def _fetch_structured_decision(
    client: httpx.AsyncClient,
    api_key: str,
    decision: dict[str, Any],
    *,
    as_of: date,
    revision_context: dict[str, Any] | None = None,
) -> dict[str, Any] | None:
    receipt_no = str(decision.get("receipt_no") or "").strip()
    if not receipt_no:
        return None
    response = await client.get(
        OPENDART_DOCUMENT_URL,
        params={"crtfc_key": api_key, "rcept_no": receipt_no},
        timeout=10.0,
    )
    response.raise_for_status()
    try:
        document_text = extract_document_text_from_zip(response.content)
    except Exception:
        structured = _unavailable_structured_decision(decision, 'document_extract_failed')
        structured['capital_dividend_evidence'] = _capital_evidence(None, decision,
            as_of=as_of, revision_context=revision_context, unavailable_reason='document_extract_failed')
        return structured
    try:
        structured = parse_dividend_decision_document(
            document_text,
            report_name=str(decision.get("report_name") or ""),
            receipt_no=receipt_no,
            receipt_date=str(decision.get("receipt_date") or ""),
            viewer_url=str(decision.get("viewer_url") or ""),
            as_of=as_of,
        )
    except Exception:
        structured = _unavailable_structured_decision(decision, 'legacy_parse_failed')
    structured['capital_dividend_evidence'] = _capital_evidence(
        document_text, decision, as_of=as_of, revision_context=revision_context)
    return structured


async def get_official_dividend_evidence(
    holdings: Iterable[dict[str, Any]],
    *,
    username: str | None = None,
    api_key: str | None = None,
    as_of: date | datetime | None = None,
    client: httpx.AsyncClient | None = None,
    force_refresh: bool = False,
    full_scan: bool = False,
    include_past_payments: bool = False,
) -> dict[str, Any]:
    """Return official evidence keyed by domestic stock code.

    The function intentionally degrades to metadata instead of raising when
    OpenDART is not configured or unavailable.
    """
    network_allowed = external_network_allowed()
    if api_key is not None:
        key = api_key.strip()
        credential_source = "explicit" if key else "unconfigured"
    else:
        dart_client = DartClient(username=username)
        key = dart_client.api_key
        credential_source = dart_client.credential_source
    day = as_of.date() if isinstance(as_of, datetime) else (as_of or _now_kst().date())

    domestic_codes = sorted(
        {
            _stock_code(item.get("code"))
            for item in holdings
            if isinstance(item, dict)
            and _is_domestic_stock_code(
                _stock_code(item.get("code")), str(item.get("currency") or "KRW")
            )
        }
    )
    policy = {
        "network_allowed": network_allowed,
        "opendart_configured": bool(key),
        "opendart_credential_source": credential_source,
        "opendart_guide_url": OPENDART_GUIDE_URL,
        "confirmed_amount_requires_structured_verification": True,
        "confirmed_numeric_override_requires_safe_payment_month": True,
        "opendart_document_url": OPENDART_DOCUMENT_URL,
        "priority": [
            "official_confirmed_disclosure",
            "official_periodic_report_history",
            "legacy_naver_or_yahoo_fallback",
        ],
    }
    if not domestic_codes:
        return {"status": "no_domestic_holdings", "evidence": {}, "policy": policy}
    if not network_allowed:
        return {"status": "network_disabled", "evidence": {}, "policy": policy}
    if not key:
        return {"status": "missing_api_key", "evidence": {}, "policy": policy}

    should_close = client is None
    http = client or httpx.AsyncClient()
    evidence: dict[str, Any] = {}
    try:
        mapping = await _load_corp_codes(http, key)
        business_year = day.year - 1
        for code in domestic_codes:
            corp_code = mapping.get(code)
            if not corp_code:
                evidence[code] = {
                    "official_data_available": False,
                    "reason": "corp_code_not_found",
                }
                continue
            from app.services import dividend_disclosure_cache as cache
            entry = cache.load_entry(username, "opendart", code)
            previous = entry.get("value", {})
            if not isinstance(previous, dict) or previous.get("corp_code") != corp_code:
                entry, previous = {}, {}
            fresh, since = (False, None) if full_scan else cache.refresh_window(entry, day, force_refresh=force_refresh)
            if fresh and previous.get("historical", {}).get("business_year") == business_year:
                evidence[code] = previous
                continue
            try:
                old_periodic = previous.get("historical") or {}
                periodic_error = None
                try:
                    periodic = (old_periodic if since and old_periodic.get("business_year") == business_year
                        else await _fetch_periodic_dividend(http, key, corp_code, business_year))
                except Exception as exc:
                    periodic_error = source_failure(exc)
                    periodic = old_periodic or {"available": False, "business_year": business_year,
                                                "status": "source_failure"}
                lookup_error = None
                try:
                    if full_scan:
                        recent = await _fetch_recent_decision(http, key, corp_code, as_of=day, lookback_days=370)
                    elif since:
                        recent = await _fetch_recent_decision(http, key, corp_code, as_of=day, since=since)
                    else:
                        recent = await _fetch_recent_decision(http, key, corp_code, as_of=day)
                    old_payment = (previous.get("structured_decision_disclosure") or {}).get("payment_date")
                    extra_payments = [d.get("payment_date") for d in previous.get("additional_structured_decisions", [])
                                      if isinstance(d, dict)]
                    extra_payments += [(d.get("payment_window") or {}).get("end")
                        for d in previous.get("additional_structured_decisions", []) if isinstance(d, dict)]
                    extra_payments.append(((previous.get("structured_decision_disclosure") or {}).get("payment_window") or {}).get("end"))
                    if not recent and (since or (isinstance(old_payment, str) and old_payment >= day.isoformat())
                                       or any(isinstance(p, str) and p >= day.isoformat() for p in extra_payments)):
                        recent = previous.get("recent_decision_disclosure")
                    elif since and recent and previous.get("recent_decision_disclosure"):
                        old_recent = previous["recent_decision_disclosure"]
                        if (old_recent.get("receipt_date", ""), old_recent.get("receipt_no", "")) > (recent.get("receipt_date", ""), recent.get("receipt_no", "")):
                            recent = old_recent
                except _DecisionLookupError as exc:
                    if exc.request_failed:
                        # Keep the legacy transport/JSON failure fallback.
                        raise
                    recent = None
                    lookup_error = exc
                if lookup_error and previous:
                    evidence[code] = {**previous, "cache_stale": True, "refresh_error": lookup_error.reason}
                    continue
                structured = None
                scan_diagnostics = recent.pop("scan_diagnostics", {}) if recent else {}
                if full_scan and not recent:
                    scan_diagnostics = {"status": "lookup_failed" if lookup_error else "no_matching_decision",
                                        "scope": "all_pages"}
                older_candidates = recent.pop("older_decision_candidates", []) if recent else []
                revision = recent.pop('capital_dividend_revision', None) if recent else None
                capital = _capital_evidence(None, recent, as_of=day,
                    unavailable_reason=lookup_error.reason if lookup_error else None)
                if lookup_error and lookup_error.api_status is not None:
                    capital['api_status'] = lookup_error.api_status
                if recent:
                    try:
                        old_recent = previous.get("recent_decision_disclosure") or {}
                        old_structured = previous.get("structured_decision_disclosure")
                        if (recent.get("receipt_no") == old_recent.get("receipt_no")
                                and isinstance(old_structured, dict)
                                and old_structured.get("parser_version") == PARSER_VERSION):
                            structured = dict(old_structured)
                        else:
                            structured = await _fetch_structured_decision(http, key, recent,
                                as_of=day, revision_context=revision)
                        if isinstance(structured, dict):
                            capital = structured.pop('capital_dividend_evidence', capital)
                    except Exception:
                        capital = _capital_evidence(None, recent, as_of=day,
                            revision_context=revision, unavailable_reason='document_request_failed')
                        structured = _unavailable_structured_decision(recent, 'document_parse_failed')
                evidence[code] = {
                    "official_data_available": bool(periodic.get("available") or recent),
                    "corp_code": corp_code,
                    "historical": periodic,
                    "recent_decision_disclosure": recent,
                    "structured_decision_disclosure": structured,
                    "capital_dividend_evidence": capital,
                }
                additional = []
                extra_failed = False
                latest_record = (structured or {}).get("record_date")
                # An unverified latest document cannot contribute a confirmed
                # event. Older independently verified events may still qualify.
                review_older = bool(latest_record or not (structured or {}).get("confirmed_amount"))
                excluded = {}
                if full_scan:
                    scan_diagnostics["latest_parse_reason"] = (structured or {}).get("reason")
                    scan_diagnostics["latest_record_date_found"] = bool(latest_record)
                    scan_diagnostics["candidates_to_review"] = len(older_candidates)
                    if older_candidates and not review_older:
                        excluded["latest_record_date_missing"] = len(older_candidates)
                seen_records = {latest_record} if latest_record else set()
                for candidate in older_candidates if review_older else []:
                    try:
                        parsed = await _fetch_structured_decision(http, key, candidate, as_of=day)
                        if not isinstance(parsed, dict):
                            continue
                        parsed.pop("capital_dividend_evidence", None)
                        record = parsed.get("record_date")
                        payment = parsed.get("payment_date")
                        window_end = (parsed.get("payment_window") or {}).get("end")
                        future_timing = (parsed.get("confirmed_payment_date") is True
                            and isinstance(payment, str) and payment >= day.isoformat()) or (
                            isinstance(window_end, str) and window_end >= day.isoformat())
                        if (parsed.get("structured_verification") is True
                            and parsed.get("confirmed_amount") is True
                            and record and record not in seen_records
                            and (future_timing or (include_past_payments and isinstance(payment, str)
                                 and payment.startswith(str(day.year)) and payment <= day.isoformat()))):
                            seen_records.add(record)
                            additional.append(parsed)
                        else:
                            reason = ("unverified_document" if not parsed.get("structured_verification")
                                else "amount_unconfirmed" if not parsed.get("confirmed_amount")
                                else "payment_date_unconfirmed" if not parsed.get("confirmed_payment_date") and not window_end
                                else "record_date_missing" if not record
                                else "duplicate_record_date" if record in seen_records
                                else "payment_not_future")
                            excluded[reason] = excluded.get(reason, 0) + 1
                    except Exception:
                        extra_failed = True
                        excluded["document_request_failed"] = excluded.get("document_request_failed", 0) + 1
                if full_scan:
                    scan_diagnostics["accepted_older_count"] = len(additional)
                    scan_diagnostics["excluded_older_reasons"] = excluded
                    evidence[code]["scan_diagnostics"] = scan_diagnostics
                if additional:
                    evidence[code]["additional_structured_decisions"] = additional
                elif since and recent and recent.get("receipt_no") == (previous.get("recent_decision_disclosure") or {}).get("receipt_no"):
                    evidence[code]["additional_structured_decisions"] = [
                        d for d in previous.get("additional_structured_decisions", [])
                        if isinstance(d, dict) and max(str(d.get("payment_date") or ""),
                            str((d.get("payment_window") or {}).get("end") or "")) >= day.isoformat()
                    ]
                if periodic_error:
                    evidence[code]["failure_reason"] = periodic_error
                elif lookup_error:
                    status = lookup_error.api_status
                    evidence[code]["failure_reason"] = (
                        f"dart_{status}" if status and status.isascii() and status.isdigit()
                        else "response_error"
                    )
                if not extra_failed and not periodic_error and lookup_error is None and periodic.get("status", "000") in ("000", "013", "") and (not recent or (isinstance(structured, dict) and structured.get("reason") not in ("document_parse_failed", "document_request_failed"))):
                    cache.save_entry(username, "opendart", code, evidence[code], day, full_refresh=since is None)
            except Exception as exc:
                if previous:
                    evidence[code] = {**previous, "cache_stale": True, "refresh_error": "opendart_request_failed",
                                      "failure_reason": source_failure(exc)}
                    continue
                evidence[code] = {
                    "official_data_available": False,
                    "corp_code": corp_code,
                    "reason": "opendart_request_failed",
                    "failure_reason": source_failure(exc),
                    "capital_dividend_evidence": _capital_evidence(None, None,
                        as_of=day, unavailable_reason=(exc.reason if isinstance(exc, _DecisionLookupError)
                            else 'source_request_failed')),
                }
        return {"status": "ok", "evidence": evidence, "policy": policy}
    except Exception as exc:
        return {"status": "opendart_unavailable", "evidence": {}, "policy": {**policy, "failure_reason": source_failure(exc)}}
    finally:
        if should_close:
            await http.aclose()


async def enrich_dividend_summary_with_official_sources(
    summary: dict[str, Any],
    holdings: list[dict[str, Any]],
    *,
    username: str | None = None,
    fx_rate: float = 1385.0,
    api_key: str | None = None,
    as_of: date | datetime | None = None,
    client: httpx.AsyncClient | None = None,
    force_refresh: bool = False,
    full_scan: bool = False,
) -> dict[str, Any]:
    """Attach official evidence and fill only missing domestic DPS estimates."""
    if not isinstance(summary, dict):
        return summary
    evidence_result = await get_official_dividend_evidence(
        holdings,
        username=username,
        api_key=api_key,
        as_of=as_of,
        client=client,
        force_refresh=force_refresh, full_scan=full_scan,
    )
    summary["forecast_source_policy"] = {
        **evidence_result.get("policy", {}),
        "status": evidence_result.get("status"),
    }
    evidence_map = evidence_result.get("evidence")
    if not isinstance(evidence_map, dict):
        evidence_map = {}
    summary["forecast_source_policy"]["opendart_failed_code_count"] = sum(
        1 for item in evidence_map.values()
        if isinstance(item, dict) and (item.get("reason") == "opendart_request_failed" or item.get("failure_reason"))
    )
    summary["forecast_source_policy"]["opendart_failure_reasons"] = sorted({
        item["failure_reason"] for item in evidence_map.values()
        if isinstance(item, dict) and item.get("failure_reason")
    })
    # A response-only sibling: forecast_source is persisted by snapshots. Do not
    # add raw source excerpts to that contract, monthly items, or financial data.
    summary['capital_dividend_evidence'] = {
        code: item['capital_dividend_evidence'] for code, item in evidence_map.items()
        if isinstance(item, dict) and isinstance(item.get('capital_dividend_evidence'), dict)
    }
    day = as_of.date() if isinstance(as_of, datetime) else (as_of or _now_kst().date())

    rows = summary.get("holding_dividends")
    if not isinstance(rows, list):
        _attach_portfolio_after_tax(summary, holdings)
        _attach_dividend_intelligence(
            summary, holdings, username=username, as_of=day
        )
        await _attach_high_dividend_qualification(
            summary,
            holdings,
            username=username,
            api_key=api_key,
            as_of=day,
            client=client, force_refresh=force_refresh,
        )
        return summary

    changed = False
    for row in rows:
        if not isinstance(row, dict):
            continue
        code = _stock_code(row.get("code"))
        currency = str(row.get("currency") or "KRW").upper()
        if not _is_domestic_stock_code(code, currency):
            row["forecast_source"] = {
                "numeric_source": "yahoo_history" if currency == "USD" else "legacy_fallback",
                "official_data_available": False,
                "confirmed_amount": False,
            }
            continue

        evidence = evidence_map.get(code) if isinstance(evidence_map.get(code), dict) else {}
        historical = evidence.get("historical") if isinstance(evidence.get("historical"), dict) else {}
        structured = (
            evidence.get("structured_decision_disclosure")
            if isinstance(evidence.get("structured_decision_disclosure"), dict)
            else None
        )
        official_dps = _money(historical.get("ordinary_cash_dps_krw"))
        legacy_dps = _money(row.get("annual_div_per_share")) or 0.0
        numeric_source = "naver"
        if legacy_dps <= 0 and official_dps is not None and official_dps > 0:
            row["annual_div_per_share"] = official_dps
            numeric_source = "opendart_historical_fill"
            changed = True

        row["forecast_source"] = {
            "numeric_source": numeric_source,
            "official_data_available": bool(evidence.get("official_data_available")),
            "cache_stale": bool(evidence.get("cache_stale")),
            "official_historical_annual_div_per_share_krw": official_dps,
            "official_business_year": historical.get("business_year"),
            "recent_decision_disclosure": evidence.get("recent_decision_disclosure"),
            "structured_decision_disclosure": structured,
            "additional_structured_decisions": evidence.get("additional_structured_decisions") or [],
            "confirmed_amount": bool(structured and structured.get("confirmed_amount") is True),
            "confirmed_numeric_override": False,
            "opendart_reference_url": OPENDART_GUIDE_URL,
            "safe_fill_only": True,
        }

    if changed:
        _rebuild_summary_from_holdings(summary, holdings, fx_rate=fx_rate)
    _apply_confirmed_future_overrides(summary, holdings, fx_rate=fx_rate, as_of=day)
    from app.services.dividend_history_projection import apply_history_projections
    await apply_history_projections(summary, as_of=day, fx_rate=fx_rate, client=client)
    from app.services.dividend_stock_rights import enrich_stock_rights_context
    await enrich_stock_rights_context(summary, username=username, as_of=day, force_refresh=force_refresh)
    _attach_portfolio_after_tax(summary, holdings)
    _attach_dividend_intelligence(summary, holdings, username=username, as_of=day)
    await _attach_high_dividend_qualification(
        summary,
        holdings,
        username=username,
        api_key=api_key,
        as_of=day,
        client=client, force_refresh=force_refresh,
    )
    return summary


__all__ = [
    "KIND_DIVIDEND_INFO_URL",
    "OPENDART_GUIDE_URL",
    "enrich_dividend_summary_with_official_sources",
    "get_official_dividend_evidence",
]
