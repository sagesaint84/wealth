"""Implementation delegated by the public service facade.

Runtime service references retain existing integration hooks.
"""
from __future__ import annotations

def _start_toss_auth(settings, *, username, reauthenticate, now_provider, _popen, operation):
    """Start a per-user background ``tossctl auth login`` attempt.

    Verified tossctl v0.50.3 argv (shell=False):
        <executable> --config-dir <user_config_dir>
        auth login --headless --link --qr-output <qr_path>

    ``username`` is the authenticated Wealth user (from session, never from
    request body).  The attempt is stored under the user's private directory.

    Raises
    ------
    TossLoginFlagUnverifiedError   _AUTH_LOGIN_FLAG_VERIFIED is False.
    TossLoginError                 Toss WTS is disabled or spawn failed.
    TossSessionAlreadyValidError   Session active+valid, reauthenticate=False.
    TossLoginLockError             Active-op marker exists, or lock busy.
    """
    import app.services.toss_wts_login as services
    if operation not in {"login", "extend"} or operation == "extend" and not services._IS_LINUX:
        raise services.TossLoginError("AUTH_PROCESS_BOUNDARY_UNAVAILABLE")
    if operation == "login" and not services._AUTH_LOGIN_FLAG_VERIFIED:
        raise services.TossLoginFlagUnverifiedError(
            "tossctl auth login QR output flag has not been verified. "
            "Run: docker exec wealth /opt/toss-wts/tossctl auth login --help"
        )
    if not settings.get("enabled"):
        raise services.TossLoginError("Toss WTS is not enabled")

    # Validate username early (path-traversal protection)
    from app.services.toss_wts_auth_guard import (
        _validate_username,
        auth_operation_lock,
        check_active_login_operation,
        write_active_op_marker,
        get_pid_start_time,
        TossAuthOperationBusyError,
    )
    _validate_username(username)  # raises ValueError on invalid input

    attempt_id = str(services.uuid.uuid4())
    started_at = services._kst_now(now_provider).isoformat()

    # Per-user config dir (derived from username, not from global settings)
    user_config_dir = services._user_config_dir(username)

    try:
        with auth_operation_lock(username, acquire_timeout_seconds=5.0):
            # Reject if another login is already active FOR THIS USER (marker exists)
            if check_active_login_operation(username):
                raise services.TossLoginLockError(
                    "TOSS_AUTH_OPERATION_BUSY: another login attempt is already active"
                )

            before = None
            if operation == "extend":
                # Recheck global enable/allowlist and status under the common lock.
                settings = services._resolve_settings()
                permitted = settings.get("allowed_users") or []
                if not settings.get("enabled") or permitted and username not in permitted:
                    raise services.TossLoginError("TOSS_WTS_NOT_ALLOWED")
                from app.services.toss_wts_session import get_toss_session_status
                before = get_toss_session_status(username=username, settings=settings)
                if before.get("error_code") or not before["active"] or not before["valid"]:
                    return {**before, "action": "reauth_required" if before.get("error_code") in {
                        "SESSION_MISSING", "CONFIG_DIR_MISSING", "SESSION_INACTIVE", "SESSION_INVALID"
                    } else "status_failed", "extension_attempted": False, "extension_succeeded": False}
                if before["hours_remaining"] > settings["session_extend_threshold_hours"]:
                    return {**before, "action": "not_required", "extension_attempted": False, "extension_succeeded": False}

            # TOCTOU-safe re-auth check INSIDE lock (per-user)
            if operation == "login" and not reauthenticate:
                try:
                    from app.services.toss_wts_session import get_toss_session_status
                    current = get_toss_session_status(username=username, settings=settings)
                    if current.get("active") and current.get("valid"):
                        raise services.TossSessionAlreadyValidError(
                            "TOSS_SESSION_ALREADY_VALID: session is already active and valid. "
                            "Pass reauthenticate=True to force re-authentication."
                        )
                except (services.TossSessionAlreadyValidError, services.TossLoginLockError):
                    raise
                except Exception:
                    pass

            # Bootstrap the per-user tossctl config directory before spawning.
            # New users/servers must not depend on a pre-existing global config dir.
            try:
                user_config_dir.mkdir(parents=True, exist_ok=True)
                if not services._IS_WINDOWS:
                    try:
                        services.os.chmod(str(user_config_dir), 0o700)
                    except OSError:
                        pass
            except OSError as exc:
                raise services.TossLoginError("AUTH_LOGIN_CONFIG_DIR_FAILED") from exc

            # Prepare QR output path (per-user)
            qr = services._qr_path(attempt_id, username)
            qr.parent.mkdir(parents=True, exist_ok=True)
            if not services._IS_WINDOWS:
                try:
                    services.os.chmod(str(qr.parent), 0o700)
                except OSError:
                    pass

            # Verified v0.50.3 argv — uses per-user config-dir
            argv = [
                str(settings["executable"]),
                "--config-dir", str(user_config_dir),
                "auth", "login",
                "--headless",
                "--link",
                services._AUTH_LOGIN_QR_FLAG, str(qr),
            ]
            max_seconds = services.LOGIN_ATTEMPT_MAX_SECONDS
            if operation == "extend":
                max_seconds = int(settings["session_extend_timeout_seconds"]) + 15
                argv = [str(settings["executable"]), "--config-dir", str(user_config_dir),
                        "auth", "extend", "--if-expiring", f"{settings['session_extend_threshold_hours']}h",
                        "--timeout", f"{settings['session_extend_timeout_seconds']}s"]
            boundary = None
            try:
                if not services._IS_WINDOWS:
                    services.os.chmod(str(qr.parent), 0o700)
                auth_env = services.os.environ.copy()
                if operation == "login":
                    auth_env["TOSSCTL_AUTH_CONFIRMATION_FILE"] = str(services._confirmation_path(attempt_id, username))
                else:
                    auth_env.pop("TOSSCTL_AUTH_CONFIRMATION_FILE", None)
                auth_env["TOSSCTL_AUTH_HELPER_QUIET"] = "1"
                launch_argv = argv
                if services._IS_LINUX:
                    from app.services.toss_wts_auth_process import BOUNDARY_KIND, boot_id, receipt_path
                    boundary = {"kind": BOUNDARY_KIND, "token": services.uuid.uuid4().hex, "boot_id": boot_id()}
                    # Reserve BEFORE spawn, protecting the server-crash window.
                    write_active_op_marker(username, attempt_id, 0, started_at,
                                           process_boundary=boundary,
                                           **({"operation": "extend"} if operation == "extend" else {}))
                    context = {
                        **boundary, "attempt_id": attempt_id, "owner": username,
                    }
                    if operation == "extend":
                        context.update(operation="extend", max_seconds=max_seconds)
                    auth_env["TOSSCTL_AUTH_PROCESS_CONTEXT"] = services.json.dumps(context)
                    auth_env["TOSSCTL_AUTH_PROCESS_RECEIPT"] = str(receipt_path(qr.parent, attempt_id))
                    launch_argv = [services.sys.executable, str(services.Path(services.__file__).with_name("toss_wts_auth_process.py")), *argv]
            except OSError as exc:
                # Preparation/marker I/O failure is not a confirmed spawn failure.
                raise services.TossLoginError("AUTH_LOGIN_SPAWN_FAILED") from exc

            try:
                proc = _popen(
                    launch_argv,
                    shell=False,
                    stdin=services.subprocess.DEVNULL,
                    stdout=services.subprocess.DEVNULL,
                    stderr=services.subprocess.DEVNULL,
                    env=auth_env,
                )
            except OSError as exc:
                if boundary is not None and exc.errno in services._DEFINITE_SPAWN_FAILURE_ERRNOS:
                    from app.services.toss_wts_auth_guard import _release_unspawned_reservation_locked
                    _release_unspawned_reservation_locked(
                        username, attempt_id, token=boundary["token"], boot_id=boundary["boot_id"],
                    )
                # No raw executable/argv or exception message in the exposed error.
                raise services.TossLoginError("AUTH_LOGIN_SPAWN_FAILED") from None

            # Write marker and meta BEFORE releasing lock.
            # Rollback spawned process if either write fails.
            pid_start_time = get_pid_start_time(proc.pid)
            try:
                if boundary is None:
                    write_active_op_marker(username, attempt_id, proc.pid, started_at)
                else:
                    write_active_op_marker(username, attempt_id, proc.pid, started_at,
                                           process_boundary=boundary, process_start=pid_start_time,
                                           **({"operation": "extend"} if operation == "extend" else {}))
                meta: dict[str, Any] = {
                    "attempt_id": attempt_id,
                    "owner": username,
                    "status": services.STATUS_PENDING,
                    "started_at": started_at,
                    "finished_at": None,
                    "error_code": None,
                    "_pid": proc.pid,
                    "_pid_start_time": pid_start_time,
                }
                if boundary is not None:
                    meta["_process_boundary"] = boundary
                if operation == "extend":
                    meta.update(operation="extend", action="pending", _max_seconds=max_seconds,
                                previous_expires_at=before["server_expires_at"])
                services._write_meta(attempt_id, username, meta)
                if operation == "extend":
                    from app.services.toss_wts_auth_process import atomic_private_json
                    atomic_private_json(qr.parent / "extension-latest.json", {"attempt_id": attempt_id, "owner": username})
            except Exception as setup_exc:
                if boundary is None:
                    services._rollback_spawn(attempt_id, username, proc)
                else:
                    services._rollback_spawn(attempt_id, username, proc, process_boundary=boundary,
                                    expected_start_time=pid_start_time)
                raise services.TossLoginError("AUTH_LOGIN_SETUP_FAILED") from setup_exc

            # Start watcher AFTER meta is successfully written
            services._start_watcher(attempt_id, proc)
            # Lock released here; durable marker stays for attempt lifetime

    except TossAuthOperationBusyError as exc:
        raise services.TossLoginLockError(f"TOSS_AUTH_OPERATION_BUSY: {exc}") from exc

    return attempt_id
