from __future__ import annotations

from tests.css_source import read_css

import unittest
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
HTML = (ROOT / "app/static/wealth-settings-surface.js").read_text(encoding="utf-8") + (ROOT / "app/static/wealth-settings-panels.js").read_text(encoding="utf-8")
JS = (ROOT / "app/static/wealth-settings.js").read_text(encoding="utf-8")
DISCORD_JS = (ROOT / "app/static/wealth-settings-discord.js").read_text(encoding="utf-8")
KAKAO_JS = (ROOT / "app/static/wealth-settings-kakao.js").read_text(encoding="utf-8")
CSS = read_css((ROOT / "app/static/wealth-overrides.css"))


class NotificationProviderSettingsFrontendTests(unittest.TestCase):
    def test_discord_secret_controls_are_wired(self):
        for control_id in (
            "settingsDiscordWebhookStatus",
            "settingsDiscordWebhookUrl",
            "settingsClearDiscordWebhook",
            "settingsDiscordTest",
            "settingsSaveDiscord",
            "settingsDiscordError",
        ):
            self.assertTrue(
                f'id="{control_id}"' in HTML or any(
                    f"{field}: '{control_id}'" in HTML for field in ("statusId", "inputId", "clearId")
                ),
                control_id,
            )
        self.assertIn("/api/settings/discord", JS)
        for endpoint in (
            "/api/settings/discord/secrets",
            "/api/settings/discord/test",
        ):
            self.assertIn(endpoint, DISCORD_JS)

    def test_kakao_app_secret_controls_are_wired(self):
        for control_id in (
            "settingsKakaoRestApiKeyStatus",
            "settingsKakaoRestApiKey",
            "settingsClearKakaoRestApiKey",
            "settingsKakaoClientSecretStatus",
            "settingsKakaoClientSecret",
            "settingsClearKakaoClientSecret",
            "settingsSaveKakaoSecrets",
        ):
            self.assertTrue(
                f'id="{control_id}"' in HTML or any(
                    f"{field}: '{control_id}'" in HTML for field in ("statusId", "inputId", "clearId")
                ),
                control_id,
            )
        self.assertIn("/api/settings/kakao/secrets", KAKAO_JS)

    def test_new_provider_secret_values_are_never_rendered_or_persisted_client_side(self):
        for source in (JS, DISCORD_JS, KAKAO_JS):
            self.assertNotIn(".value = data.rest_api_key", source)
            self.assertNotIn(".value = data.client_secret", source)
            self.assertNotIn(".value = data.webhook_url", source)
            self.assertNotIn("localStorage", source)
            self.assertNotIn("sessionStorage", source)
        self.assertIn("autocomplete=\"new-password\"", HTML)
        self.assertIn("Wealth에 저장됨", JS)

    def test_settings_help_text_uses_contextual_help_and_compact_typography(self):
        for text in (
            "Kakao Developers에 아래 Redirect URI를 등록하고",
            "남은 세션 시간이 기준값 이내이면 Wealth가 Toss 세션 연장을 요청합니다.",
            "세션이 없거나 만료된 경우 내 Toss WTS 계정을 QR 코드로 인증하거나 재인증할 수 있습니다.",
        ):
            self.assertIn(text, HTML)
        self.assertIn(".settings-surface .settings-help", CSS)
        self.assertIn("font-size:calc(12px * var(--wealth-font-scale,1))!important", CSS)
        self.assertIn("font-weight:var(--wealth-body-weight,400)!important", CSS)
        self.assertIn("line-height:1.6!important", CSS)
        self.assertIn("color:var(--muted,#91a0c1)", CSS)
        help_css = (ROOT / "app/static/wealth-ui-density.css").read_text(encoding="utf-8")
        self.assertIn("WealthUiHelp.markup", HTML)
        self.assertIn(".wealth-ui-help-tip", help_css)
        self.assertIn("font-size:calc(12px * var(--wealth-font-scale,1))", help_css)
        self.assertIn(
            '[data-theme="white"] .settings-surface .settings-help{color:#64748b}',
            CSS,
        )

    def test_notification_dialog_mentions_all_three_providers(self):
        self.assertIn("Telegram·Discord·카카오 알림", HTML)


if __name__ == "__main__":
    unittest.main()
