"""Explicitly linked Toss WTS automatic imports. WTS scope remains unverified."""
import asyncio
from datetime import datetime, timedelta
import json
from threading import RLock

from app.services.secure_files import atomic_write_private_json
from app.services.user_manager import get_user_data_dir

_lock = RLock()


def _path(username):
    return get_user_data_dir(username) / "toss_wts_auto_import.json"


def read_link(username):
    try:
        value = json.loads(_path(username).read_text(encoding="utf-8"))
        return value if isinstance(value, dict) else {}
    except (OSError, ValueError):
        return {}


def write_link(username, account_id=None, generation=None, user_id=None):
    with _lock:
        value = {"account_id": account_id, "generation": generation, "user_id": str(user_id)} if account_id else {}
        atomic_write_private_json(_path(username), value)


def clear_link_for_account(username, account_id, user_id):
    """Clear only the link belonging to the specified user and account."""
    with _lock:
        link = read_link(username)
        if not account_id or link.get("account_id") != account_id or link.get("user_id") != str(user_id):
            return False
        write_link(username)
        return True


def toss_account(runtime, username, account_id):
    accounts = runtime.read_portfolio(username=username).get("accounts", [])
    return next((a for a in accounts if str(a.get("id")) == account_id
                 and str(a.get("broker") or "").strip() in ("토스증권", "토스")), None)


def linked_wts_generation(runtime, username, user_id, link, *, confirm_session=False):
    """Keep explicit account consent independent of the current WTS process generation."""
    account_id = link.get("account_id")
    if not user_id or not account_id or link.get("user_id") != str(user_id):
        return None
    if not toss_account(runtime, username, account_id):
        return None
    generation = runtime.get_current_runtime_generation_id_for_username(user_id, username)
    if not generation and confirm_session:
        from app.services.user_manager import get_user_by_name
        from app.services.update_permissions import active_account
        user = get_user_by_name(username)
        if not active_account(user) or str(user.get("id")) != str(user_id):
            return None
        # Revalidate the allowed user and per-user runtime material using the
        # existing confirmation routine. No client-supplied generation is trusted.
        confirm = getattr(runtime, "confirm_wts_feed_runtime_session_for_username", None)
        if confirm and confirm(user_id, username).confirmed:
            generation = runtime.get_current_runtime_generation_id_for_username(user_id, username)
    return generation


