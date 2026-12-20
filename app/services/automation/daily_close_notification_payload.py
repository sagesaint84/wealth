"""Daily close notification formatting and provider payloads."""
from __future__ import annotations
from typing import Any


def _compact_daily_close_kakao(message: str) -> str:
    """Build a useful <=200 character Kakao summary from the full close message."""
    lines = [line.strip() for line in message.splitlines() if line.strip()]
    selected: list[str] = []
    for line in lines:
        candidate = "\n".join([*selected, line])
        if len(candidate) <= 200:
            selected.append(line)
            continue
        break
    compact = "\n".join(selected).strip()
    if compact:
        return compact
    raw = message.strip()
    return raw if len(raw) <= 200 else raw[:199].rstrip() + "…"


def _daily_close_provider_payload(
    *,
    sent: bool,
    status: str,
    retryable: bool = False,
    error: str | None = None,
) -> dict[str, Any]:
    """Compatibility payload used only by skip/fallback paths."""
    return {
        "sent": bool(sent),
        "status": status,
        "retryable": bool(retryable),
        "error": error,
    }
