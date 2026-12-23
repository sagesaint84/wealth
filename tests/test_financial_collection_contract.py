"""Synthetic contracts for shared financial collection, without broker access."""
import asyncio
from datetime import date

import pytest

from app.services.automation.financial_collection import (
    collection_window, summarize_collection, run_linked_collectors,
)


@pytest.mark.parametrize(("today", "first"), [
    (date(2026, 1, 1), date(2025, 12, 26)),
    (date(2028, 3, 1), date(2028, 2, 24)),
])
def test_inclusive_window_crosses_calendar_boundaries(today, first):
    assert collection_window(today) == (first, today)


def test_summary_separates_income_and_realized_pnl():
    result = summarize_collection({
        "nh": {"status": "success", "imported": 2},
        "toss": {"status": "success", "pnl": 1, "income": 4},
        "kis": {"status": "skipped"},
    })
    assert result == {"status": "success", "pnl": 3, "income": 4}


def test_summary_preserves_partial_results():
    result = summarize_collection({
        "nh": {"status": "success", "imported": 2},
        "toss": {"status": "paused", "income": 1, "review": 1},
    })
    assert result == {"status": "partial", "pnl": 2, "income": 1}


def test_no_linked_providers_is_skipped():
    assert summarize_collection({"nh": {"status": "skipped"}})["status"] == "skipped"
    assert summarize_collection({})["status"] == "skipped"


def test_provider_failure_requires_review():
    assert summarize_collection({"kis": {"failed": 1}})["status"] == "partial"


def test_selected_collector_only():
    calls = []

    async def collect(runtime, username, user_id, today):
        calls.append(username)
        return {"status": "success", "imported": 1}

    result = asyncio.run(run_linked_collectors(
        {"nh": collect, "kis": collect}, None, "fixture", "u", date(2026, 1, 1), provider="nh"))
    assert calls == ["fixture"]
    assert list(result["providers"]) == ["nh"]


def test_collector_failure_preserves_other_results():
    async def failed(*args):
        raise RuntimeError("private provider detail")

    async def successful(*args):
        return {"status": "success", "income": 2}

    result = asyncio.run(run_linked_collectors(
        {"nh": failed, "toss": successful}, None, "fixture", "u", date(2026, 1, 1)))
    assert result["status"] == "partial"
    assert result["providers"]["nh"] == {"status": "failed", "failed": 1}
    assert result["providers"]["toss"]["income"] == 2
