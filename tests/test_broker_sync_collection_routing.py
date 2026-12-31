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
    ("/api/sync/kb", "kb"),
    ("/api/sync/kiwoom", "kiwoom"),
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
    if provider not in ("all", "toss"):
        assert calls == [("sync", "fixture")]
        assert "mapped_realized" not in result
    else:
        assert calls[1:] == [("collect", "fixture", None if provider == "all" else provider)]
        assert "실현손익 신규 1건" in result["message"]
        assert "배당·이자 신규 2건" in result["message"]


@pytest.mark.parametrize("enabled", [
    set(), {"holdings"}, {"trades"}, {"realized"}, {"income"},
    {"holdings", "trades", "realized", "income"},
])
@pytest.mark.parametrize("phase", ["all", "accounts", "income"])
def test_startup_selection(monkeypatch, enabled, phase):
    from app.routers import trade_journal
    from app.services import settings
    from app.services.automation import dispatcher

    calls = []
    user = {"id": "uid", "username": "fixture"}
    selected = {key: key in enabled for key in ("holdings", "trades", "realized", "income")}
    monkeypatch.setattr(trade_journal, "journal_origin", lambda *_: True)
    monkeypatch.setattr(settings, "get_effective_settings",
                        lambda *a, **kw: {"automation": {"startup_refresh": selected}})
    monkeypatch.setattr(settings, "journal_schedule", lambda *_: {"enabled": True})

    async def accounts(**kwargs):
        calls.append("holdings")
        return {"synced": 1, "errors": [], "brokers": [
            {"broker": "토스증권", "status": "SUCCESS", "holdings_valid": True,
             "cash_valid": True, "data_preserved": False}]}

    async def journal(*args, collect_financial):
        assert not collect_financial
        calls.append("trades")
        return {"jobs": [{"status": "success"}] * 2}

    async def financial(*args, pnl, income):
        if pnl:
            calls.append("realized")
        if income:
            calls.append("income")
        return {"status": "success", "providers": {"toss": {"status": "success"}}}

    monkeypatch.setattr(dispatcher, "sync_journal_now", journal)
    monkeypatch.setattr(mapped_realized, "refresh_mapped_realized", financial)
    runtime = SimpleNamespace(get_current_username=lambda _: "fixture",
                              _get_authenticated_user=lambda _: user, sync_all_accounts_for_user=accounts)
    route = next(r for r in create_broker_sync_routers(runtime)[1].routes if r.path == "/api/sync/startup")
    request = SimpleNamespace(state=SimpleNamespace(user_id="uid"), is_disconnected=None)
    assert asyncio.run(route.endpoint(request, phase=phase)) == {"incomplete": [], "holdings_ready": True}
    assert calls == [key for key in selected if key in enabled and (phase == "all" or (key in ("holdings", "trades")) == (phase == "accounts"))]
