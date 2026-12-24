"""Daily journal schedule and scoped execution. No browser credentials or order data in job state."""
import asyncio
from datetime import date, datetime, timedelta

from app.services import settings, trade_journal_import as imports, trade_journal_store as store
from app.services.automation.account_pre_sync import read_pre_sync_for_close
from app.services.automation.execution_state import (
    KST, build_execution_key, load_execution_state, sanitize_error_code,
)
from app.services.toss_order_history import OrderReadError
from app.services.financial_json import FinancialStorageError, journal_recovery_read_only
from app.services.update_permissions import active_account
from app.services.user_manager import get_user_by_name

MARKETS = {"journal_kr": "kr", "journal_us": "us"}


def schedule(username, user_id):
    doc = settings.load_stored_settings(username) or settings.default_settings()
    return settings.journal_schedule(doc.get("automation", {}), user_id)


def requested_window(payload, today):
    """Validate optional inclusive KST order-receipt dates for a manual query."""
    if not payload:
        return None
    store.check(set(payload) == {"from_date", "to_date"}, "INVALID_REQUEST")
    try:
        start, end = (date.fromisoformat(payload[key]) for key in ("from_date", "to_date"))
    except (TypeError, ValueError):
        raise store.JournalError("INVALID_REQUEST") from None
    store.check(start.isoformat() == payload["from_date"] and end.isoformat() == payload["to_date"]
                and start <= end <= today, "INVALID_REQUEST")
    return {"from_date": start.isoformat(), "to_date": end.isoformat()}


def jobs(user, config, now, *, immediate=False, requested_range=None):
    if journal_recovery_read_only():
        return
    if not active_account(user) or (not immediate and not config["enabled"]) or not user.get("id"):
        return
    subject = settings.journal_identity(user["id"])
    time = now.strftime("%H:%M")
    if not immediate:
        if time not in (config["kr"], config["us"]):
            return
        # No network request: only configured users receive the daily job.
        from app.services.toss_openapi import TossOpenAPI
        if not TossOpenAPI(username=user["username"]).configured:
            return
    for name, market in MARKETS.items():
        if immediate or config[market] == time:
            parent = None
            if market == "kr" and not immediate and config.get("pre_sync", True):
                parent = build_execution_key(job="account_pre_sync", scope="user", username=user["username"],
                                             target_date=now.date().isoformat(), time_str=time)
            yield dict(job=name, scope="user", username=user["username"], subject=subject,
                       pre_sync_key=parent,
                       scheduled_time=time, immediate=immediate, retryable=False,
                       **({"journal_range": requested_range} if immediate and requested_range else {}),
                       execution_key=build_execution_key(job=name + "_manual" if immediate else name, scope="user", username=subject,
                                                         target_date=now.date().isoformat(), time_str=time))


def _runs(executions, subject, name):
    return sorted((r for r in executions if r.get("scope") == "user" and r.get("username") == subject
                   and r.get("job") == name), key=lambda r: r["last_attempt_at"], reverse=True)


def _query_window(job, end):
    # Execution history is only a pacing hint. The journal owns recovery dates.
    runs = _runs(load_execution_state()["executions"].values(), job["subject"], job["job"])
    requested = job.get("journal_range")
    previous = next((r for r in runs if r["status"] != "RUNNING" and r.get("journal_range") == requested), None)
    resume = bool(previous and previous.get("last_error_code") == "JOURNAL_WINDOW_CLOSED")
    return (date.fromisoformat(requested["from_date"]) if requested else end - timedelta(days=6)), resume


COUNT_KEYS = ("new", "update", "saved", "excluded", "review")


def _market_status(runs):
    latest = runs[0]
    details = latest.get("details") or {}
    result = {
        "status": latest["status"],
        "last_attempt_at": latest["last_attempt_at"],
        "error": sanitize_error_code(latest["last_error_code"]) if latest.get("last_error_code") else None,
        "last_success": next((r["completed_at"] for r in runs if r["status"] == "SUCCESS"), None),
        "counts": {key: details[key] for key in COUNT_KEYS if type(details.get(key)) is int},
    }
    financial_keys = ("realized_imported", "income_imported", "financial_review")
    if any(type(details.get(key)) is int for key in financial_keys):
        result["financial_collection"] = {
            **{key: details[key] for key in financial_keys if type(details.get(key)) is int},
            **({"status": details["financial_status"]} if details.get("financial_status") in ("success", "partial", "skipped", "failed") else {}),
        }
    if type(details.get("shadow_compared")) is int:
        result["shadow_comparison"] = {
            "status": details.get("shadow_status") if details.get("shadow_status") in ("seeded", "success", "failed", "skipped") else "review",
            "compared": details["shadow_compared"],
            "different": details.get("shadow_different", 0) if type(details.get("shadow_different")) is int else 0,
            "incomplete": details.get("shadow_incomplete", 0) if type(details.get("shadow_incomplete")) is int else 0,
        }
    if latest.get("journal_range"):
        result["range"] = latest["journal_range"]
    return result


def status(username, user_id):
    subject = settings.journal_identity(user_id)
    executions = load_execution_state()["executions"].values()
    automatic, manual = {}, {}
    for name, market in MARKETS.items():
        runs = _runs(executions, subject, name)
        for destination, explicit in ((automatic, False), (manual, True)):
            matching = [r for r in runs if bool(r.get("journal_range")) == explicit]
            if matching:
                destination[market] = _market_status(matching)
    return {"schedule": schedule(username, user_id), "markets": automatic, "manual_markets": manual}


