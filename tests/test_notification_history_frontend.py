from __future__ import annotations

from tests.css_source import read_css

import unittest
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
HTML = (ROOT / "app" / "static" / "wealth-settings-surface.js").read_text(encoding="utf-8")
JS = (ROOT / "app" / "static" / "wealth-settings.js").read_text(encoding="utf-8")
HISTORY_JS = (ROOT / "app" / "static" / "wealth-settings-notification-history.js").read_text(encoding="utf-8")
CSS = read_css((ROOT / "app" / "static" / "wealth-overrides.css"))


class NotificationHistoryFrontendTests(unittest.TestCase):
    def test_history_section_has_refresh_clear_summary_and_list(self):
        for element_id in (
            "notificationHistoryTitle",
            "settingsNotificationHistoryRefresh",
            "settingsNotificationHistoryClear",
            "settingsNotificationHistorySummary",
            "settingsNotificationHistoryList",
            "settingsNotificationHistoryError",
        ):
            self.assertIn(f'id="{element_id}"', HTML)
        self.assertIn("메시지 본문과 비밀정보는 저장하지 않습니다.", HTML)

    def test_settings_reload_treats_history_as_non_fatal(self):
        self.assertIn(
            "notificationHistory.loadInitialHistory(),",
            JS,
        )
        self.assertIn("fetchNotificationHistory().catch(unavailableHistory)", HISTORY_JS)
        self.assertIn("notificationHistory.renderNotificationHistory(history);", JS)
        self.assertIn("unavailable: true", HISTORY_JS)

    def test_history_rendering_uses_text_content_not_server_html(self):
        self.assertIn("function renderNotificationHistory(data)", HISTORY_JS)
        self.assertIn("title.textContent =", HISTORY_JS)
        self.assertIn("pill.textContent =", HISTORY_JS)
        history_render = HISTORY_JS.split(
            "function renderNotificationHistory(data)", 1
        )[1].split("async function reloadNotificationHistory()", 1)[0]
        self.assertNotIn("innerHTML", history_render)

    def test_history_refresh_and_clear_api_contract(self):
        self.assertIn(
            "api('/api/settings/notifications/history?limit=20')",
            HISTORY_JS,
        )
        self.assertIn(
            "api('/api/settings/notifications/history', {method: 'DELETE'})",
            HISTORY_JS,
        )
        self.assertIn(
            "settingsNotificationHistoryRefresh",
            HISTORY_JS,
        )
        self.assertIn(
            "settingsNotificationHistoryClear",
            HISTORY_JS,
        )

    def test_history_styles_cover_status_and_mobile_safe_layout(self):
        for css_class in (
            ".settings-history-list",
            ".settings-history-item",
            ".settings-history-badge",
            ".settings-history-providers",
            ".settings-history-provider",
        ):
            self.assertIn(css_class, CSS)


if __name__ == "__main__":
    unittest.main()
