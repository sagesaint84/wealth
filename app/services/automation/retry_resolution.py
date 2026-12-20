"""Append eligible retries while preserving ownership and execution keys."""

def append_retry_jobs(due_jobs, current_dt, state_path, global_owner, registered_usernames, services):
    # 3. Check for retryable executions from state
    try:
        retryables = services.get_retryable_executions(current_dt, path=state_path)
    except Exception as exc:
        services.logger.warning("Failed to check retryable executions: %s", exc)
        retryables = []

    existing_keys = {j.get("execution_key") for j in due_jobs if j.get("execution_key")}

    for rec in retryables:
        key = rec.get("key")
        if not key or key in existing_keys:
            continue

        scope = rec.get("scope")
        job_type = rec.get("job")
        # Pre-sync has its own bounded fetch retry. Never replay it at close,
        # during daily-close catch-up, or after scheduler restart.
        if job_type == "account_pre_sync" or job_type in services.journal.MARKETS:
            continue

        if scope == "global":
            orig_owner = rec.get("owner") or global_owner
            if not orig_owner or orig_owner not in registered_usernames:
                services.logger.warning("Original global automation owner '%s' is not registered. Failing closed.", orig_owner)
                due_jobs.append({
                    "job": job_type,
                    "scope": "global",
                    "owner": orig_owner,
                    "scheduled_time": rec.get("scheduled_time"),
                    "execution_key": key,
                    "is_retry": True,
                    "attempt_count": rec.get("attempt_count", 1),
                    "status": "failed",
                    "error": "USER_NOT_REGISTERED",
                })
                existing_keys.add(key)
                continue

            due_jobs.append({
                "job": job_type,
                "scope": "global",
                "owner": orig_owner,
                "scheduled_time": rec.get("scheduled_time"),
                "execution_key": key,
                "is_retry": True,
                "attempt_count": rec.get("attempt_count", 1),
            })
            existing_keys.add(key)
        elif scope == "user":
            rec_user = rec.get("username")
            if rec_user and rec_user in registered_usernames:
                retry_job = {
                    "job": job_type,
                    "scope": "user",
                    "username": rec_user,
                    "scheduled_time": rec.get("scheduled_time"),
                    "execution_key": key,
                    "is_retry": True,
                    "attempt_count": rec.get("attempt_count", 1),
                }
                if rec.get("slot"):
                    retry_job["slot"] = rec["slot"]
                    if job_type == "ipo_reminder":
                        if "is_last_slot" in rec and rec["is_last_slot"] is not None:
                            retry_job["is_last_slot"] = bool(rec["is_last_slot"])
                        else:
                            try:
                                u_cfg = services.get_effective_settings(rec_user)
                                u_times = u_cfg.get("automation", {}).get("ipo_reminders", {}).get("times") or []
                                u_slots = [
                                    services.time_to_slot_id(t)
                                    for t in u_times
                                    if isinstance(t, str) and services._TIME.fullmatch(t)
                                ]
                                retry_job["is_last_slot"] = (rec["slot"] == max(u_slots)) if u_slots else False
                            except Exception:
                                retry_job["is_last_slot"] = False
                due_jobs.append(retry_job)
                existing_keys.add(key)

