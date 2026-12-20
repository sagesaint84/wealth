"""Automation execution identity and safe error labels."""
from __future__ import annotations
from typing import Any


def build_execution_key(
    job: str,
    target_date: str,
    time_str: str,
    *,
    scope: str = "user",
    username: str | None = None,
    slot: str | None = None,
) -> str:
    """Generate deterministic execution key.

    Global: global:<job>:<YYYY-MM-DD>:<HHMM>
    User:   user:<username>:<job>:<YYYY-MM-DD>:<HHMM>

    Note: Global keys strictly omit automation_owner to prevent duplicate executions
    if the owner configuration changes.
    """
    raw_time = (slot or time_str).replace(":", "")
    if len(raw_time) == 4 and raw_time.isdigit():
        clean_time = raw_time
    else:
        parts = time_str.split(":")
        if len(parts) == 2 and parts[0].isdigit() and parts[1].isdigit():
            clean_time = f"{int(parts[0]):02d}{int(parts[1]):02d}"
        else:
            clean_time = "0000"

    if scope == "global":
        return f"global:{job}:{target_date}:{clean_time}"

    if not username:
        raise ValueError("username is required for user-scoped execution key")

    return f"user:{username}:{job}:{target_date}:{clean_time}"


def parse_execution_key(key: str) -> dict[str, str]:
    """Parse execution key components."""
    parts = key.split(":")
    if len(parts) == 4 and parts[0] == "global":
        return {
            "scope": "global",
            "job": parts[1],
            "scheduled_date": parts[2],
            "time_hhmm": parts[3],
        }
    if len(parts) == 5 and parts[0] == "user":
        return {
            "scope": "user",
            "username": parts[1],
            "job": parts[2],
            "scheduled_date": parts[3],
            "time_hhmm": parts[4],
        }
    raise ValueError(f"Invalid execution key format: {key}")


def sanitize_error_code(error: Any) -> str:
    """Map exception or error string to a bounded, secret-safe uppercase error code.

    Guarantees no tokens, chat IDs, file paths, or raw stack traces leak into state.
    """
    if not error:
        return "UNKNOWN_ERROR"
    s = str(error).strip()
    s_upper = s.upper()

    if s_upper in {"JOURNAL_PRE_SYNC_REQUIRED", "JOURNAL_WINDOW_CLOSED",
                   "ORDER_RATE_LIMITED", "ACCOUNT_SCOPE_CHANGED", "ORDER_PAGE_INCOMPLETE",
                   "JOURNAL_REVIEW_REQUIRED", "OPENAPI_REQUIRED", "ORDER_AUTH_CHANGED", "ORDER_ACCESS_DENIED",
                   "ORDER_READ_FAILED", "ORDER_FORMAT_INVALID", "ORDER_DETAIL_CHANGED",
                   "ORDER_SELECTION_CHANGED", "IDENTITY_HOLD", "SOURCE_CHANGED", "CONFLICT",
                   "DENIED", "WRITE_UNVERIFIED", "STORAGE_UNAVAILABLE", "FINANCIAL_STORAGE_BUSY", "JOURNAL_SETTINGS_BUSY"}:
        return s_upper
    if "NO_GLOBAL_AUTOMATION_OWNER" in s_upper:
        return "NO_GLOBAL_AUTOMATION_OWNER"
    if "IPO_REFRESH_ALREADY_RUNNING" in s_upper or "IPOREFRESHALREADYRUNNING" in s_upper:
        return "IPO_REFRESH_CONTENTION"
    if "IPO_NOTIFICATION_ALREADY_RUNNING" in s_upper or "IPONOTIFICATIONALREADYRUNNING" in s_upper:
        return "IPO_NOTIFICATION_CONTENTION"
    if "EXECUTION_STATE_LOCKED" in s_upper:
        return "EXECUTION_STATE_LOCKED"
    if "CORRUPT" in s_upper:
        return "SETTINGS_CORRUPT"
    if "DAILY_CLOSE_FAILED" in s_upper or "daily close failed" in s.lower():
        return "DAILY_CLOSE_FAILED"
    if "TIMEOUT" in s_upper:
        return "TIMEOUT"
    if "NOT_REGISTERED" in s_upper or "NOT REGISTERED" in s_upper or "INVALID_GLOBAL_AUTOMATION_OWNER" in s_upper:
        return "USER_NOT_REGISTERED"
    if "PERMISSION" in s_upper:
        return "PERMISSION_DENIED"
    if "CONNECTION" in s_upper or "NETWORK" in s_upper or "TELEGRAM" in s_upper:
        return "NETWORK_ERROR"

    return "EXECUTION_FAILED"
