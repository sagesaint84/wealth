"""Exercise sync route dispatch without broker connections or financial writes."""
import asyncio
from types import SimpleNamespace

import pytest

from app.routers.broker_sync import create_broker_sync_routers
from app.services.automation import mapped_realized


@pytest.mark.parametrize(("path", "provider"), [
    ("/api/sync/namoo", "nh"),
    ("/api/sync/kis", "kis"),
    ("/api/sync/toss", "toss"),
    ("/api/sync/kb", None),
    ("/api/sync/kiwoom", None),
    ("/api/sync/all", "all"),
])
def test_sync_dispatches_only_requested_collection(monkeypatch, path, provider):
    calls = []

    async def sync(*, username):
        calls.append(("sync", username))
        return {"message": "동기화 완료"}

    async def collect(username, today, *, provider=None):
        calls.append(("collect", username, provider))
        return {"status": "success", "providers": {"fixture": {"pnl": 1, "income": 2}}}

    monkeypatch.setattr(mapped_realized, "refresh_mapped_realized", collect)
    runtime = SimpleNamespace(get_current_username=lambda _: "fixture",
        sync_namoo_for_user=sync, sync_kis_for_user=sync, sync_toss_for_user=sync,
        sync_kb_for_user=sync, sync_kiwoom_for_user=sync, sync_all_accounts_for_user=sync)
    broker, all_accounts = create_broker_sync_routers(runtime)
    route = next(r for router in (broker, all_accounts) for r in router.routes if r.path == path)
    result = asyncio.run(route.endpoint(object()))
    assert calls[0] == ("sync", "fixture")
    if provider is None:
        assert calls == [("sync", "fixture")]
        assert "mapped_realized" not in result
    else:
        assert calls[1:] == [("collect", "fixture", None if provider == "all" else provider)]
        assert "실현손익 신규 1건" in result["message"]
        assert "배당·이자 신규 2건" in result["message"]
