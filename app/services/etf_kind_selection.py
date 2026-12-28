"""Select the latest filing for each KIND ETF distribution event."""
from __future__ import annotations

from typing import Any, Iterable


def select_distribution_events(batches: Iterable[Any]) -> list[dict[str, Any]]:
    events: list[dict[str, Any]] = []
    for batch in batches:
        if isinstance(batch, list):
            events.extend(batch)

    # A correction / later filing for the same economic event wins.
    selected: dict[tuple[str, str], dict[str, Any]] = {}
    for event in events:
        key = (
            str(event.get("short_code") or ""),
            str(event.get("record_date") or ""),
        )
        existing = selected.get(key)
        if existing is None or (
            str(event.get("filing_datetime") or ""),
            str(event.get("receipt_no") or ""),
        ) > (
            str(existing.get("filing_datetime") or ""),
            str(existing.get("receipt_no") or ""),
        ):
            selected[key] = event
    return sorted(
        selected.values(),
        key=lambda item: (item.get("payment_date") or "", item.get("receipt_no") or ""),
    )
