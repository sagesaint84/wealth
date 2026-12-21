from app.services import ledger


def test_available_months_respect_owner_and_deduplicate(monkeypatch):
    monkeypatch.setattr(ledger, "process_recurring_deductions", lambda **kwargs: None)
    monkeypatch.setattr(ledger, "read_ledger", lambda **kwargs: {"transactions": [
        {"date": "2026-12-02", "owner": "아빠"},
        {"date": "2026-12-03", "owner": "모두"},
        {"date": "2025-01-01", "owner": "엄마"},
        {"date": "invalid", "owner": "아빠"},
    ]})
    assert ledger.get_ledger_available_months("user", "아빠") == [{"year": 2026, "month": 12}]
    assert ledger.get_ledger_available_months("user", "모두") == [
        {"year": 2025, "month": 1}, {"year": 2026, "month": 12}]
