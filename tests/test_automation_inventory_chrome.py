import base64
import json
import os
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest.mock import patch

import pytest
from tests.test_account_reorder_runtime import chrome_preview, wait_for
from tests.test_settings_surface_chrome import start
from tests.test_automation_preferences_chrome import BOOT
from tests.test_workflow_ux_chrome import click
from app.services.automation.inventory import build_inventory


@pytest.mark.parametrize("width", [1280, 390])
def test_inventory_browser_render(chrome_preview, width):
    call, evaluate = start(chrome_preview, width, BOOT)
    click(call, evaluate, '#settingsNotificationsTab')
    wait_for(evaluate, "!!window.WealthAutomationStatus")
    now = datetime(2026, 9, 26, 12, 10, tzinfo=timezone(timedelta(hours=9)))
    with patch("app.services.automation.inventory.get_user_by_name", return_value={"id": "synthetic"}), \
         patch("app.services.automation.toss_income.read_link", return_value={}):
        inventory = build_inventory("example", {"daily_close": {"enabled": True, "time": "21:00"}}, {}, now)
    status = {"jobs": [], "inventory": inventory, "counts": {}, "recent": []}
    evaluate("window.WealthAutomationStatus.renderStatus(" + json.dumps(status, ensure_ascii=True) + ")")
    wait_for(evaluate, "document.getElementById('settingsAutomationStatusGrid').textContent.includes('국내 매매일지 수집')")
    assert evaluate("document.getElementById('settingsAutomationStatusGrid').textContent.includes('배당 공시·금융소득 알림')")
    if os.environ.get("WEALTH_INVENTORY_CAPTURE"):
        evaluate("""(async()=>{document.querySelector('.automation-status-group-title').scrollIntoView({block:'start'});
          for(let i=0;i<4;i++)await new Promise(requestAnimationFrame);return true;})()""")
        image = call('Page.captureScreenshot', {'format': 'png'})['data']
        path = Path(os.environ['WEALTH_INVENTORY_CAPTURE']) / ('desktop.png' if width == 1280 else 'mobile.png')
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(base64.b64decode(image))
