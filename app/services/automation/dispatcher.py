"""Wealth Automation Dispatcher Service.

Evaluates stored automation schedules across registered users, determines due jobs
for the current exact minute (Asia/Seoul), and dispatches corresponding Python services
without HTTP bypass, using persistent execution claims for deduplication.
"""

from __future__ import annotations

import argparse
import asyncio
import inspect
import json
import logging
import os
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Callable

from app.services.automation import journal
from app.services.automation.job_executor import execute_job as execute_automation_job
from app.services.automation.daily_close import run_daily_close_for_user
from app.services.automation.account_pre_sync import run_account_pre_sync_for_user
from app.services.automation.execution_state import (
    DEFAULT_MAX_ATTEMPTS,
    DEFAULT_STALE_SECONDS,
    ExecutionStateLockError,
    build_execution_key,
    claim_execution,
    get_retryable_executions,
    record_execution_failure,
    record_execution_success,
    sanitize_error_code,
)
from app.services.ipo.refresh_adapter import refresh_ipo_market_enriched
from app.services.ipo.reminders import run_ipo_listing_reminders, run_ipo_subscription_reminders
from app.services.settings import (
    _TIME,
    get_effective_settings,
    journal_schedule,
    account_pre_sync_time,
    time_to_slot_id,
)
from app.services.system_settings import get_effective_system_settings
from app.services.toss_wts_session import run_toss_session_maintenance
from app.services.user_manager import list_users
from app.services.savings_contributions import (
    SAVINGS_AUTO_CONTRIBUTION_TIME,
    process_scheduled_savings_contributions,
)

logger = logging.getLogger(__name__)

KST = timezone(timedelta(hours=9))


def resolve_global_automation_owner(
    *,
    registered_usernames: set[str] | None = None,
) -> str | None:
    from app.services.automation.schedule_resolution import resolve_global_automation_owner as operation
    return operation(registered_usernames=registered_usernames)


def resolve_due_jobs(
    now: datetime | None = None,
    *,
    state_path: Path | None = None,
) -> list[dict[str, Any]]:
    from app.services.automation.schedule_resolution import resolve_due_jobs as operation
    return operation(now, state_path=state_path)


async def execute_job(
    job: dict[str, Any],
    *,
    now: datetime,
    daily_close_runner: Callable[..., Any] | None = None,
    account_pre_sync_runner: Callable[..., Any] | None = None,
    reminder_runner: Callable[..., Any] | None = None,
    listing_reminder_runner: Callable[..., Any] | None = None,
    ipo_refresh_runner: Callable[..., Any] | None = None,
    toss_session_runner: Callable[..., Any] | None = None,
    savings_auto_runner: Callable[..., Any] | None = None,
) -> dict[str, Any]:
    return await execute_automation_job(
        sys.modules[__name__], job, now=now,
        daily_close_runner=daily_close_runner, account_pre_sync_runner=account_pre_sync_runner,
        reminder_runner=reminder_runner, listing_reminder_runner=listing_reminder_runner,
        ipo_refresh_runner=ipo_refresh_runner, toss_session_runner=toss_session_runner,
        savings_auto_runner=savings_auto_runner,
    )


async def run_due_automation(
    *,
    now: datetime | None = None,
    dry_run: bool = False,
    state_path: Path | None = None,
    daily_close_runner: Callable[..., Any] | None = None,
    account_pre_sync_runner: Callable[..., Any] | None = None,
    reminder_runner: Callable[..., Any] | None = None,
    listing_reminder_runner: Callable[..., Any] | None = None,
    ipo_refresh_runner: Callable[..., Any] | None = None,
    toss_session_runner: Callable[..., Any] | None = None,
    savings_auto_runner: Callable[..., Any] | None = None,
) -> dict[str, Any]:
    """Primary automation dispatcher entry point.

    Resolves due jobs for the given exact minute (or current Asia/Seoul time),
    claims execution with persistent state tracking and locking, and executes
    them deterministically with error isolation.
    """
    if now is None:
        current_dt = datetime.now(KST)
    else:
        if now.tzinfo is None:
            raise ValueError("Timezone-aware datetime required for schedule resolution")
        current_dt = now.astimezone(KST)

    due_jobs = resolve_due_jobs(current_dt, state_path=state_path)

    if dry_run:
        return {
            "now": current_dt.isoformat(),
            "dry_run": True,
            "jobs": due_jobs,
        }

    return await _dispatch_jobs(due_jobs, current_dt, state_path,
                                daily_close_runner=daily_close_runner,
                                account_pre_sync_runner=account_pre_sync_runner,
                                reminder_runner=reminder_runner,
                                listing_reminder_runner=listing_reminder_runner,
                                ipo_refresh_runner=ipo_refresh_runner,
                                toss_session_runner=toss_session_runner,
                                savings_auto_runner=savings_auto_runner)


async def sync_journal_now(user, session_check, disconnected, *, requested_range=None, collect_financial=True):
    now = datetime.now(KST)
    config = journal.schedule(user["username"], user["id"])
    jobs = list(journal.jobs(user, config, now, immediate=True, requested_range=requested_range))
    if not collect_financial:
        for job in jobs:
            job["skip_financial_collection"] = True
    return await _dispatch_jobs(jobs, now, None, session_check=session_check, disconnected=disconnected)


