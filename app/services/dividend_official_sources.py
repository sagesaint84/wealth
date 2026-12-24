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

from app.services.dividend_disclosure_diagnostics import source_failure
from app.services.network_policy import external_network_allowed
from app.services.dividend_disclosure_cache import FULL_LOOKBACK_DAYS
from app.services.dividend_confirmed_disclosures import (
    COMPONENT_PARSER_VERSION, PARSER_VERSION, parse_dividend_decision_document,
    parse_dividend_payment_components,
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
OPENDART_LIST_URL = "https://opendart.fss.or.kr/api/list.json"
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


class _DecisionLookupError(ValueError):
    """Safe lookup metadata, never the remote response or credentials."""

    def __init__(self, reason: str, api_status: str | None = None, *, request_failed: bool = False):
        super().__init__(reason)
        self.reason = reason
        self.api_status = api_status
        self.request_failed = request_failed


async def _fetch_recent_decision(
    client: httpx.AsyncClient,
    api_key: str,
    corp_code: str,
    *,
    as_of: date,
    since: date | None = None,
    lookback_days: int = FULL_LOOKBACK_DAYS,
) -> dict[str, Any] | None:
    begin = since or (as_of - timedelta(days=lookback_days))
    response = await client.get(
        OPENDART_LIST_URL,
        params={
            "crtfc_key": api_key,
            "corp_code": corp_code,
            "bgn_de": begin.strftime("%Y%m%d"),
            "end_de": as_of.strftime("%Y%m%d"),
            "page_count": "100",
            "sort": "date",
            "sort_mth": "desc",
        },
        timeout=7.0,
    )
    response.raise_for_status()
    try:
        payload = response.json()
    except ValueError:
        raise _DecisionLookupError('invalid_response', request_failed=True) from None
    if not isinstance(payload, dict):
        raise _DecisionLookupError('invalid_response', request_failed=True)
    status = payload.get("status")
    if not isinstance(status, str) or len(status) != 3 or not status.isascii() or not status.isdigit():
        raise _DecisionLookupError('invalid_response')
    if status == "013":
        return None
    if status != "000":
        raise _DecisionLookupError('source_unavailable', status)
    if not isinstance(payload.get("list"), list) or any(not isinstance(row, dict) for row in payload['list']):
        raise _DecisionLookupError('invalid_response')
    if lookback_days > FULL_LOOKBACK_DAYS and since is None:
        # Full scans must include later pages before resolving corrections or
        # selecting decisions. A failed page leaves the scan unconfirmed.
        try:
            page_count = int(payload.get("total_page") or 1)
        except (TypeError, ValueError):
            raise _DecisionLookupError('invalid_response') from None
        for page in range(2, page_count + 1):
            next_response = await client.get(OPENDART_LIST_URL, params={
                "crtfc_key": api_key, "corp_code": corp_code,
                "bgn_de": begin.strftime("%Y%m%d"), "end_de": as_of.strftime("%Y%m%d"),
                "page_count": "100", "page_no": str(page), "sort": "date", "sort_mth": "desc",
            }, timeout=7.0)
            next_response.raise_for_status()
            try:
                next_payload = next_response.json()
            except ValueError:
                raise _DecisionLookupError('invalid_response') from None
            if not isinstance(next_payload, dict) or next_payload.get('status') != '000' or not isinstance(next_payload.get('list'), list) or any(not isinstance(row, dict) for row in next_payload['list']):
                raise _DecisionLookupError('incomplete_page')
            payload['list'].extend(next_payload['list'])
    selected = _latest_dividend_decision(payload.get("list"))
    if selected is not None:
        # Supplemental metadata only. Keep the legacy selection and HTTP query.
        selected["capital_dividend_revision"] = _capital_revision_context(payload.get("list"), selected, lookback_days=lookback_days)
        if lookback_days > FULL_LOOKBACK_DAYS and since is None:
            rows = payload["list"]
            # Older decisions may still have a future payment date. Unresolved
            # corrections or withdrawals make historical selection ambiguous.
            ambiguous = any(("정" in str(r.get("rm") or "") or "철" in str(r.get("rm") or "")
                or any(word in str(r.get("report_nm") or "") for word in ("정정", "철회")))
                for r in rows if "배당" in str(r.get("report_nm") or "")
                and "결정" in str(r.get("report_nm") or ""))
            if not ambiguous:
                candidates = {}
                for raw in rows:
                    candidate = _latest_dividend_decision([raw])
                    if candidate and candidate["receipt_no"] != selected["receipt_no"]:
                        candidates[candidate["receipt_no"]] = candidate
                selected["older_decision_candidates"] = sorted(candidates.values(),
                    key=lambda r: (r["receipt_date"], r["receipt_no"]), reverse=True)
                candidate_count = len(candidates)
            else:
                candidate_count = None
            selected["scan_diagnostics"] = {
                "list_rows": len(rows), "total_count": payload.get("total_count"),
                "older_candidate_count": candidate_count,
                "older_search_blocked": "correction_or_withdrawal" if ambiguous else None,
                "scope": "all_pages",
            }
    return selected


def _capital_revision_context(rows: object, selected: dict[str, Any], *, lookback_days: int = FULL_LOOKBACK_DAYS) -> dict[str, Any]:
    """Inspect this limited list page without inventing correction relationships.

    OpenDART list.json documents rm='정' (later correction) and rm='철'
    (withdrawn). Neither a title marker nor receipt ordering proves a linkage.
    """
    selected_rows = [row for row in rows if isinstance(row, dict)
        and str(row.get('rcept_no') or '').strip() == selected['receipt_no']] if isinstance(rows, list) else []
    remarks = ''.join(dict.fromkeys(''.join(str(row.get('rm') or '') for row in selected_rows)))
    withdrawal = any(isinstance(row, dict) and '배당' in str(row.get('report_nm') or '')
        and ('철' in str(row.get('rm') or '') or '철회' in str(row.get('report_nm') or ''))
        for row in rows) if isinstance(rows, list) else False
    identities = {(str(row.get('report_nm') or '').strip(), str(row.get('rcept_dt') or '').strip())
        for row in selected_rows}
    return {
        'status': 'not_resolved', 'original_receipt_no': None, 'supersedes_receipt_no': None,
        'selected_remarks': remarks,
        'title_has_correction_marker': '정정' in str(selected.get('report_name') or ''),
        'later_correction_indicated': '정' in remarks,
        'withdrawal_in_search_results': withdrawal,
        'selected_metadata_conflict': len(identities) > 1,
        'search_scope': f'{lookback_days}_days_' + ('all_pages' if lookback_days > FULL_LOOKBACK_DAYS else 'first_page_100'),
    }


def _capital_evidence(
    document_text: str | None, decision: dict[str, Any] | None, *, as_of: date,
    revision_context: dict[str, Any] | None = None, unavailable_reason: str | None = None,
) -> dict[str, Any]:
    """Read-only metadata; never feed these amounts into forecast/tax fields."""
    decision = decision or {}
    revision = revision_context or _capital_revision_context([], {
        'receipt_no': str(decision.get('receipt_no') or ''),
        'report_name': str(decision.get('report_name') or ''),
    })
    evidence = {
        'source': 'opendart_dividend_decision',
        **{key: str(decision.get(key) or '') for key in ('receipt_no', 'receipt_date', 'report_name', 'viewer_url')},
        'parser_version': COMPONENT_PARSER_VERSION, 'as_of_date': as_of.isoformat(),
        'share_class': 'ordinary', 'status': 'unavailable',
        'reason': unavailable_reason, 'payment_components': None,
        'reserve_evidence_status': 'not_confirmed', 'payment_event_status': 'not_resolved',
        'correction_relationship': revision,
        'tax_assessment': {'status': 'not_assessed', 'excluded_income_amount_krw': None,
                           'withholding_adjustment_krw': None},
        # Keep exact quote offsets. A future UI must use textContent or escaping.
        'evidence_text_format': 'plain_text', 'requires_html_escape': True,
    }
    if unavailable_reason:
        return evidence
    if not document_text or not document_text.strip():
        evidence['reason'] = 'empty_document' if document_text is not None else 'decision_not_found'
        return evidence
    try:
        parsed = parse_dividend_payment_components(document_text,
            report_name=evidence['report_name'], share_class='ordinary')
        components = parsed['payment_components']
        evidence.update(status='available', reason=None, payment_components=components)
        evidence['reserve_evidence_status'] = 'disclosed' if components['reserve_description'] else 'not_confirmed'
        evidence['payment_event_status'] = ('single_event_scoped'
            if components['amount_status'] in {'verified', 'partial'} else 'not_resolved')
        if any(revision[key] for key in ('later_correction_indicated',
                'withdrawal_in_search_results', 'selected_metadata_conflict')):
            # Evidence blocked by this page is not a corrected/withdrawn event map.
            # Leave the legacy cash parser completely untouched.
            evidence.update(status='unverified', reason='revision_uncertainty',
                payment_event_status='not_resolved', reserve_evidence_status='not_confirmed')
            components.update(amount_status='unverified', reconciliation_status='not_evaluated',
                reserve_description=None, **{key: None for key in ('total_cash_dps_krw',
                    'disclosed_regular_dps_krw', 'disclosed_capital_reduction_dps_krw', 'unclassified_dps_krw')})
    except Exception:
        # Do not log disclosure text, credentials, or exception payloads.
        evidence.update(status='unavailable', reason='component_parse_failed', payment_components=None)
    return evidence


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
        "kind_reference_url": KIND_DIVIDEND_INFO_URL,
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
                            and future_timing):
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






