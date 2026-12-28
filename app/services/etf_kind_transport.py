"""HTTP access to KIND ETF filings and their distribution documents."""
from __future__ import annotations

from datetime import date, timedelta
from typing import Any

import httpx

from app.services.dividend_disclosure_cache import FULL_LOOKBACK_DAYS
from app.services.etf_kind_parsing import (
    KIND_BASE_URL, KIND_VIEWER_URL, parse_kind_etf_search_results,
    extract_external_document_paths, extract_kind_viewer_document_number,
    extract_kind_setpath_document_paths, parse_kind_distribution_document,
)

KIND_ETF_SEARCH_PAGE = (
    KIND_BASE_URL
    + "/disclosure/disclosurebystocktype.do?method=searchDisclosureByStockTypeEtf"
)
KIND_ETF_SEARCH_URL = KIND_BASE_URL + "/disclosure/disclosurebystocktype.do"
KIND_MAX_FILINGS_PER_ETF = 15


_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 Chrome/122 Safari/537.36 Wealth/1.3"
    ),
    "Accept-Language": "ko-KR,ko;q=0.9",
}


async def _search_filings(
    client: httpx.AsyncClient,
    code: str,
    *,
    as_of: date,
    since: date | None = None,
    lookback_days: int = FULL_LOOKBACK_DAYS,
) -> list[dict[str, Any]]:
    response = await client.post(
        KIND_ETF_SEARCH_URL,
        data={
            "method": "searchDisclosureByStockTypeEtfSub",
            "forward": "disclosurebystocktype_etf_sub",
            "currentPageSize": "100",
            "pageIndex": "1",
            "orderMode": "",
            "orderStat": "",
            "etfIsuSrtCd": f"A{code}",
            "reportCd": "",
            "reportTmp": "",
            "etfIsuSrtNm": "",
            "reportNm": "ETF이익금분배신고",
            "fromDate": (since or (as_of - timedelta(days=lookback_days))).isoformat(),
            "toDate": as_of.isoformat(),
        },
        headers={
            **_HEADERS,
            "Referer": KIND_ETF_SEARCH_PAGE,
            "X-Requested-With": "XMLHttpRequest",
        },
        timeout=8.0,
    )
    response.raise_for_status()
    results = parse_kind_etf_search_results(response.text)
    return results if lookback_days > FULL_LOOKBACK_DAYS else results[:KIND_MAX_FILINGS_PER_ETF]


async def _events_from_receipt(
    client: httpx.AsyncClient,
    filing: dict[str, Any],
    *,
    target_code: str,
) -> list[dict[str, Any]]:
    receipt = str(filing.get("receipt_no") or "").strip()
    if not receipt:
        return []
    viewer = await client.get(
        KIND_VIEWER_URL,
        params={"method": "search", "acptno": receipt},
        headers={**_HEADERS, "Referer": KIND_ETF_SEARCH_PAGE},
        timeout=8.0,
    )
    viewer.raise_for_status()
    paths = extract_external_document_paths(viewer.text)
    if not paths:
        document_number = extract_kind_viewer_document_number(viewer.text)
        if document_number:
            document_viewer = await client.get(
                KIND_VIEWER_URL,
                params={"method": "searchContents", "docNo": document_number, "acptNo": receipt},
                headers={**_HEADERS, "Referer": str(filing.get("viewer_url") or KIND_ETF_SEARCH_PAGE)},
                timeout=8.0,
            )
            document_viewer.raise_for_status()
            paths = extract_kind_setpath_document_paths(document_viewer.text)
    for path in paths[:6]:
        response = await client.get(
            KIND_BASE_URL + path,
            headers={**_HEADERS, "Referer": str(filing.get("viewer_url") or KIND_ETF_SEARCH_PAGE)},
            timeout=8.0,
        )
        response.raise_for_status()
        parsed = parse_kind_distribution_document(
            response.text,
            target_short_code=target_code,
        )
        if parsed:
            for event in parsed:
                event.update(
                    {
                        "receipt_no": receipt,
                        "filing_datetime": filing.get("filing_datetime"),
                        "viewer_url": filing.get("viewer_url"),
                        "document_url": KIND_BASE_URL + path,
                    }
                )
            return parsed
    return []
