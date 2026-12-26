"""Contextual help uses synthetic settings data at desktop and mobile widths."""
import base64
import os
from pathlib import Path

import pytest
from tests.test_settings_surface_chrome import chrome_preview, start, loaded, click


@pytest.mark.parametrize("width", [1280, 390])
def test_settings_context_help(chrome_preview, width):
    call, evaluate = start(chrome_preview, width)
    loaded(evaluate)
    selector = '#settingsApiPanel [data-ui-help]'
    assert evaluate(f"document.querySelectorAll('{selector}').length") >= 1
    click(call, evaluate, selector)
    assert evaluate("document.querySelector('.wealth-ui-help-tip:not([hidden])')?.textContent.length > 0")
    if os.environ.get("WEALTH_HELP_EVIDENCE"):
        target = Path("docs/mockups/settings-context-help")
        target.mkdir(parents=True, exist_ok=True)
        image = call("Page.captureScreenshot", {"format": "png"})["data"]
        (target / f"settings-{width}.png").write_bytes(base64.b64decode(image))
    evaluate("document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))")
    assert evaluate("!document.querySelector('.wealth-ui-help-tip:not([hidden])')")

@pytest.mark.parametrize("width", [1280, 390])
def test_record_dialog_context_help_survives_title_change(chrome_preview, width):
    call, evaluate = start(chrome_preview, width)
    loaded(evaluate)
    evaluate("document.getElementById('assetRecordDialogTitle').textContent='주식기록 수정'")
    evaluate("document.getElementById('assetRecordDialog').showModal()")
    evaluate("document.querySelector('#assetRecordDialog [data-ui-help]').click()")
    assert evaluate("!!document.querySelector('#assetRecordDialog .wealth-ui-help-tip:not([hidden])')")
    if os.environ.get("WEALTH_HELP_EVIDENCE"):
        target = Path("docs/mockups/record-context-help")
        target.mkdir(parents=True, exist_ok=True)
        image = call("Page.captureScreenshot", {"format": "png"})["data"]
        (target / f"record-{width}.png").write_bytes(base64.b64decode(image))
