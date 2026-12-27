from copy import deepcopy
from unittest.mock import patch

import pytest

from app.services.automation_preferences import apply_body_template
from app.services.notification_templates import CATALOG, catalog_for_ui, render_template, validate_templates
from app.services.notifications.models import NotificationEvent
from app.services.settings import SettingsValidationError, patch_settings


def defaults():
    return dict.fromkeys(CATALOG, "")


def test_catalog_fields_and_safe_render():
    catalog = catalog_for_ui()
    assert len([key for key in catalog if key.startswith("ipo_")]) == 10
    values = defaults()
    values["ipo_sub_start"] = "{name} 청약 · {price}"
    validate_templates(values)
    assert render_template("ipo_sub_start", {"name": "<기업>", "price": "12원"}, values, html=True) == "&lt;기업&gt; 청약 · 12원"
    assert render_template("ipo_sub_start", {}, defaults()) is None
    assert catalog["ipo_sub_start"]["samples"]["name"]


@pytest.mark.parametrize("value", ["{name.__class__}", "{name!r}", "{name:>10}", "{unknown}", "{", "x" * 2001])
def test_reject_invalid_template(value):
    values = defaults()
    values["ipo_sub_start"] = value
    with pytest.raises(ValueError):
        validate_templates(values)


def test_save_and_restore_template(tmp_path):
    path = tmp_path / "settings.json"
    result = patch_settings("alice", {"automation": {"notification_templates": {
        "ipo_sub_start": "{name} 청약 시작"}}}, path=path)
    assert result["automation"]["notification_templates"]["ipo_sub_start"] == "{name} 청약 시작"
    assert result["automation"]["notification_templates"]["ipo_sub_end"] == ""
    with pytest.raises(SettingsValidationError):
        patch_settings("alice", {"automation": {"notification_templates": {"ipo_sub_start": "{bad}"}}}, path=path)
    assert patch_settings("alice", {"automation": {"notification_templates": {"ipo_sub_start": ""}}}, path=path)["automation"]["notification_templates"]["ipo_sub_start"] == ""


def test_financial_template_and_daily_compact():
    values = defaults()
    values["financial_watch"] = "{owner}: {threshold} / {projected}"
    event = NotificationEvent("key", "financial_income_watch_reached", "original",
        metadata={"owner": "예시", "display_threshold_krw": 100, "projected_gross_screening_income_krw": 120})
    assert apply_body_template(event, values).body == "예시: 100원 / 120원"
    values["daily_close"] = "마감 알림\\n{body}"
    event = NotificationEvent("close", "daily_close_summary", "전체", metadata={"kakao_body": "요약"})
    result = apply_body_template(event, values)
    assert result.body.endswith("전체") and result.metadata["kakao_body"].endswith("요약")
    values["daily_close"] = "본문 삭제"
    with pytest.raises(ValueError):
        validate_templates(values)


def test_ipo_override_uses_user_settings():
    from app.services.notification_templates import render_ipo_override
    values = defaults()
    values["ipo_sub_start"] = "{name} 시작"
    with patch("app.services.settings.get_effective_settings", return_value={"automation": {"notification_templates": values}}):
        assert render_ipo_override("alice", "ipo_sub_start", {"name": "예시"}, "기존") == "예시 시작"
        assert render_ipo_override("alice", "ipo_sub_end", {}, "기존") == "기존"
