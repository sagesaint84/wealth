"""Private attempt metadata file operations."""
from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Any
from app.services.toss_wts_login_paths import TossLoginNotFoundError


def write_attempt_meta(path: Path, meta: dict[str, Any], *, is_windows: bool) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    if not is_windows:
        try:
            os.chmod(str(path.parent), 0o700)
        except OSError:
            pass
    tmp = path.with_suffix(".tmp")
    try:
        tmp.write_text(
            json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8"
        )
        if not is_windows:
            try:
                os.chmod(str(tmp), 0o600)
            except OSError:
                pass
        tmp.replace(path)
    except Exception:
        tmp.unlink(missing_ok=True)
        raise


def read_attempt_meta(path: Path, attempt_id: str) -> dict[str, Any]:
    """Read attempt metadata for the given user.

    Raises ``TossLoginNotFoundError`` if not found (including wrong username).
    The path-namespacing means User B cannot read User A's attempts.
    """
    if not path.exists():
        raise TossLoginNotFoundError(attempt_id)
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise TossLoginNotFoundError(attempt_id) from exc
