"""Run linked WTS imports in the web process holding explicit confirmation."""
import asyncio
from datetime import datetime, timedelta
import logging

from app.services.automation.execution_state import (
    KST, build_execution_key, claim_execution, record_execution_failure, record_execution_success,
)
from app.services.automation.toss_income import collect_toss_wts, read_link
from app.services.settings import load_stored_settings, default_settings
from app.services.user_manager import list_users
from app.services.update_permissions import active_account

logger = logging.getLogger(__name__)


async def run_due(runtime, now):
    if runtime.is_test_mode():
        return
    current = now.astimezone(KST)
    for user in list_users():
        if not active_account(user) or user.get("role") == "admin" or not user.get("id"):
            continue
        username, uid = user["username"], user["id"]
        link = read_link(username)
        if not link or runtime.get_current_runtime_generation_id_for_username(uid, username) != link.get("generation"):
            continue
        settings = load_stored_settings(username) or default_settings()
        close = settings["automation"]["daily_close"]
        if not close["enabled"]:
            continue
        hour, minute = map(int, close["time"].split(":"))
        slot = current.replace(hour=hour, minute=minute, second=0, microsecond=0)
        if not slot <= current < slot + timedelta(minutes=5):
            continue
        key = build_execution_key("toss_wts_auto_import", current.date().isoformat(),
                                  close["time"], username=str(uid))
        claim = claim_execution(key, {"job": "toss_wts_auto_import", "scope": "user"}, now=current)
        if not claim["claimed"]:
            continue
        try:
            result = await collect_toss_wts(runtime, username, uid, current.date())
            if result["status"] == "success":
                record_execution_success(key, details={k: result[k] for k in ("pnl", "income", "review")})
            else:
                record_execution_failure(key, error_code="EXECUTION_FAILED")
        except Exception:
            record_execution_failure(key, error_code="EXECUTION_FAILED")


async def watch(runtime):
    while True:
        try:
            await run_due(runtime, datetime.now(KST))
        except Exception as exc:
            logger.warning("Toss WTS schedule check failed: %s", type(exc).__name__)
        await asyncio.sleep(60)


def last_scheduled_result(user_id):
    """Return only this user's bounded WTS schedule metadata, never raw state."""
    from app.services.automation.execution_state import (
        ExecutionStateError, load_execution_state, parse_execution_key,
    )
    if not user_id:
        return None
    try:
        records = load_execution_state()["executions"]
    except (ExecutionStateError, OSError):
        return {"status": "UNAVAILABLE"}
    matches = []
    for key, record in records.items():
        try:
            identity = parse_execution_key(key)
        except (ValueError, AttributeError):
            continue
        if (identity.get("scope") == "user" and identity.get("username") == str(user_id)
                and identity.get("job") == "toss_wts_auto_import" and isinstance(record, dict)):
            matches.append((identity["scheduled_date"], identity["time_hhmm"], record))
    if not matches:
        return None
    _, _, record = max(matches, key=lambda item: (item[0], item[1]))
    status = record.get("status")
    if status not in ("RUNNING", "SUCCESS", "FAILED"):
        status = "UNKNOWN"
    stamp = record.get("completed_at") or record.get("last_attempt_at")
    try:
        parsed = datetime.fromisoformat(stamp)
        stamp = parsed.astimezone(KST).isoformat() if parsed.tzinfo else None
    except (TypeError, ValueError):
        stamp = None
    raw = record.get("details")
    raw = raw if isinstance(raw, dict) else {}
    counts = {key: raw[key] for key in ("pnl", "income", "review")
              if type(raw.get(key)) is int and raw[key] >= 0}
    return {"status": status, "at": stamp, "counts": counts}