async def _dispatch_jobs(due_jobs, current_dt, state_path, *, session_check=None, disconnected=None, **runners):
    executed_jobs: list[dict[str, Any]] = []
    # Finish all existing work (including close/notifications) before any journal I/O.
    pre_results = {}
    for job in sorted(due_jobs, key=lambda item: item["job"] in journal.MARKETS):
        parent = job.get("pre_sync_key")
        if parent and parent not in pre_results:
            # A different dispatcher claimed this pre-sync. Only that process can continue it.
            continue
        # Pre-errored jobs during resolution (e.g. settings corrupt, unconfigured owner)
        if "status" in job and job["status"] in ("failed", "unconfigured"):
            if job.get("is_retry") and job.get("execution_key"):
                try:
                    record_execution_failure(
                        key=job["execution_key"],
                        now=current_dt,
                        error_code=job.get("error") or "USER_NOT_REGISTERED",
                        state_path=state_path,
                    )
                except Exception:
                    pass
            executed_jobs.append(dict(job))
            continue

        key = job.get("execution_key")
        if not key:
            key = build_execution_key(
                job=job["job"],
                target_date=current_dt.strftime("%Y-%m-%d"),
                time_str=job.get("slot") or job.get("scheduled_time", "00:00"),
                scope=job.get("scope", "user"),
                username=job.get("username"),
                slot=job.get("slot"),
            )
            job["execution_key"] = key

        is_journal = job["job"] in journal.MARKETS
        descriptor = dict(job, username=job["subject"]) if is_journal else job
        # Claim execution atomically
        try:
            claim_res = claim_execution(
                key=key,
                job_descriptor=descriptor,
                now=current_dt,
                state_path=state_path,
            )
        except ExecutionStateLockError:
            logger.warning("Execution state lock contention on key '%s'", key)
            skipped_job = dict(job)
            skipped_job["status"] = "skipped"
            skipped_job["reason"] = "EXECUTION_STATE_LOCKED"
            executed_jobs.append(skipped_job)
            continue

        if not claim_res["claimed"]:
            skipped_job = dict(job)
            skipped_job["status"] = "skipped"
            skipped_job["reason"] = claim_res["reason"]
            executed_jobs.append(skipped_job)
            continue

        # Execute claimed job
        try:
            execution = (dict(job, _session_check=session_check, _disconnected=disconnected,
                              _pre_sync=pre_results.get(parent)) if is_journal else job)
            result = await execute_job(execution, now=current_dt, **runners)
        except Exception as exc:
            logger.exception("Unexpected exception in execute_job for '%s'", key)
            result = {
                "job": job.get("job"),
                "scope": job.get("scope"),
                "scheduled_time": job.get("scheduled_time"),
                "status": "failed",
                "error": str(exc),
            }

        result["execution_key"] = key
        if job.get("is_retry"):
            result["is_retry"] = True
            result["attempt_count"] = job.get("attempt_count", 1)

        pre_sync = job["job"] == "account_pre_sync"
        if pre_sync:
            pre_results[key] = None
        completed = datetime.now(KST) if is_journal else current_dt
        # Record outcome to persistent state
        if result.get("status") == "success":
            try:
                record_execution_success(
                    key=key,
                    now=completed,
                    details=result.get("details"),
                    state_path=state_path,
                )
            except Exception as exc:
                if is_journal:
                    result.update(status="failed", error="JOURNAL_STATE_UNVERIFIED")
                logger.error("Failed to record execution success for '%s': %s", key, exc)
            else:
                if pre_sync:
                    pre_results[key] = result.get("details")
        else:
            safe_err = sanitize_error_code(result.get("error") or "EXECUTION_FAILED")
            try:
                record_execution_failure(
                    key=key,
                    now=completed,
                    error_code=safe_err,
                    **({"journal_counts": result.get("details")} if is_journal else {}),
                    state_path=state_path,
                )
            except Exception as exc:
                if is_journal:
                    result.update(status="failed", error="JOURNAL_STATE_UNVERIFIED")
                logger.error("Failed to record execution failure for '%s': %s", key, exc)

        executed_jobs.append(result)

    return {
        "now": current_dt.isoformat(),
        "dry_run": False,
        "jobs": executed_jobs,
    }


def main(argv: list[str] | None = None) -> int:
    """CLI entry point for host every-minute contract."""
    parser = argparse.ArgumentParser(description="Wealth Automation Dispatcher")
    parser.add_argument(
        "--now",
        help="ISO format datetime override (e.g. 2026-09-21T09:00:00+09:00)",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Resolve due jobs without executing",
    )
    parser.add_argument(
        "--state-file",
        help="Custom execution state JSON file path",
    )
    args = parser.parse_args(argv)

    now = None
    if args.now:
        try:
            now = datetime.fromisoformat(args.now)
        except ValueError:
            sys.stderr.write("Invalid --now datetime format\n")
            return 2
        if now.tzinfo is None:
            sys.stderr.write("Timezone-aware datetime required for --now\n")
            return 2

    state_path = Path(args.state_file) if args.state_file else None

    try:
        result = asyncio.run(
            run_due_automation(
                now=now,
                dry_run=args.dry_run,
                state_path=state_path,
            )
        )
        print(json.dumps(result, ensure_ascii=False, indent=2))
        return 0
    except Exception as exc:
        logger.exception("Fatal dispatcher initialization failure")
        sys.stderr.write(f"Fatal dispatcher error: {exc}\n")
        return 1


if __name__ == "__main__":
    sys.exit(main())
