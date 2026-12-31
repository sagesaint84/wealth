import asyncio
from datetime import date

from app.services.automation import mapped_realized, toss_income
from app.services import user_manager


def test_automatic_collection_only_uses_toss(monkeypatch):
    from app import main

    monkeypatch.setattr(user_manager, 'get_user_by_name', lambda _: {'id': 'fixture'})
    monkeypatch.setattr(main, 'is_test_mode', lambda: False)
    calls = []

    async def collect(runtime, username, user_id, today, *, kinds):
        calls.append(kinds)
        return {'status': 'success', 'pnl': 0, 'income': 0}

    monkeypatch.setattr(toss_income, 'collect_toss_wts', collect)
    today = date(2026, 1, 1)
    for provider in ('nh', 'kis', 'kb', 'kiwoom'):
        result = asyncio.run(mapped_realized.refresh_mapped_realized('fixture', today, provider=provider))
        assert result['status'] == 'skipped'
    result = asyncio.run(mapped_realized.refresh_mapped_realized('fixture', today))
    assert list(result['providers']) == ['toss']
    assert calls == [('pnl', 'income')]
