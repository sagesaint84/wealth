import asyncio
from contextlib import nullcontext
from types import SimpleNamespace

import pytest

from app.services.automation.mapped_realized import collect_single_broker_realized


@pytest.mark.parametrize("provider", ["kb", "kiwoom"])
def test_linked_auto_collection_only_saves_new_verified_rows(monkeypatch, provider):
    from app.services import user_manager
    from datetime import date

    monkeypatch.setattr(user_manager, "get_user_by_name", lambda _: {"id": "uid"})
    saved = []

    class Client:
        configured = realized_configured = True

        def __init__(self, **kwargs):
            pass

        async def get_realized_source_account_context(self):
            return "number", "key", "label"

        def get_realized_source_account_state(self):
            return "key", "label"

        async def fetch_realized_profit(self, **kwargs):
            return ["row"], "key", "label"

        async def fetch_domestic_realized_pnl(self, **kwargs):
            return ["row"], "key", "label"

    runtime = SimpleNamespace(is_test_mode=lambda: False, KBOpenAPI=Client, KiwoomOpenAPI=Client,
        _KB_IMPORT_LOCK=nullcontext(), _KIWOOM_IMPORT_LOCK=nullcontext(),
        financial_user_locks=lambda *args: nullcontext(),
        _apply_broker_import_preferences=lambda result, selected: result,
        create_pnl_record=lambda candidate, **kwargs: saved.append(candidate))
    setattr(runtime, f"_read_{provider}_mapping", lambda _: {"key": "dest"})
    setattr(runtime, f"_assert_{provider}_mapping_compatible", lambda *args: True)
    setattr(runtime, f"_{provider}_destination", lambda *args: {"id": "dest"})
    setattr(runtime, f"_read_{provider}_pnl_records_strict", lambda _: [])
    setattr(runtime, f"_assert_{provider}_source_records_destination", lambda *args: None)
    setattr(runtime, f"build_{provider}_realized_feed",
            lambda *args, **kwargs: {"rows": [{}] * 3, "selection_tokens": ["a", "b", "c"]})
    setattr(runtime, f"preview_{provider}_realized_selection", lambda *args, **kwargs: {"items": [
        {"status": "NEW", "candidate": {}, "fingerprint": "fp"},
        {"status": "ALREADY_IMPORTED"},
        {"status": "POSSIBLE_DUPLICATE"},
    ]})
    setattr(runtime, f"_{provider}_imported_items_match_destination", lambda *args: True)
    result = asyncio.run(collect_single_broker_realized(runtime, "fixture", "uid", date(2026, 12, 30), provider))
    markets = 2 if provider == "kiwoom" else 1
    assert result["imported"] == result["already_imported"] == result["review"] == markets
    assert len(saved) == markets
    assert all(row["destination_account_id"] == "dest" and row["source"] == provider for row in saved)


@pytest.mark.parametrize("provider", ["kb", "kiwoom"])
def test_unlinked_accounts_are_never_imported(provider):
    from datetime import date
    class Client:
        configured = realized_configured = True
        def __init__(self, **kwargs): pass
        async def get_realized_source_account_context(self): return "number", "key", "label"
        def get_realized_source_account_state(self): return "key", "label"
    runtime = SimpleNamespace(is_test_mode=lambda: False, KBOpenAPI=Client, KiwoomOpenAPI=Client)
    setattr(runtime, f"_read_{provider}_mapping", lambda _: {})
    result = asyncio.run(collect_single_broker_realized(runtime, "fixture", "uid", date(2026, 12, 30), provider))
    assert result["status"] == "skipped" and result["imported"] == 0
