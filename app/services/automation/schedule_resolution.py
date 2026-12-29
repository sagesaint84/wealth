"""Implementation delegated by the public service facade.

Runtime service references retain existing integration hooks.
"""
from __future__ import annotations

def resolve_global_automation_owner(*, registered_usernames):
    """Deterministically resolve the single global automation owner.

    Precedence:
    1. Stored system settings automation_owner (highest priority).
    2. Optional / legacy environment fallback WEALTH_AUTOMATION_OWNER.
    3. If unconfigured or unregistered, returns None (no silent fallback).
    (Never uses telegram_webhook_owner, users[0], or hardcoded names).
    """
    import app.services.automation.dispatcher as services
    if registered_usernames is None:
        registered_usernames = {
            u["username"]
            for u in services.list_users()
            if isinstance(u, dict) and u.get("username")
        }

    try:
        sys_settings = services.get_effective_system_settings()
        owner = sys_settings.get("automation_owner")
        source = sys_settings.get("automation_owner_source")

        if not owner or source == "none":
            return None

        if owner not in registered_usernames:
            if source == "stored":
                services.logger.warning(
                    "Stored automation_owner '%s' is not in registered users (INVALID_GLOBAL_AUTOMATION_OWNER). Failing closed.",
                    owner,
                )
            else:
                services.logger.warning(
                    "Environment WEALTH_AUTOMATION_OWNER '%s' is not in registered users. Failing closed.",
                    owner,
                )
            return None

        return owner
    except Exception as exc:
        services.logger.warning("Failed to read system settings for automation owner: %s", exc)
        return None