def _attach_portfolio_after_tax(
    summary: dict[str, Any], holdings: list[dict[str, Any]]
) -> None:
    """Attach C-5 derived data without risking the base dividend forecast."""
    try:
        from app.services.portfolio_dividend_after_tax import (
            build_portfolio_after_tax_dividend_summary,
        )

        summary["portfolio_after_tax"] = build_portfolio_after_tax_dividend_summary(
            holdings, summary
        )
    except Exception:
        summary["portfolio_after_tax"] = {
            "calculation_status": "unavailable",
            "reason": "portfolio_after_tax_calculation_failed",
            "screening_only": True,
            "legal_tax_determination": False,
            "instruments": [],
        }


def _attach_dividend_intelligence(
    summary: dict[str, Any],
    holdings: list[dict[str, Any]],
    *,
    username: str | None,
    as_of: date,
) -> None:
    """Attach Phase 10.5D derived data without changing forecast/tax contracts."""
    try:
        from app.services.dividend_intelligence import build_dividend_intelligence_summary

        summary["dividend_intelligence"] = build_dividend_intelligence_summary(
            summary,
            holdings,
            username=username,
            as_of=as_of,
            owner="모두",
        )
    except Exception:
        summary["dividend_intelligence"] = {
            "schema_version": 1,
            "as_of_date": as_of.isoformat(),
            "owner": "모두",
            "unavailable": True,
            "reason": "dividend_intelligence_calculation_failed",
            "trust": {},
            "instruments": [],
            "accuracy": {
                "status": "unavailable",
                "reason": "dividend_intelligence_calculation_failed",
            },
            "contracts": {
                "canonical_gross_total_unchanged": True,
                "residual_assigned_to_instrument": False,
                "screening_only": True,
            },
        }


