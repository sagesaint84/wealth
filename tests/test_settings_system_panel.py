import shutil
import subprocess
from pathlib import Path

import pytest


def test_system_panel_compatibility_and_script_order():
    static = Path(__file__).resolve().parents[1] / 'app/static'
    html = (static / 'index.html').read_text(encoding='utf-8')
    assert html.index('wealth-settings-system-panel.js') < html.index('wealth-settings-panels.js')
    assert html.index('wealth-settings-panels.js') < html.index('wealth-settings-surface.js')
    if not shutil.which('node'):
        pytest.skip('Node.js required')
    script = r"""
const assert = require('node:assert/strict');
global.window = {};
require(process.argv[1] + '/wealth-settings-system-panel.js');
require(process.argv[1] + '/wealth-settings-panels.js');
const markup = window.WealthSettingsPanels.system();
assert.equal(markup, window.WealthSettingsSystemPanel.render());
for (const id of ['settingsSystemPanel','updateCheck','updateVersion','updateCurrentDigest',
  'updateProgressDialog','updateLatestDigest','updateInstall','updateProgressClose']) {
  assert.equal(markup.split(`id="${id}"`).length, 2, id);
}
assert.match(markup, /id="settingsSystemPanel"[^>]*hidden/);
assert.match(markup, /id="updateInstall"[^>]*disabled/);
"""
    subprocess.run(['node', '-e', script, static.as_posix()], check=True)
