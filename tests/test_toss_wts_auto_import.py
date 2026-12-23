"""Synthetic coverage for explicitly linked WTS imports."""
import asyncio
from contextlib import nullcontext
from datetime import date
from types import SimpleNamespace

from app.services.automation import toss_income as worker


def test_unconfirmed_session_never_fetches(monkeypatch):
    monkeypatch.setattr(worker, "read_link", lambda _: {"account_id": "a", "generation": "old", "user_id": "u"})
    runtime = SimpleNamespace(is_test_mode=lambda: False,
        get_current_runtime_generation_id_for_username=lambda *_: None)
    result = asyncio.run(worker.collect_toss_wts(runtime, "user", "u", date(2026, 1, 1)))
    assert result["status"] == "skipped"


def test_only_new_rows_are_saved(monkeypatch):
    from app.services import user_manager
    monkeypatch.setattr(user_manager, "get_user_by_name", lambda _: {"id": "u", "active": True})
    monkeypatch.setattr(worker, "read_link", lambda _: {"account_id": "a", "generation": "g", "user_id": "u"})
    monkeypatch.setattr(worker, "toss_account", lambda *_: {"id": "a", "broker": "토스증권"})
    saved = []
    adapter = SimpleNamespace(get_profit_daily=lambda *_: {}, get_income_transactions=lambda *_: {"rows": []})
    runtime = SimpleNamespace(
        is_test_mode=lambda: False, TossWtsAdapter=lambda **_: adapter,
        get_current_runtime_generation_id_for_username=lambda *_: "g",
        build_realized_feed_response=lambda *a, **k: {"rows": [{}, {}, {}], "selection_tokens": ["1", "2", "3"]},
        financial_user_locks=lambda *_: nullcontext(), read_pnl_records_readonly=lambda **_: [],
        preview_toss_wts_realized_selection=lambda **_: {"items": [
            {"status": "NEW", "fingerprint": "fp", "candidate": {"source_meta": {}}},
            {"status": "ALREADY_IMPORTED"}, {"status": "POSSIBLE_DUPLICATE"}]},
        create_pnl_record=lambda payload, **_: saved.append(payload))
    result = asyncio.run(worker.collect_toss_wts(runtime, "user", "u", date(2026, 1, 1)))
    assert result["pnl"] == 1 and result["review"] == 1
    assert len(saved) == 1 and saved[0]["source_scope_verified"] is False
    assert saved[0]["account_id"] == "a"


def test_link_revoked_during_fetch_prevents_write(monkeypatch):
    from app.services import user_manager
    monkeypatch.setattr(user_manager, "get_user_by_name", lambda _: {"id": "u", "active": True})
    link = {"account_id": "a", "generation": "g", "user_id": "u"}
    monkeypatch.setattr(worker, "read_link", lambda _: dict(link))
    monkeypatch.setattr(worker, "toss_account", lambda *_: {"id": "a", "broker": "토스증권"})
    saved = []

    def fetch(*_):
        link.clear()
        return {}

    runtime = SimpleNamespace(
        is_test_mode=lambda: False,
        TossWtsAdapter=lambda **_: SimpleNamespace(get_profit_daily=fetch),
        get_current_runtime_generation_id_for_username=lambda *_: "g",
        build_realized_feed_response=lambda *a, **k: {"rows": [{}], "selection_tokens": ["token"]},
        create_pnl_record=lambda *a, **k: saved.append(a),
    )
    result = asyncio.run(worker.collect_toss_wts(runtime, "user", "u", date(2026, 1, 1)))
    assert result["status"] == "paused"
    assert saved == []


def test_changed_session_never_fetches(monkeypatch):
    monkeypatch.setattr(worker, "read_link",
        lambda _: {"account_id": "a", "generation": "old", "user_id": "u"})
    def forbidden(**_):
        raise AssertionError("provider must not be called")
    runtime = SimpleNamespace(is_test_mode=lambda: False, TossWtsAdapter=forbidden,
        get_current_runtime_generation_id_for_username=lambda *_: "new")
    result = asyncio.run(worker.collect_toss_wts(runtime, "user", "u", date(2026, 1, 1)))
    assert result == {"status": "skipped", "pnl": 0, "income": 0, "review": 0}