async def _attach_high_dividend_qualification(
    summary: dict[str, Any],
    holdings: list[dict[str, Any]],
    *,
    username: str | None,
    api_key: str | None,
    as_of: date,
    client: httpx.AsyncClient | None,
) -> None:
    """Attach Phase 10.5E official status without changing any tax calculation."""
    try:
        from app.services.high_dividend_qualification import (
            KIND_HIGH_DIVIDEND_URL,
            enrich_dividend_intelligence_with_high_dividend_qualification,
        )

        await enrich_dividend_intelligence_with_high_dividend_qualification(
            summary,
            holdings,
            username=username,
            api_key=api_key,
            as_of=as_of,
            client=client,
        )
    except Exception:
        intelligence = summary.get("dividend_intelligence")
        if not isinstance(intelligence, dict):
            return
        intelligence["high_dividend"] = {
            "schema_version": 1,
            "as_of_date": as_of.isoformat(),
            "source_status": "source_unavailable",
            "source": "official_valueup_disclosure",
            "source_label": "공식 기업가치 제고 계획 공시",
            "kind_reference_url": (
                KIND_HIGH_DIVIDEND_URL
                if "KIND_HIGH_DIVIDEND_URL" in locals()
                else "https://kind.krx.co.kr/valueup/dividend.do?method=valueupHighDividendMain"
            ),
            "company_self_determination": True,
            "wealth_inferred": False,
            "absence_means_unqualified": False,
            "tax_special_treatment_automatically_applied": False,
            "screening_only": True,
        }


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
            client=client,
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
            "kind_reference_url": KIND_DIVIDEND_INFO_URL,
            "opendart_reference_url": OPENDART_GUIDE_URL,
            "safe_fill_only": True,
        }

    if changed:
        _rebuild_summary_from_holdings(summary, holdings, fx_rate=fx_rate)
    _apply_confirmed_future_overrides(summary, holdings, fx_rate=fx_rate, as_of=day)
    try:
        from app.services.etf_kind_distributions import (
            enrich_dividend_summary_with_kind_etf_distributions,
        )

        summary = await enrich_dividend_summary_with_kind_etf_distributions(
            summary,
            holdings,
            as_of=day,
            fx_rate=fx_rate,
            client=client,
            username=username,
            force_refresh=force_refresh, full_scan=full_scan,
        )
    except Exception:
        policy = summary.setdefault("forecast_source_policy", {})
        policy["kind_etf_status"] = "kind_enrichment_failed"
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
        client=client,
    )
    return summary


__all__ = [
    "KIND_DIVIDEND_INFO_URL",
    "OPENDART_GUIDE_URL",
    "enrich_dividend_summary_with_official_sources",
    "get_official_dividend_evidence",
]
