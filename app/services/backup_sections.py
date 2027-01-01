"""Explicit, user-scoped deletion of backupable financial sections."""
from copy import deepcopy

from app.services import portfolio, trade_journal_store as journal
from app.services.backup_restore import restore_general_data
from app.services.financial_json import financial_user_locks, write_financial_json
from app.services.ledger import default_ledger_data

def delete_all_personal_data(username: str, user_id: str) -> None:
    """Reset the same financial sections exported by the general backup."""
    from datetime import datetime, timezone
    from app.services.settings import default_settings
    from app.services.ledger import default_ledger_data
    from app.services.financial_json import financial_user_locks
    if not user_id:
        raise ValueError("USER_ID_REQUIRED")
    with financial_user_locks(username, "portfolio.json", "trade_journal.json"):
        current = journal.read(username, user_id)
        empty_journal = deepcopy(journal.EMPTY)
        empty_journal.update(revision=current["revision"] + 1,
                             updated_at=datetime.now(timezone.utc).isoformat())
    restore_general_data(username, {
        "portfolio": deepcopy(portfolio.EMPTY_PORTFOLIO),
        "asset_records": {"records": []},
        "dividend_records": [],
        "realized_pnl_records": [],
        "ledger": default_ledger_data(),
        "trade_journal": empty_journal,
        "dividend_forecast_snapshots": {"schema_version": 1, "snapshots": [], "updated_at": None},
        "personal_settings": default_settings(),
    }, user_id=user_id)
    from app.services.portfolio_domains import purge_unreferenced
    purge_unreferenced(portfolio._get_portfolio_file(username))
