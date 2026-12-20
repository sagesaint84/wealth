"""Shared subprocess watcher registry for login attempts."""
from __future__ import annotations

import subprocess
import threading
from typing import Any

# ---------------------------------------------------------------------------
# Process watcher registry (prevents zombie processes)
# ---------------------------------------------------------------------------
# Maps attempt_id -> {"reaped": bool, "exit_code": int | None}
# attempt_ids are UUIDs (globally unique) so no username prefix needed.
_watcher_registry: dict[str, dict[str, Any]] = {}
_watcher_lock = threading.Lock()


def _start_watcher(attempt_id: str, proc: subprocess.Popen) -> None:
    """Start a daemon thread that reaps the child and records its exit code.

    Prevents zombie processes: once proc.wait() returns the OS reclaims the
    process table entry so os.kill(pid, 0) correctly raises ProcessLookupError.
    """
    with _watcher_lock:
        _watcher_registry[attempt_id] = {"reaped": False, "exit_code": None}

    def _watch() -> None:
        try:
            exit_code = proc.wait()
        except Exception:
            # Failed wait is not proof that the process or its children exited.
            return
        with _watcher_lock:
            # Tombstone-safe: only update if entry still exists.
            # _terminal_cleanup may have already popped it; do NOT re-create it,
            # as that would permanently leak memory and confuse future state checks.
            if attempt_id in _watcher_registry:
                _watcher_registry[attempt_id] = {"reaped": True, "exit_code": exit_code}

    t = threading.Thread(
        target=_watch,
        daemon=True,
        name=f"toss-login-watcher-{attempt_id[:8]}",
    )
    t.start()


def _is_process_reaped(attempt_id: str) -> bool | None:
    """Return True=reaped, False=still running, None=unknown (server restart)."""
    with _watcher_lock:
        info = _watcher_registry.get(attempt_id)
    if info is None:
        return None  # Server restarted; init will adopt and reap orphan zombies
    return info["reaped"]