def sync_outcome(jobs):
    """Return the results of this request, independent of later job claims."""
    return {MARKETS[job["job"]]: {
                "status": job["status"].upper(),
                "error": sanitize_error_code(job["error"]) if job.get("error") else None,
                "counts": {key: job["details"][key] for key in COUNT_KEYS
                           if type((job.get("details") or {}).get(key)) is int},
                **({"financial_collection": {
                    key: job["details"][key]
                    for key in ("realized_imported", "income_imported", "financial_review")
                    if type((job.get("details") or {}).get(key)) is int
                } | ({"status": job["details"]["financial_status"]}
                     if (job.get("details") or {}).get("financial_status") in ("success", "partial", "skipped", "failed") else {})
                } if any(type((job.get("details") or {}).get(key)) is int
                          for key in ("realized_imported", "income_imported", "financial_review")) else {}),
                **({"shadow_comparison": {
                    "status": (job["details"].get("shadow_status")
                               if job["details"].get("shadow_status") in ("seeded", "success", "failed", "skipped") else "review"),
                    "compared": job["details"].get("shadow_compared", 0),
                    "different": job["details"].get("shadow_different", 0),
                    "incomplete": job["details"].get("shadow_incomplete", 0),
                }} if type((job.get("details") or {}).get("shadow_compared")) is int else {}),
            } for job in jobs if job.get("job") in MARKETS}


def _verified_pre_sync(job, slot, current):
    # Completed orchestration can include provider failures. Require this run's
    # exact Toss result and the matching, still-current persisted observation.
    details = job.get("_pre_sync") or {}
    toss = details.get("providers", {}).get("toss") or {}
    if (toss.get("provider") != "toss" or toss.get("status") not in ("SUCCESS", "CONFIRMED_EMPTY")
            or toss.get("success") is not True or toss.get("cash_valid") is not True
            or toss.get("data_preserved") is not False or toss.get("error_category") or toss.get("failure_reason")):
        return False
    started = datetime.fromisoformat(toss["started_at"])
    completed = datetime.fromisoformat(details["completed_at"])
    if not slot <= started <= datetime.fromisoformat(toss["completed_at"]) <= completed <= current:
        return False
    snapshot = read_pre_sync_for_close(job["username"], now=current)
    return any(row["provider"] == "toss" and row["usable_for_close"] and row.get("cash_valid")
               and row["status"] == toss["status"] and row.get("completed_at") == toss["completed_at"]
               for row in snapshot["brokers"])


async def execute(job, now, session_check=None):
    market = MARKETS[job["job"]]
    username = job["username"]
    counts = dict(new=0, update=0, saved=0, excluded=0, review=0)
    result = dict(job=job["job"], scope="user", scheduled_time=job["scheduled_time"], details=counts)

    slot = now.astimezone(KST).replace(second=0, microsecond=0)
    # Absolute limit, including time already spent by the preceding jobs.
    deadline = slot + timedelta(minutes=4, seconds=30)
    domestic = market == "kr" and not job.get("immediate")

    def authorize():
        current = datetime.now(KST)
        store.check(slot <= current < deadline, "JOURNAL_WINDOW_CLOSED", 409)
        if job.get("immediate"):
            store.check(session_check and session_check(), "DENIED", 403)
        user = get_user_by_name(username)
        store.check(active_account(user) and user.get("id") and
                    settings.journal_identity(user["id"]) == job["subject"], "DENIED", 403)
        config = schedule(username, user["id"])
        if domestic and (job.get("pre_sync_key") or config.get("pre_sync", True)):
            store.check(job.get("pre_sync_key") and _verified_pre_sync(job, slot, current),
                        "JOURNAL_PRE_SYNC_REQUIRED", 409)
        store.check(job.get("immediate") or (config["enabled"] and config[market] == job["scheduled_time"]),
                    "DENIED", 403)
        store.check(datetime.now(KST) < deadline, "JOURNAL_WINDOW_CLOSED", 409)
        return user["id"]

    try:
        from app import main as runtime
        store.check(not runtime.is_test_mode(), "DENIED", 403)
        disconnected = job.get("_disconnected")
        if job.get("immediate"):
            store.check(disconnected and not await disconnected(), "DENIED", 403)
        user_id = authorize()
        requested = job.get("journal_range")
        end = date.fromisoformat(requested["to_date"]) if requested else now.astimezone(KST).date()
        start, resume = _query_window(job, end)
        await asyncio.wait_for(
            imports.collect_orders(runtime, username, user_id, start, end,
                                   market, authorize, counts, disconnected=disconnected, resume=resume,
                                   explicit_window=bool(requested)),
            timeout=(deadline - datetime.now(KST)).total_seconds(),
        )
        result["status"] = "success"
    except asyncio.TimeoutError:
        result.update(status="failed", error="JOURNAL_WINDOW_CLOSED")
    except (OrderReadError, store.JournalError) as exc:
        code = sanitize_error_code(exc.code)
        result.update(status="failed", error=code if code != "EXECUTION_FAILED" else "JOURNAL_REVIEW_REQUIRED")
    except FinancialStorageError:
        result.update(status="failed", error="STORAGE_UNAVAILABLE")
    except settings.SettingsError:
        result.update(status="failed", error="JOURNAL_SETTINGS_BUSY")
    except Exception as exc:
        # Class name only: never log an exception message containing provider data.
        import logging
        logging.getLogger(__name__).warning("Journal collection failed: %s", type(exc).__name__)
        result.update(status="failed", error="JOURNAL_REVIEW_REQUIRED")
    return result
