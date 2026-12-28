"""Import validation and prior-trade method inference."""

from app.services import trade_journal_store as store
from app.services.toss_order_history import OrderReadError


def _initial_method(new, prior, user_id, context):
    if new["side"] != "buy":
        return "unknown"
    scope = ("owner", "account_id", "account_binding", "market", "currency", "code")
    latest = None
    recurring = False
    for row in prior:
        day = row["order_day"]
        if day >= new["order_day"] or (latest and day < latest) or row["user_id"] != user_id:
            continue
        if any(row[k] != new[k] for k in scope) or not store.allowed(row, context):
            continue
        # Every record on the latest earlier day must agree. Never fall back past a reset.
        if day != latest:
            latest, recurring = day, True
        recurring = recurring and row["method"] == "recurring" and row["method_source"] == "manual"
    return "recurring" if recurring else "unknown"


def _require_full_response(result):
    if result["partial"]:
        for code in ("ORDER_RATE_LIMITED", "ACCOUNT_SCOPE_CHANGED", "ORDER_READ_FAILED", "ORDER_FORMAT_INVALID"):
            if code in result["issues"]:
                raise OrderReadError(code)
        raise OrderReadError("ORDER_PAGE_INCOMPLETE")
