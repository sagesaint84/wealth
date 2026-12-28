"""Coordinate KIND ETF filing searches and bounded document reads."""
from __future__ import annotations

import asyncio
from datetime import date

import httpx

from app.services.dividend_disclosure_diagnostics import source_failure
from app.services.etf_kind_selection import select_distribution_events


async def query_kind_filings(
    http: httpx.AsyncClient, code: str, *, day: date, since: date | None,
    full_scan: bool, search_filings, read_receipt,
) -> dict:
    if full_scan:
        filings = await search_filings(http, code, as_of=day, lookback_days=370)
    elif since:
        filings = await search_filings(http, code, as_of=day, since=since)
    else:
        filings = await search_filings(http, code, as_of=day)
    if not filings:
        return {"status": "no_official_filing", "events": [], "filing_count": 0}

    semaphore = asyncio.Semaphore(6)

    async def read_filing(filing):
        async with semaphore:
            return await read_receipt(http, filing, target_code=code)

    batches = await asyncio.gather(*(read_filing(filing) for filing in filings), return_exceptions=True)
    failures = [source_failure(batch) for batch in batches if isinstance(batch, Exception)]
    if len(failures) == len(batches):
        return {"status": "kind_unavailable", "events": [], "filing_count": len(filings),
                "failure_reasons": sorted(set(failures))}
    events = select_distribution_events(batches)
    payload = {"status": "ok" if events else "no_structured_distribution",
               "events": [dict(event) for event in events], "filing_count": len(filings)}
    if failures:
        payload.update(status="kind_partial", failure_reasons=sorted(set(failures)),
                       failed_filing_count=len(failures))
    return payload
