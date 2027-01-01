from uuid import uuid4

from app.services import portfolio, user_manager
from app.services.backup_sections import delete_all_personal_data
from app.services.backup_restore import restore_general_data
from app.services.dividend_records import read_dividend_records
from app.services.asset_records import read_asset_records
from app.services.trade_journal_store import read as read_journal


def test_restore_delete_restore_personal_data(tmp_path, monkeypatch):
    monkeypatch.setattr(user_manager, "USERS_DIR", tmp_path)
    username, uid = "synthetic", str(uuid4())
    bundle = {
        "portfolio": {"settings": {"ipo": {"applications": {"example": {"status": "test"}}}},
                      "accounts": [], "holdings": [], "bank_accounts": [{"id": "bank"}]},
        "asset_records": {"records": []},
        "dividend_records": [{"id": "div", "amount": 10}],
        "realized_pnl_records": [],
        "ledger": {"transactions": []},
    }
    restore_general_data(username, bundle, user_id=uid)
    assert portfolio.read_portfolio(username)["bank_accounts"][0]["id"] == "bank"
    delete_all_personal_data(username, uid)
    assert portfolio.read_portfolio(username)["bank_accounts"] == []
    assert read_dividend_records(username) == []
    assert read_journal(username, uid)["trades"] == []
    restore_general_data(username, bundle, user_id=uid)
    assert portfolio.read_portfolio(username)["settings"]["ipo"]["applications"]["example"]["status"] == "test"
    assert read_dividend_records(username)[0]["id"] == "div"
