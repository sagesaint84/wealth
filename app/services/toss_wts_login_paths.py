"""Private login paths and public login error types."""
from pathlib import Path


class TossLoginError(Exception):
    """Base error for Toss login operations."""

class TossLoginLockError(TossLoginError):
    """Another operation holds the lock, or active-op marker already exists."""

class TossLoginNotFoundError(TossLoginError):
    """attempt_id not found on disk (or does not belong to requesting user)."""

class TossLoginFlagUnverifiedError(TossLoginError):
    """_AUTH_LOGIN_FLAG_VERIFIED is False."""

class TossSessionAlreadyValidError(TossLoginError):
    """Session is already active+valid; must pass reauthenticate=True."""

class TossLoginAccessDeniedError(TossLoginError):
    """Requesting user does not own this attempt."""

def _meta_path(attempt_id: str, username: str) -> Path:
    """Per-user attempt metadata file."""
    from app.services.toss_wts_auth_guard import user_login_dir
    return user_login_dir(username) / f"{attempt_id}.json"

def _qr_path(attempt_id: str, username: str) -> Path:
    """Per-user QR PNG file."""
    from app.services.toss_wts_auth_guard import user_login_dir
    return user_login_dir(username) / f"{attempt_id}.qr.png"

def _user_config_dir(username: str) -> Path:
    """Per-user tossctl config directory."""
    from app.services.toss_wts_auth_guard import _user_toss_root
    return _user_toss_root(username) / "config"
