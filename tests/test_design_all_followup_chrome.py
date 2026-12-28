"""Review shared design changes using the existing synthetic Chromium preview."""
import base64
import os
from pathlib import Path

import pytest

from tests.test_account_reorder_runtime import chrome_preview, wait_for
from tests.test_market_signals_holdings_chrome import start


@pytest.mark.parametrize('width', [390, 412, 1280])
def test_design_all_screens(chrome_preview, width):
    call, evaluate = start(chrome_preview, width, route='home')
    def capture(name):
        folder = os.environ.get('WEALTH_DESIGN_EVIDENCE')
        if folder:
            path = Path(folder)
            path.mkdir(parents=True, exist_ok=True)
            (path / f'{width}-{name}.png').write_bytes(base64.b64decode(call('Page.captureScreenshot', {'format':'png'})['data']))

    def navigate(route, view):
        evaluate(f"location.hash={route!r}")
        wait_for(evaluate, f"document.querySelector('.wealth-workspace').dataset.activeView==={view!r}")
        evaluate("window.scrollTo(0,0)")

    capture('home')
    navigate('invest', 'invest')
    for tab in ['heatmap', 'records', 'buckets', 'tax_accounts', 'holdings']:
        evaluate(f"document.querySelector('.wealth-invest-tabs [data-invest={tab}]').click()")
        wait_for(evaluate, f"document.documentElement.dataset.wealthInvestTab==={tab!r}")
        capture('invest-' + tab)
        assert evaluate(f'document.documentElement.scrollWidth<={width} && innerWidth<={width}'), tab
    navigate('assets', 'assets')
    for tab in ['insurance', 'real_estate', 'tax']:
        evaluate(f"document.querySelector('#assetCategoryTabs [data-cat={tab}]').click()")
        wait_for(evaluate, f"document.querySelector('#assetCategoryTabs [data-cat={tab}]').getAttribute('aria-selected')==='true'")
        capture('assets-' + tab)
        assert evaluate(f'document.documentElement.scrollWidth<={width} && innerWidth<={width}'), tab
    for route in ['calendar', 'ledger', 'ipo', 'trades', 'dividend', 'pnl']:
        navigate(route, 'income')
        wait_for(evaluate, f"document.querySelector('.wealth-workspace').dataset.incomeTab==={route!r}")
        capture(route)
        assert evaluate(f'document.documentElement.scrollWidth<={width} && innerWidth<={width}'), route
    navigate('settings', 'settings')
    evaluate("document.querySelector('[data-settings-tab=design]').click()")
    capture('settings-design')
    assert not [e for e in evaluate.load_errors if e['method']=='Runtime.exceptionThrown']
