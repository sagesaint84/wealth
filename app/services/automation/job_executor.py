"""Single-job execution for the automation dispatcher."""
from __future__ import annotations

from datetime import datetime
from typing import Any, Callable


async def execute_job(
    runtime,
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
    """Execute a single due job with error isolation and secret-safe result."""
    journal = runtime.journal
    process_scheduled_savings_contributions = runtime.process_scheduled_savings_contributions
    inspect = runtime.inspect
    asyncio = runtime.asyncio
    run_toss_session_maintenance = runtime.run_toss_session_maintenance
    logger = runtime.logger
    KST = runtime.KST
    refresh_ipo_market_enriched = runtime.refresh_ipo_market_enriched
    run_ipo_subscription_reminders = runtime.run_ipo_subscription_reminders
    run_ipo_listing_reminders = runtime.run_ipo_listing_reminders
    run_account_pre_sync_for_user = runtime.run_account_pre_sync_for_user
    run_daily_close_for_user = runtime.run_daily_close_for_user
    job_type = job.get("job")
    scheduled_time = job.get("scheduled_time")

    # Handle already-errored/unconfigured job descriptors
    if "status" in job:
        return dict(job)

    if job_type in journal.MARKETS:
        result = await journal.execute(job, now, job.get("_session_check"))
        # Fetch linked Toss realized P/L and income after the paired journal sync
        # finishes, so a single sync does not issue duplicate WTS collection calls.
        if (job_type == "journal_us" and result.get("status") == "success"
                and not job.get("skip_financial_collection")):
            try:
                from app.services.automation.mapped_realized import refresh_mapped_realized
                collected = await refresh_mapped_realized(
                    job["username"], now.astimezone(KST).date(), provider="toss")
                toss = (collected.get("providers") or {}).get("toss") or {}
                result.setdefault("details", {}).update({
                    "realized_imported": int(toss.get("pnl") or 0),
                    "income_imported": int(toss.get("income") or 0),
                    "financial_review": int(toss.get("review") or 0),
                    "financial_status": str(collected.get("status") or "skipped"),
                })
                # Keep the API-derived moving-average estimate private. Only expose
                # aggregate diagnostic counts in the automation result; canonical
                # WTS realized-P/L records remain untouched.
                try:
                    from app.services.automation.toss_income import read_link
                    from app.services.automation.toss_realized_shadow import refresh_shadow
                    account_id = (read_link(job["username"]) or {}).get("account_id")
                    shadow = (refresh_shadow(job["username"], account_id)
                              if account_id and toss.get("status") in ("success", "partial")
                              else {"status": "skipped"})
                    result.setdefault("details", {}).update({
                        "shadow_status": shadow.get("status", "failed"),
                        "shadow_compared": int(shadow.get("compared", 0)),
                        "shadow_different": int(shadow.get("different", 0)),
                        "shadow_incomplete": int(shadow.get("incomplete", shadow.get("seed_incomplete", 0))),
                    })
                except Exception:
                    result.setdefault("details", {}).update({
                        "shadow_status": "failed", "shadow_compared": 0,
                        "shadow_different": 0, "shadow_incomplete": 1,
                    })
            except Exception:
                # The journal has already been saved. Keep that success and expose
                # only a generic follow-up status without provider data.
                result.setdefault("details", {}).update({
                    "realized_imported": 0, "income_imported": 0, "financial_review": 1,
                    "financial_status": "failed",
                })
        return result

    if job_type == "savings_auto_contribution":
        result = {"job": job_type, "scope": "user", "username": job.get("username"),
                  "scheduled_time": scheduled_time}
        try:
            runner = savings_auto_runner or process_scheduled_savings_contributions
            if inspect.iscoroutinefunction(runner):
                res = await runner(job["username"], now=now)
            else:
                res = await asyncio.to_thread(runner, job["username"], now=now)
            result.update(status="success", details={
                key: res[key] for key in ("created_count", "created_ids", "skipped_count", "skipped_reasons")
                if key in res
            })
        except Exception:
            # Canonical validation/write failures must fail the claim, without secrets.
            result.update(status="failed", error="SAVINGS_AUTO_CONTRIBUTION_FAILED")
        return result

    if job_type == "toss_session_maintenance":
        owner = job.get("owner")
        scope = job.get("scope", "user")
        runner = toss_session_runner or run_toss_session_maintenance
        try:
            res = await asyncio.to_thread(runner, owner, now=now)
            detail_keys = (
                "action",
                "active",
                "valid",
                "server_expires_at",
                "hours_remaining",
                "extension_attempted",
                "extension_succeeded",
                "notification_status",
                "notification_dispatch_status",
                "notifications_sent_count",
                "error_code",
            )
            if res.get("action") in {"not_required", "extended"}:
                return {
                    "job": job_type,
                    "scope": scope,
                    "owner": owner,
                    "scheduled_time": scheduled_time,
                    "status": "success",
                    "details": {key: res.get(key) for key in detail_keys},
                }
            return {
                "job": job_type,
                "scope": scope,
                "owner": owner,
                "scheduled_time": scheduled_time,
                "status": "failed",
                "error": res.get("error_code") or "TOSS_SESSION_MAINTENANCE_FAILED",
                "details": {key: res.get(key) for key in detail_keys},
            }
        except Exception:
            logger.exception("Toss session maintenance failed")
            return {"job": job_type, "scope": scope, "owner": owner, "scheduled_time": scheduled_time, "status": "failed", "error": "TOSS_SESSION_MAINTENANCE_FAILED"}


    if job_type in ("ipo_refresh_morning", "ipo_refresh_evening"):
        owner = job.get("owner")
        target_date_str = now.astimezone(KST).date().isoformat()
        runner = ipo_refresh_runner or refresh_ipo_market_enriched
        try:
            if inspect.iscoroutinefunction(runner):
                res = await runner(username=owner, target_date_str=target_date_str)
            else:
                res = await asyncio.to_thread(runner, username=owner, target_date_str=target_date_str)

            sync_status = res.get("status")
            result = {
                "job": job_type,
                "scope": "global",
                "owner": owner,
                "scheduled_time": scheduled_time,
                "status": "success",
                "details": {
                    "total_ipos": res.get("total_ipos", 0),
                    "status": sync_status,
                },
            }
            if sync_status not in ("ok", "partial"):
                result.update(status="failed", error="IPO_MARKET_REFRESH_FAILED")
            return result
        except Exception as exc:
            logger.exception("Global IPO refresh job '%s' failed", job_type)
            return {
                "job": job_type,
                "scope": "global",
                "owner": owner,
                "scheduled_time": scheduled_time,
                "status": "failed",
                "error": str(exc),
            }

    if job_type == "ipo_reminder":
        username = job.get("username")
        slot = job.get("slot")
        is_last_slot = bool(job.get("is_last_slot"))
        today = now.astimezone(KST).date()
        runner = reminder_runner or run_ipo_subscription_reminders
        try:
            if inspect.iscoroutinefunction(runner):
                res = await runner(
                    username=username,
                    reminder_slot=slot,
                    today=today,
                    is_last_slot=is_last_slot,
                )
            else:
                res = await asyncio.to_thread(
                    runner,
                    username=username,
                    reminder_slot=slot,
                    today=today,
                    is_last_slot=is_last_slot,
                )

            return {
                "job": "ipo_reminder",
                "scope": "user",
                "username": username,
                "slot": slot,
                "scheduled_time": scheduled_time,
                "status": "success",
                "is_last_slot": is_last_slot,
                "details": {
                    "notifications_sent_count": res.get("notifications_sent_count", 0),
                    "eligible_ipos": res.get("eligible_ipos", 0),
                    "all_applied_count": res.get("all_applied_count", 0),
                },
            }

        except Exception as exc:
            logger.exception("IPO reminder job failed for '%s' slot %s", username, slot)
            return {
                "job": "ipo_reminder",
                "scope": "user",
                "username": username,
                "slot": slot,
                "scheduled_time": scheduled_time,
                "status": "failed",
                "error": str(exc),
            }

    if job_type == "ipo_listing_reminder":
        username = job.get("username")
        slot = job.get("slot")
        runner = listing_reminder_runner or run_ipo_listing_reminders
        try:
            kwargs = {"username": username, "reminder_slot": slot, "today": now.astimezone(KST).date()}
            res = await runner(**kwargs) if inspect.iscoroutinefunction(runner) else await asyncio.to_thread(runner, **kwargs)
            return {
                "job": job_type, "scope": "user", "username": username,
                "slot": slot, "scheduled_time": scheduled_time, "status": "success",
                "details": {key: res.get(key, 0) for key in ("notifications_sent_count", "eligible_ipos")},
            }
        except Exception as exc:
            logger.exception("IPO listing reminder job failed for '%s' slot %s", username, slot)
            return {"job": job_type, "scope": "user", "username": username,
                    "slot": slot, "scheduled_time": scheduled_time,
                    "status": "failed", "error": str(exc)}

    if job_type == "account_pre_sync":
        username = job.get("username")
        runner = account_pre_sync_runner or run_account_pre_sync_for_user
        try:
            if inspect.iscoroutinefunction(runner):
                res = await runner(username, now=now)
            else:
                res = await asyncio.to_thread(runner, username, now=now)
            return {
                "job": job_type, "scope": "user", "username": username,
                "scheduled_time": scheduled_time,
                "status": "success" if res.get("ok") else "failed",
                "details": {"completed_at": res.get("completed_at"),
                            "providers": res.get("providers", {})},
                **({} if res.get("ok") else {"error": "ACCOUNT_PRE_SYNC_FAILED"}),
            }
        except Exception:
            logger.warning("Account pre-sync failed for user")
            return {"job": job_type, "scope": "user", "username": username,
                    "scheduled_time": scheduled_time, "status": "failed",
                    "error": "ACCOUNT_PRE_SYNC_FAILED"}

    if job_type in ("holding_signals_kr", "holding_signals_us"):
        from app.services.holding_signals import send_holding_signal_alert
        result = {"job": job_type, "scope": "user", "username": job["username"],
                  "scheduled_time": scheduled_time}
        try:
            count = await send_holding_signal_alert(job["username"], job_type.rsplit("_", 1)[-1], now)
            result.update(status="success", details={"notifications_sent_count": count})
        except Exception:
            result.update(status="failed", error="HOLDING_SIGNALS_FAILED")
        return result

    if job_type == "daily_close":
        username = job.get("username")
        runner = daily_close_runner or run_daily_close_for_user
        try:
            if inspect.iscoroutinefunction(runner):
                res = await runner(username, now=now)
            else:
                res = await asyncio.to_thread(runner, username, now=now)

            if res.get("ok"):
                return {
                    "job": "daily_close",
                    "scope": "user",
                    "username": username,
                    "scheduled_time": scheduled_time,
                    "status": "success",
                    "details": {
                        "account_sync_quality": res.get("steps", {}).get("account_sync", {}).get("status"),
                        "telegram_sent": res.get("telegram_sent", False),
                        "notification_status": res.get("notification_status"),
                        "notification_dispatch_status": res.get(
                            "notification_dispatch_status"
                        ),
                        "notifications_sent_count": res.get(
                            "notifications_sent_count", 0
                        ),
                        "stock_record_saved": res.get("stock_record_saved", False),
                        "net_record_saved": res.get("net_record_saved", False),
                    },
                }
            else:
                return {
                    "job": "daily_close",
                    "scope": "user",
                    "username": username,
                    "scheduled_time": scheduled_time,
                    "status": "failed",
                    "error": res.get("error", "daily close failed"),
                    "failed_step": res.get("failed_step"),
                }
        except Exception as exc:
            logger.exception("Daily close job failed for '%s'", username)
            return {
                "job": "daily_close",
                "scope": "user",
                "username": username,
                "scheduled_time": scheduled_time,
                "status": "failed",
                "error": str(exc),
            }

    return {
        "job": job_type,
        "scope": job.get("scope", "unknown"),
        "scheduled_time": scheduled_time,
        "status": "failed",
        "error": f"Unknown job type: {job_type}",
    }