def resolve_due_jobs(now, *, state_path):
    """Resolve which automation jobs are due at the given exact minute, including retries.

    Pure, side-effect-free function.
    Deterministic order:
    1. Global IPO refresh jobs (morning, evening)
    2. User-scoped jobs (sorted by username, then reminders, then daily close)
    3. Retryable failed or stale jobs from execution state
    """
    import app.services.automation.dispatcher as services
    if now is None:
        current_dt = services.datetime.now(services.KST)
    else:
        if now.tzinfo is None:
            raise ValueError("Timezone-aware datetime required for schedule resolution")
        current_dt = now.astimezone(services.KST)

    current_time_str = current_dt.strftime("%H:%M")
    current_date_str = current_dt.strftime("%Y-%m-%d")

    # Retrieve valid registered users only
    users = services.list_users()
    registered_usernames = {
        u["username"]
        for u in users
        if isinstance(u, dict) and u.get("username")
    }

    due_jobs: list[dict[str, Any]] = []

    # 1. Global Jobs: IPO refresh and Toss session maintenance
    global_owner = services.resolve_global_automation_owner(
        registered_usernames=registered_usernames
    )

    try:
        from app.services.system_settings import resolve_toss_wts_settings as _resolve_toss_cfg
        toss_cfg = _resolve_toss_cfg()
        toss_time = toss_cfg.get("session_check_time", "20:55")
        if toss_cfg.get("session_check_enabled") is True and toss_time == current_time_str:
            # Per-user toss_session_maintenance: one job per registered user.
            # Respects allowed_users allowlist: empty list = all users allowed.
            allowed = set(toss_cfg.get("allowed_users") or [])
            for _u in users:
                _uname = _u.get("username", "") if isinstance(_u, dict) else ""
                if not _uname:
                    continue
                if allowed and _uname not in allowed:
                    continue
                # Automatic extension is an opt-in of the owner of this
                # session.  The system setting is only the global feature
                # gate; it must never schedule every registered user.
                try:
                    if not services.get_effective_settings(_uname).get("toss_wts", {}).get("session_check_enabled", False):
                        continue
                except Exception:
                    services.logger.warning("Failed to load Toss session preference for user '%s'", _uname)
                    continue
                due_jobs.append({
                    "job": "toss_session_maintenance",
                    "scope": "user",
                    "owner": _uname,
                    "scheduled_time": toss_time,
                    "retryable": False,
                    "execution_key": services.build_execution_key(
                        job="toss_session_maintenance",
                        target_date=current_date_str,
                        time_str=toss_time,
                        scope="user",
                        username=_uname,
                    ),
                })
    except Exception:
        services.logger.warning("Failed to resolve Toss session maintenance settings")


    if global_owner is not None:
        try:
            owner_settings = services.get_effective_settings(global_owner)
            automation = owner_settings.get("automation") or {}
            morning = automation.get("ipo_refresh_morning") or {}
            if morning.get("enabled") and morning.get("time") == current_time_str:
                m_time = morning.get("time")
                due_jobs.append({
                    "job": "ipo_refresh_morning",
                    "scope": "global",
                    "owner": global_owner,
                    "scheduled_time": m_time,
                    "execution_key": services.build_execution_key(
                        job="ipo_refresh_morning",
                        target_date=current_date_str,
                        time_str=m_time,
                        scope="global",
                    ),
                })

            evening = automation.get("ipo_refresh_evening") or {}
            if evening.get("enabled") and evening.get("time") == current_time_str:
                e_time = evening.get("time")
                due_jobs.append({
                    "job": "ipo_refresh_evening",
                    "scope": "global",
                    "owner": global_owner,
                    "scheduled_time": e_time,
                    "execution_key": services.build_execution_key(
                        job="ipo_refresh_evening",
                        target_date=current_date_str,
                        time_str=e_time,
                        scope="global",
                    ),
                })
        except Exception as exc:
            services.logger.error("Failed to load global owner '%s' settings: %s", global_owner, exc)
            due_jobs.append({
                "job": "global_settings_resolution",
                "scope": "global",
                "owner": global_owner,
                "scheduled_time": current_time_str,
                "status": "failed",
                "error": f"Failed to load global automation owner settings: {exc}",
            })
    else:
        # If owner is absent and time matches default schedule, report unconfigured
        if current_time_str == "07:30":
            due_jobs.append({
                "job": "ipo_refresh_morning",
                "scope": "global",
                "owner": None,
                "scheduled_time": "07:30",
                "status": "unconfigured",
                "error": "NO_GLOBAL_AUTOMATION_OWNER",
            })
        elif current_time_str == "18:30":
            due_jobs.append({
                "job": "ipo_refresh_evening",
                "scope": "global",
                "owner": None,
                "scheduled_time": "18:30",
                "status": "unconfigured",
                "error": "NO_GLOBAL_AUTOMATION_OWNER",
            })

    # 2. Per-User Jobs (sorted deterministically by username)
    sorted_users = sorted(
        [u for u in users if isinstance(u, dict) and u.get("username")],
        key=lambda u: str(u.get("username", "")),
    )

    for user_item in sorted_users:
        username = user_item["username"]
        # Product opt-in lives in portfolio.json; no user schedule/config override.
        if current_time_str == services.SAVINGS_AUTO_CONTRIBUTION_TIME:
            due_jobs.append({
                "job": "savings_auto_contribution", "scope": "user", "username": username,
                "scheduled_time": services.SAVINGS_AUTO_CONTRIBUTION_TIME,
                "execution_key": services.build_execution_key(
                    job="savings_auto_contribution", target_date=current_date_str,
                    time_str=services.SAVINGS_AUTO_CONTRIBUTION_TIME, scope="user", username=username,
                ),
            })
        try:
            user_settings = services.get_effective_settings(username)
        except Exception as exc:
            services.logger.error("Corrupt settings for user '%s': %s", username, exc)
            due_jobs.append({
                "job": "user_settings_resolution",
                "scope": "user",
                "username": username,
                "scheduled_time": current_time_str,
                "status": "failed",
                "error": f"Failed to load user settings: {exc}",
            })
            continue

        automation = user_settings.get("automation") or {}

        signals = automation.get("holding_signals") or {}
        if any(signals.get("notify", {}).values()) or signals.get("weekly_alert") or signals.get("monthly_alert"):
            for region in ("kr", "us"):
                if signals.get(f"{region}_time") != current_time_str:
                    continue
                job = f"holding_signals_{region}"
                due_jobs.append({
                    "job": job, "scope": "user", "username": username,
                    "scheduled_time": current_time_str,
                    "execution_key": services.build_execution_key(
                        job=job, target_date=current_date_str, time_str=current_time_str,
                        scope="user", username=username),
                })

        # 2a. IPO reminders
        reminders_cfg = automation.get("ipo_reminders") or {}
        if reminders_cfg.get("enabled"):
            times = reminders_cfg.get("times") or []
            if current_time_str in times:
                slot = services.time_to_slot_id(current_time_str)
                configured_slots = [
                    services.time_to_slot_id(t)
                    for t in times
                    if isinstance(t, str) and services._TIME.fullmatch(t)
                ]
                is_last = (slot == max(configured_slots)) if configured_slots else False
                due_jobs.append({
                    "job": "ipo_reminder",
                    "scope": "user",
                    "username": username,
                    "slot": slot,
                    "scheduled_time": current_time_str,
                    "is_last_slot": is_last,
                    "execution_key": services.build_execution_key(
                        job="ipo_reminder",
                        target_date=current_date_str,
                        time_str=slot,
                        scope="user",
                        username=username,
                        slot=slot,
                    ),
                })

        # 2b. IPO listing-day reminders
        listing_cfg = automation.get("ipo_listing_reminders") or {}
        if listing_cfg.get("enabled") and current_time_str in (listing_cfg.get("times") or []):
            slot = services.time_to_slot_id(current_time_str)
            due_jobs.append({
                "job": "ipo_listing_reminder",
                "scope": "user",
                "username": username,
                "slot": slot,
                "scheduled_time": current_time_str,
                "execution_key": services.build_execution_key(
                    job="ipo_listing_reminder", target_date=current_date_str,
                    time_str=slot, scope="user", username=username, slot=slot,
                ),
            })

        # 2c. Daily close
        daily_close_cfg = automation.get("daily_close") or {}
        if daily_close_cfg.get("enabled"):
            close_time = daily_close_cfg.get("time")
            pre_time = services.account_pre_sync_time(daily_close_cfg)
            if pre_time == current_time_str:
                due_jobs.append({
                    "job": "account_pre_sync", "scope": "user", "username": username,
                    "scheduled_time": pre_time,
                    "execution_key": services.build_execution_key(
                        job="account_pre_sync", target_date=current_date_str,
                        time_str=pre_time, scope="user", username=username,
                    ),
                })
            if close_time == current_time_str:
                due_jobs.append({
                    "job": "daily_close",
                    "scope": "user",
                    "username": username,
                    "scheduled_time": close_time,
                    "execution_key": services.build_execution_key(
                        job="daily_close",
                        target_date=current_date_str,
                        time_str=close_time,
                        scope="user",
                        username=username,
                    ),
                })

        due_jobs.extend(services.journal.jobs(user_item, services.journal_schedule(
            automation, user_item.get("id")), current_dt))

    from app.services.automation.retry_resolution import append_retry_jobs
    append_retry_jobs(due_jobs, current_dt, state_path, global_owner, registered_usernames, services)

    return due_jobs
