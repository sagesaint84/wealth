"""OpenDART dividend decision list lookup and scan diagnostics."""

from datetime import date, timedelta
from typing import Any

import httpx

from app.services.dividend_capital_evidence import _capital_revision_context
from app.services.dividend_disclosure_cache import FULL_LOOKBACK_DAYS
from app.services.dividend_official_parsing import _latest_dividend_decision

OPENDART_LIST_URL = "https://opendart.fss.or.kr/api/list.json"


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
