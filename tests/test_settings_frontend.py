
from tests.css_source import read_css
import unittest
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
INDEX_HTML = (ROOT / "app/static/index.html").read_text(encoding="utf-8")
HTML = (ROOT / "app/static/wealth-settings-surface.js").read_text(encoding="utf-8") + (ROOT / "app/static/wealth-settings-panels.js").read_text(encoding="utf-8")
JS = (ROOT / "app/static/wealth-settings.js").read_text(encoding="utf-8")
AUTOMATION_JS = (ROOT / "app/static/wealth-settings-automation.js").read_text(encoding="utf-8")
TELEGRAM_JS = (ROOT / "app/static/wealth-settings-telegram.js").read_text(encoding="utf-8")
DISCORD_JS = (ROOT / "app/static/wealth-settings-discord.js").read_text(encoding="utf-8")
KAKAO_JS = (ROOT / "app/static/wealth-settings-kakao.js").read_text(encoding="utf-8")
TOSS_JS = (ROOT / "app/static/wealth-settings-toss-session.js").read_text(encoding="utf-8")
SYSTEM_JS = (ROOT / "app/static/wealth-settings-system.js").read_text(encoding="utf-8")
HISTORY_JS = (ROOT / "app/static/wealth-settings-notification-history.js").read_text(encoding="utf-8")
CSS = read_css((ROOT / "app/static/wealth-overrides.css"))
LAYOUT_JS = (ROOT / "app/static/wealth-layout.js").read_text(encoding="utf-8")


def test_settings_entry_surface_and_module_are_wired():
    wealth_js = (ROOT / "app/static/wealth.js").read_text(encoding="utf-8")
    production = INDEX_HTML + HTML + JS + AUTOMATION_JS + HISTORY_JS + TELEGRAM_JS + DISCORD_JS + KAKAO_JS + TOSS_JS + SYSTEM_JS + LAYOUT_JS + wealth_js
    for retired in ("userOpenApiModal", "notificationSettingsDialog", "userOpenApiBtn",
                    "notificationSettingsBtn", "openUserOpenApiModal", "openNotificationSettings",
                    "_openUserOpenApiModalBeforeKrx"):
        assert retired not in production
    assert 'role="tablist"' in HTML
    assert 'id="settingsApiPanel"' in HTML
    assert 'id="settingsNotificationsPanel"' in HTML
    assert "window.WealthSettingsSurfaceMarkup()" in LAYOUT_JS
    assert INDEX_HTML.index('wealth-settings-panels.js') < INDEX_HTML.index('wealth-settings-surface.js')
    assert INDEX_HTML.index('wealth-settings-surface.js') < INDEX_HTML.index('wealth-layout.js')
    assert '/static/wealth-settings.js?v=' in INDEX_HTML
    for owner in (
        "wealth-settings-notification-history.js", "wealth-settings-automation.js",
        "wealth-settings-telegram.js", "wealth-settings-discord.js", "wealth-settings-kakao.js",
        "wealth-settings-toss-session.js", "wealth-settings-system.js",
    ):
        assert INDEX_HTML.index(owner) < INDEX_HTML.index("wealth-settings.js")
    assert 'id="topbarFamilyBtn"' in HTML
    assert "move('topbarFamilyBtn'" not in LAYOUT_JS


def test_settings_legacy_card_is_absent_from_initial_html():
    assert '<section data-wealth-page="settings" aria-label="설정" hidden=""><script>WealthWorkspaceRoute.select(document.currentScript.parentElement);</script></section>' in INDEX_HTML
    assert 'id="settingsAccountIdentity"><article class="wealth-settings-card"' in HTML
    assert "document.getElementById('settingsAccountIdentity').append(settingsCard)" not in LAYOUT_JS
    assert "settingsHash.startsWith('settings/')" in LAYOUT_JS
    assert "panel.hidden = panel.dataset.settingsPanel !== initialSettingsTab" in LAYOUT_JS


def test_settings_uses_existing_api_contract_only():
    for endpoint in (
        "/api/settings/notifications",
        "/api/settings/automation",
        "/api/settings/system",
        "/api/settings/toss-wts",
    ):
        assert endpoint in JS
    assert "api('/api/settings/system', {" in SYSTEM_JS
    assert "/api/settings/toss-wts/status" in TOSS_JS
    for endpoint in (
        "/api/settings/telegram/secrets",
        "/api/settings/telegram/status",
        "/api/settings/telegram/test",
        "/api/settings/telegram/webhook/connect",
        "/api/settings/telegram/webhook/disconnect",
    ):
        assert endpoint in TELEGRAM_JS
    for source in (JS, TELEGRAM_JS):
        assert "setWebhook" not in source and "getWebhookInfo" not in source


