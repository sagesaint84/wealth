from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from app.services.test_safety import assert_write_allowed

ALERT_STATE_VERSION = 1
ALERT_STATE_FILENAME = "dividend_intelligence_alert_state.json"
ALERT_STATE_RETENTION = 256

def _alert_state_path(username: str) -> Path:
    from app.services.user_manager import get_user_data_dir

    return get_user_data_dir(username) / ALERT_STATE_FILENAME

def _read_alert_state(username: str) -> dict[str, Any]:
    path = _alert_state_path(username)
    if not path.exists():
        return {"version": ALERT_STATE_VERSION, "sent_event_keys": [], "updated_at": None}
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, UnicodeError, json.JSONDecodeError):
        return {"version": ALERT_STATE_VERSION, "sent_event_keys": [], "updated_at": None}
    keys = raw.get("sent_event_keys") if isinstance(raw, dict) else None
    if not isinstance(raw, dict) or raw.get("version") != ALERT_STATE_VERSION or not isinstance(keys, list):
        return {"version": ALERT_STATE_VERSION, "sent_event_keys": [], "updated_at": None}
    return {
        "version": ALERT_STATE_VERSION,
        "sent_event_keys": [str(value) for value in keys if isinstance(value, str) and value.strip()][-ALERT_STATE_RETENTION:],
        "updated_at": raw.get("updated_at"),
    }

def _write_alert_state(username: str, state: dict[str, Any]) -> None:
    path = _alert_state_path(username)
    path.parent.mkdir(parents=True, exist_ok=True)
    assert_write_allowed(path)
    keys = list(dict.fromkeys(state.get("sent_event_keys") or []))[-ALERT_STATE_RETENTION:]
    payload = {
        "version": ALERT_STATE_VERSION,
        "sent_event_keys": keys,
        "updated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
    }
    temp = path.with_suffix(".tmp")
    try:
        temp.write_text(json.dumps(payload, ensure_ascii=False, indent=2, allow_nan=False), encoding="utf-8")
        temp.replace(path)
    except Exception:
        temp.unlink(missing_ok=True)
        raise
