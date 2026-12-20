"""Public login attempt projection and terminal process state."""
from __future__ import annotations

from typing import Any

def _safe_public(meta: dict[str, Any]) -> dict[str, Any]:
    """Return only fields safe for API exposure — no paths, PID, or output."""
    result = {
        "attempt_id": meta.get("attempt_id"),
        "owner": meta.get("owner"),
        "status": meta.get("status"),
        "started_at": meta.get("started_at"),
        "finished_at": meta.get("finished_at"),
        "error_code": meta.get("error_code"),
    }
    if meta.get("operation") == "extend":
        result.update(operation="extend", action=meta.get("action", "pending"),
                      server_expires_at=meta.get("server_expires_at"),
                      previous_expires_at=meta.get("previous_expires_at"),
                      active=meta.get("active", False), valid=meta.get("valid", False),
                      hours_remaining=meta.get("hours_remaining"),
                      extension_attempted=True,
                      extension_succeeded=meta.get("action") == "extended")
    return result


def _boundary_complete(meta: dict[str, Any]) -> bool:
    from app.services.toss_wts_auth_guard import user_login_dir
    from app.services.toss_wts_auth_process import boundary_complete
    return boundary_complete(user_login_dir(meta["owner"]), meta["attempt_id"],
                             meta["owner"], meta.get("_process_boundary"),
                             meta.get("_pid"), meta.get("_pid_start_time"))