def test_secret_values_are_never_rendered_or_persisted():
    assert ".value = telegram.bot_token" not in TELEGRAM_JS
    assert ".value = telegram.webhook_secret" not in TELEGRAM_JS
    for source in (JS, TELEGRAM_JS):
        assert "localStorage" not in source and "sessionStorage" not in source
        assert "console." not in source
    assert 'autocomplete="new-password"' in HTML
    assert "settingsBotToken').value = ''" in TELEGRAM_JS
    assert "settingsWebhookSecret').value = ''" in TELEGRAM_JS
    assert "if (botToken) secretPatch.bot_token" in TELEGRAM_JS
    assert "if (webhookSecret) secretPatch.webhook_secret" in TELEGRAM_JS


def test_secret_source_and_clear_semantics_are_explicit():
    assert "Wealth에 저장됨" in JS
    assert "환경변수 fallback" in JS
    assert "미설정" in JS
    assert "clear_bot_token" in TELEGRAM_JS and "clear_webhook_secret" in TELEGRAM_JS
    assert "telegram.bot_token_source !== 'stored'" in TELEGRAM_JS
    assert "환경변수 fallback이 있으면" in TELEGRAM_JS


def test_time_and_id_validation_contracts():
    assert "/^(?:[01]\\d|2[0-3]):[0-5]\\d$/" in AUTOMATION_JS
    assert "/^-?\\d+$/" in JS
    assert "Number.isSafeInteger" in JS
    assert "new Set(times).size !== times.length" in AUTOMATION_JS
    assert "[...times].sort()" in AUTOMATION_JS
    assert "최소 1개의 알림 시간이 필요합니다." in AUTOMATION_JS


def test_listing_reminder_settings_are_independent_from_subscription_reminders():
    assert '공모주 상장일 알림' in HTML
    assert 'id="settingsListingRemindersEnabled"' in HTML
    assert 'id="settingsListingReminderTimes"' in HTML
    assert 'id="settingsAddListingReminder"' in HTML
    assert "automation.ipo_listing_reminders" in AUTOMATION_JS
    assert "ipo_listing_reminders: {enabled:" in AUTOMATION_JS
    assert "공모주 상장일 알림 시간" in AUTOMATION_JS


def test_opendart_user_credential_ui_is_integrated_into_user_openapi():
    wealth_js = (ROOT / "app/static/wealth-user-credentials-feature-controller.js").read_text(encoding="utf-8")
    assert 'id="openapiDartSection"' in HTML
    assert "시장 데이터 API · OpenDART" in HTML
    assert 'id="openapiDartKey"' in HTML
    assert 'id="openapiDartBadge"' in HTML
    assert 'id="openapiDartDeleteBtn"' in HTML
    assert "renderDartOpenApiStatus(config.dart)" in wealth_js
    assert "'/api/user/openapi-config/dart/test'" in wealth_js
    assert "'/api/user/openapi-config/dart'" in wealth_js
    assert "'/api/settings" + "/dart'" not in wealth_js
    assert "handleSaveDartApi" in wealth_js
    assert "handleTestDartApi" in wealth_js
    assert "handleDeleteDartApi" in wealth_js
    assert "config.dart" in wealth_js
    assert "config.dart.api_key" not in wealth_js


def test_partial_failure_and_blank_secret_contracts():
    assert "if (Object.keys(secretPatch).length)" in TELEGRAM_JS
    assert "일부 설정은 저장되었지만 비밀정보 저장에 실패했습니다." in TELEGRAM_JS
    assert "await reloadSettings()" in TELEGRAM_JS
    assert "Promise.all" in JS


def test_responsive_settings_styles_exist():
    assert ".settings-surface" in CSS
    assert ".settings-reminder-row" in CSS
    assert "@media(max-width:760px)" in CSS


def test_management_ui_does_not_auto_call_external_status():
    assert 'id="settingsCheckTelegram"' in HTML
    assert 'id="settingsSendTest"' in HTML
    assert 'id="settingsConnectWebhook"' in HTML
    assert 'id="settingsDisconnectWebhook"' in HTML
    assert "api('/api/settings/telegram/status')" in TELEGRAM_JS
    assert "Telegram 상태 확인" in HTML


def test_automation_owner_ui_and_contract():
    assert 'id="settingsAutomationOwnerSection"' in HTML
    assert 'id="automationOwnerTitle"' in HTML
    assert '전역 자동화 실행 사용자' in HTML
    assert 'id="settingsSetAutomationOwner"' in HTML
    assert 'id="settingsClearAutomationOwner"' in HTML
    assert 'renderAutomationOwner' in AUTOMATION_JS
    assert 'automation_owner' in AUTOMATION_JS
    assert 'setAutomationOwner' in AUTOMATION_JS
    assert 'clearAutomationOwner' in AUTOMATION_JS


