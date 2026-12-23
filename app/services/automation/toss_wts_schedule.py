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
