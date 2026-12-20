"""Validate private QR confirmation against the current QR file."""
import json
import hashlib
from pathlib import Path


def read_confirmation(path: Path, qr_path: Path, *, is_windows: bool) -> dict[str, str]:
    """Called only after owner authorization; never put IPC contents in errors."""
    try:
        if path.is_symlink() or path.stat().st_size > 2048:
            return {}
        if not is_windows and path.stat().st_mode & 0o077:
            return {}
        data = json.loads(path.read_text(encoding="utf-8"))
        letter, digest = data.get("answer_letter"), data.get("qr_sha256")
        if not isinstance(letter, str) or not (1 <= len(letter) <= 8) or not letter.isalnum():
            return {}
        actual = hashlib.sha256(qr_path.read_bytes()).hexdigest()
        if digest != actual:
            return {}
        return {"answer_letter": letter, "qr_revision": actual}
    except (OSError, ValueError, AttributeError, UnicodeError):
        return {}
