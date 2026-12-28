import asyncio
from datetime import date
from unittest.mock import AsyncMock, patch

from app.services import etf_kind_refresh as refresh


def run_refresh(fetch, *, previous=None, denied=False):
    async def run():
        gate = asyncio.Event()
        if denied:
            gate.set()
        return await refresh.load_kind_events(
            {"code": "123456"}, username="test", day=date(2026, 4, 1),
            full_scan=True, force_refresh=True, scan_limit=asyncio.Semaphore(1),
            access_denied=gate, http=None, fetch_events=fetch,
        )
    with patch.object(refresh.cache, "load_entry", return_value={"value": previous or {}}), \
         patch.object(refresh.cache, "save_entry") as save:
        result = asyncio.run(run())
        return result, save.call_count


def test_denied_preserves_previous_without_saving():
    fetch = AsyncMock()
    result, saves = run_refresh(fetch, previous={"events": [{"record_date": "2026-01-01"}]}, denied=True)
    assert result["cache_stale"] is True
    assert result["refresh_status"] == "kind_unavailable"
    assert saves == 0
    fetch.assert_not_awaited()


def test_partial_keeps_evidence_without_saving():
    fetch = AsyncMock(return_value={"status": "kind_partial", "events": []})
    result, saves = run_refresh(fetch, previous={"events": [{"record_date": "2026-01-01"}]})
    assert result["status"] == "kind_partial"
    assert result["cache_stale"] is True
    assert len(result["events"]) == 1
    assert saves == 0