async def collect_toss_wts(runtime, username, user_id, today, *, kinds=("pnl", "income")):
    result = {"status": "skipped", "pnl": 0, "income": 0, "review": 0}
    if runtime.is_test_mode() or not user_id:
        return result
    link = read_link(username)
    account_id = link.get("account_id")
    if not account_id or link.get("user_id") != str(user_id):
        accounts = runtime.read_portfolio(username=username).get("accounts", [])
        if any(str(a.get("broker") or "").strip() in ("토스증권", "토스") for a in accounts):
            result["reason"] = "LINK_REQUIRED"
        return result
    destination = toss_account(runtime, username, account_id)
    if not destination:
        result["reason"] = "ACCOUNT_UNAVAILABLE"
        return result
    generation = linked_wts_generation(runtime, username, user_id, link, confirm_session=True)
    if not generation:
        result["reason"] = "SESSION_RECONFIRM"
        return result
    # Recheck a rolling month so a missed daily run can be recovered by refresh.
    first, last = today - timedelta(days=29), today
    start, end = first.isoformat(), last.isoformat()
    adapter = runtime.TossWtsAdapter(username=username)

    def authorized():
        from app.services.user_manager import get_user_by_name
        from app.services.update_permissions import active_account
        user = get_user_by_name(username)
        return (active_account(user) and str(user.get("id")) == str(user_id)
                and read_link(username) == link
                and runtime.get_current_runtime_generation_id_for_username(user_id, username) == generation
                and toss_account(runtime, username, account_id))

    # Provider reads are blocking subprocess operations.
    for kind in kinds:
        try:
            if not authorized():
                result["status"] = "paused"
                result["reason"] = "SESSION_RECONFIRM"
                return result
            if kind == "pnl":
                raw = await asyncio.to_thread(adapter.get_profit_daily, start, end, "KRW")
                if raw.get("date_range_adjusted"):
                    # The provider can reject today's date before 09:00 KST.
                    # Import the verified effective range and report the deferred day.
                    result["review"] += 1
                    result["reason"] = "DATE_DEFERRED"
                feed = runtime.build_realized_feed_response(start, end, "KRW", raw,
                    user_id=str(user_id), generation_id=generation)
            else:
                from app.services.toss_wts_income import map_toss_wts_income_row
                ledger = await asyncio.to_thread(adapter.get_income_transactions, start, end)
                from app.services.toss_wts_income_feed import sign_income_feed_row
                rows, tokens = [], []
                for row in ledger["rows"]:
                    candidate = map_toss_wts_income_row(row)
                    if candidate is None:
                        continue
                    projected = dict(row, income_type=candidate["income_type"], display_code=candidate["code"],
                        display_name=candidate["name"], net_amount=candidate["amount"],
                        source_fingerprint=candidate["source_fingerprint"])
                    for field in ("gross_amount", "tax"):
                        if field in candidate:
                            projected[field] = candidate[field]
                    rows.append(projected)
                    tokens.append(sign_income_feed_row(projected, user_id=str(user_id), generation_id=generation))
                feed = {"rows": rows, "selection_tokens": tokens}
            selected = [{"row": r, "selection_token": t} for r, t in zip(feed["rows"], feed["selection_tokens"])]
            if not selected:
                continue
            filename = "realized_pnl_records.json" if kind == "pnl" else "dividend_records.json"
            with _lock, runtime.financial_user_locks(username, filename):
                destination = authorized()
                if not destination:
                    result["status"] = "paused"
                    result["reason"] = "SESSION_RECONFIRM"
                    return result
                if kind == "pnl":
                    existing = runtime.read_pnl_records_readonly(username=username)
                    classified = runtime.preview_toss_wts_realized_selection(selected_items=selected,
                        destination_account=destination, existing_records=existing, user_id=str(user_id),
                        current_generation_id=generation, profit_rate_basis="KRW")
                else:
                    from app.services.toss_wts_income_import import preview_toss_wts_income_selection
                    existing = runtime.read_dividend_records_for_import(username=username)
                    classified = preview_toss_wts_income_selection(selected, destination, existing,
                        user_id=str(user_id), current_generation_id=generation)
                # Existing WTS records may belong to a different manually selected account.
                if any(r.get("source") == "toss_wts" and (
                    (r.get("destination_account_id") or r.get("account_id")
                     or (r.get("source_meta") or {}).get("user_confirmed_destination_id"))
                    and str(r.get("destination_account_id") or r.get("account_id")
                            or (r.get("source_meta") or {}).get("user_confirmed_destination_id")) != account_id
                    or not (r.get("destination_account_id") or r.get("account_id")
                            or (r.get("source_meta") or {}).get("user_confirmed_destination_id"))
                    and (str(r.get("account_name") or "") != str(destination.get("account_name") or destination.get("name") or "")
                         or str(r.get("owner") or "") != str(destination.get("owner") or ""))
                ) for r in existing):
                    result["review"] += len(selected)
                    continue
                # WTS does not prove brokerage account identity. Keep this explicit in saved records.
                for item in classified["items"]:
                    if item["status"] == "ALREADY_IMPORTED":
                        continue
                    if item["status"] != "NEW" or not isinstance(item.get("candidate"), dict):
                        result["review"] += 1
                        continue
                    payload = dict(item["candidate"])
                    payload.update(source="toss_wts", source_fingerprint=item["fingerprint"],
                        source_scope_verified=False, account_id=account_id, destination_account_id=account_id,
                        imported_at=datetime.now().astimezone().isoformat())
                    payload["source_meta"] = {**(payload.get("source_meta") or {}),
                        "user_confirmed_destination_id": account_id}
                    if kind == "pnl":
                        runtime.create_pnl_record(payload, username=username)
                    else:
                        runtime.create_dividend_record(payload, username=username)
                    result[kind] += 1
        except Exception:
            result["review"] += 1
            result["reason"] = "READ_OR_IMPORT_FAILED"
    if result["review"] and "reason" not in result:
        result["reason"] = "REVIEW_REQUIRED"
    result["status"] = "partial" if result["review"] else "success"
    return result
