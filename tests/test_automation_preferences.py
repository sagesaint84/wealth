from copy import deepcopy

import pytest

from app.services.automation_preferences import (
    STARTUP_DEFAULTS, TEXT_DEFAULTS, apply_notification_text, validate_preferences,
)
from app.services.notifications.models import NotificationEvent
from app.services.settings import _validate, default_settings, patch_settings, SettingsValidationError


def test_legacy_settings_keep_startup_defaults():
    legacy = default_settings()
    del legacy["automation"]["startup_refresh"]
    del legacy["automation"]["notification_text"]
    result = _validate(legacy)["automation"]
    assert result["startup_refresh"] == STARTUP_DEFAULTS
    assert result["notification_text"] == TEXT_DEFAULTS


def test_legacy_snapshot_switch_preserves_both_record_choices():
    legacy = default_settings()
    del legacy["automation"]["startup_refresh"]["stock_record"]
    legacy["automation"]["startup_refresh"]["snapshot"] = False
    result = _validate(legacy)["automation"]["startup_refresh"]
    assert result["stock_record"] is False and result["snapshot"] is False
    result["stock_record"] = True
    assert _validate(legacy)["automation"]["startup_refresh"]["stock_record"] is False


def test_preferences_save_and_validation(tmp_path):
    path = tmp_path / "settings.json"
    result = patch_settings("alice", {"automation": {
        "startup_refresh": {"prices": False},
        "notification_text": {"daily_close": {"before": "마감 확인"}},
    }}, path=path)
    assert result["automation"]["startup_refresh"]["prices"] is False
    assert result["automation"]["notification_text"]["daily_close"]["before"] == "마감 확인"
    with pytest.raises(SettingsValidationError):
        patch_settings("alice", {"automation": {"startup_refresh": {"prices": "false"}}}, path=path)
    with pytest.raises(SettingsValidationError):
        patch_settings("alice", {"automation": {"notification_text": {"ipo": {"before": "x" * 501}}}}, path=path)


def test_generated_content_and_security_events_preserved():
    texts = deepcopy(TEXT_DEFAULTS)
    texts["daily_close"] = {"before": "<확인>", "after": "끝"}
    event = NotificationEvent("close", "daily_close_summary", "<b>₩123</b>",
                              parse_mode="HTML", metadata={"kakao_body": "₩123"})
    changed = apply_notification_text(event, texts)
    assert changed.body == "&lt;확인&gt;\n<b>₩123</b>\n끝"
    assert changed.metadata["kakao_body"] == "&lt;확인&gt;\n₩123\n끝"
    security = NotificationEvent("security", "toss_wts_session_invalid", "원문")
    assert apply_notification_text(security, texts) is security
    long = NotificationEvent("close2", "daily_close_summary", "원문", metadata={"kakao_body": "x" * 199})
    assert apply_notification_text(long, texts).metadata["kakao_body"] == "x" * 199
