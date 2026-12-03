from __future__ import annotations

import unittest
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
HTML = (ROOT / "app" / "static" / "wealth-settings-surface.js").read_text(encoding="utf-8")
DISCORD_JS = (ROOT / "app" / "static" / "wealth-settings-discord.js").read_text(encoding="utf-8")
KAKAO_JS = (ROOT / "app" / "static" / "wealth-settings-kakao.js").read_text(encoding="utf-8")


class NotificationProviderEnabledFrontendTests(unittest.TestCase):
    def test_all_three_provider_sections_have_usage_switches(self):
        for control_id in (
            "settingsTelegramEnabled",
            "settingsDiscordEnabled",
            "settingsKakaoEnabled",
        ):
            self.assertIn(f'id="{control_id}"', HTML)
        self.assertGreaterEqual(HTML.count("<span>사용</span>"), 3)

    def test_provider_switches_are_rendered_from_notification_settings(self):
        self.assertIn(
            "byId('settingsDiscordEnabled').checked = data.discord?.enabled === true;",
            DISCORD_JS,
        )
        self.assertIn(
            "byId('settingsKakaoEnabled').checked = data.kakao?.enabled === true;",
            KAKAO_JS,
        )

    def test_discord_save_persists_enabled_state_without_deleting_secret(self):
        self.assertIn(
            "JSON.stringify({discord: {enabled: byId('settingsDiscordEnabled').checked}})",
            DISCORD_JS,
        )
        self.assertIn("/api/settings/discord/secrets", DISCORD_JS)

    def test_kakao_save_persists_enabled_state_without_deleting_credentials(self):
        self.assertIn(
            "JSON.stringify({kakao: {enabled: byId('settingsKakaoEnabled').checked}})",
            KAKAO_JS,
        )
        self.assertIn("/api/settings/kakao/secrets", KAKAO_JS)


if __name__ == "__main__":
    unittest.main()