def test_toss_session_management_ui_is_explicit_and_secret_safe():
    assert 'id="settingsTossSessionSection"' in HTML
    assert 'id="settingsCheckTossSession"' in HTML
    assert 'id="settingsSaveTossSession"' in HTML
    assert '세션 자동 점검' in HTML
    assert 'Toss 모바일 앱 승인이 필요할 수 있습니다.' in HTML
    assert 'checkTossSessionStatus' in TOSS_JS
    assert "api('/api/settings/toss-wts/status'" in TOSS_JS
    assert 'auth extend' not in TOSS_JS
    assert 'session.json' not in TOSS_JS


def test_toss_login_ui_elements_present():
    assert 'id="settingsTossLoginSection"' in HTML
    assert 'id="settingsTossLoginStart"' in HTML
    assert 'id="settingsTossLoginCancel"' in HTML
    assert 'id="settingsTossLoginQrArea"' in HTML
    assert 'id="settingsTossLoginQr"' in HTML
    assert 'id="settingsTossLoginStatus"' in HTML
    assert 'aria-live="polite"' in HTML
    assert '초기 인증 / 재인증' in HTML


def test_toss_login_api_endpoints_in_js():
    assert "'/api/settings/toss-wts/login/start'" in TOSS_JS
    # Scope the contract to polling: capture once, await that attempt's status,
    # reject a stale response before using it, then request the same attempt's QR.
    poll = TOSS_JS.split("async function pollTossLogin() {", 1)[1].split(
        "async function cancelTossLogin() {", 1
    )[0]
    lines = [line.strip() for line in poll.splitlines() if line.strip()]
    capture = lines.index("const attemptId = _tossLoginAttemptId;")
    request = lines.index(
        "const result = await api(`/api/settings/toss-wts/login/${attemptId}`);"
    )
    guard = lines.index("if (_tossLoginAttemptId !== attemptId) return;")
    session_guard = lines.index("if (!session.isCurrent(owner)) return;", guard)
    status = lines.index("const status = result.status;")
    pending = lines.index("if (status === 'pending') {")
    qr = lines.index(
        "qrImg.src = `/api/settings/toss-wts/login/${attemptId}/qr?t=${Date.now()}${revision}`;"
    )
    assert capture < request
    assert guard == request + 1
    assert session_guard == guard + 1
    assert status == session_guard + 1
    assert status < pending < qr
    assert "`/api/settings/toss-wts/login/${attemptId}/cancel`" in TOSS_JS
    assert "startTossLogin" in TOSS_JS
    assert "pollTossLogin" in TOSS_JS
    assert "cancelTossLogin" in TOSS_JS
    assert "_tossLoginReset" in TOSS_JS


def test_toss_login_security_invariants():
    # QR image must be fetched via API, not from static assets
    assert "/api/settings/toss-wts/login/" in TOSS_JS
    assert "/static/" not in TOSS_JS.split("/api/settings/toss-wts/login/")[1][:40]
    # QR polling must not use localStorage, sessionStorage, or console
    assert "localStorage" not in TOSS_JS
    assert "sessionStorage" not in TOSS_JS
    assert "console." not in TOSS_JS
    # No session.json or subprocess output must appear
    assert "session.json" not in TOSS_JS
    assert "stdout" not in TOSS_JS
    assert "stderr" not in TOSS_JS
    # cancel poll is non-fatal (errors suppressed)
    assert "// Poll errors are non-fatal" in TOSS_JS


def test_toss_login_settings_uses_extended_api_contract():
    """All new login endpoints must be referenced in TOSS_JS."""
    for endpoint in (
        "/api/settings/toss-wts/login/start",
        "/api/settings/toss-wts/login/",
        "/api/settings/toss-wts/login/${attemptId}/cancel",
    ):
        assert endpoint in TOSS_JS


class SettingsFrontendTests(unittest.TestCase):
    def test_entry_and_contract(self):
        test_settings_entry_surface_and_module_are_wired()
        test_settings_uses_existing_api_contract_only()

    def test_secret_security_and_sources(self):
        test_secret_values_are_never_rendered_or_persisted()
        test_secret_source_and_clear_semantics_are_explicit()

    def test_validation_and_save_flow(self):
        test_time_and_id_validation_contracts()
        test_partial_failure_and_blank_secret_contracts()
        test_opendart_user_credential_ui_is_integrated_into_user_openapi()

    def test_responsive_styles(self):
        test_responsive_settings_styles_exist()
        test_management_ui_does_not_auto_call_external_status()

    def test_automation_owner_ui(self):
        test_automation_owner_ui_and_contract()
        test_toss_session_management_ui_is_explicit_and_secret_safe()

    def test_toss_login_ui_and_security(self):
        test_toss_login_ui_elements_present()
        test_toss_login_api_endpoints_in_js()
        test_toss_login_security_invariants()
        test_toss_login_settings_uses_extended_api_contract()
