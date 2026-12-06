from __future__ import annotations

import unittest
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
INDEX = ROOT / "app" / "static" / "index.html"
KAKAO_JS = ROOT / "app" / "static" / "wealth-settings-kakao.js"


class KakaoSettingsFrontendTests(unittest.TestCase):
    def test_settings_panel_contains_kakao_controls(self):
        html = (ROOT / "app/static/wealth-settings-surface.js").read_text(encoding="utf-8")
        for control_id in (
            "settingsKakaoAppStatus",
            "settingsKakaoConnectionStatus",
            "settingsKakaoRedirectUri",
            "settingsKakaoConnect",
            "settingsKakaoTest",
            "settingsKakaoDisconnect",
            "settingsKakaoError",
        ):
            self.assertIn(f'id="{control_id}"', html)

    def test_settings_js_uses_same_origin_oauth_popup_message(self):
        js = KAKAO_JS.read_text(encoding="utf-8")
        self.assertIn("/api/settings/kakao/oauth/start", js)
        self.assertIn("/api/settings/kakao/test", js)
        self.assertIn("/api/settings/kakao/disconnect", js)
        self.assertIn("event.origin !== window.location.origin", js)
        self.assertIn("wealth:kakao-oauth", js)

    def test_settings_asset_cache_key_was_bumped(self):
        html = INDEX.read_text(encoding="utf-8")
        self.assertIn('/static/wealth-settings.js?v=2.1.24-notification-test-flow2', html)


if __name__ == "__main__":
    unittest.main()
