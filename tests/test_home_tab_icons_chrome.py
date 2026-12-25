"""Home tab icons use the shared Tossface and Pretendard styles."""
import base64
import os
from pathlib import Path

import pytest

from tests.test_account_reorder_runtime import chrome_preview, wait_for
from tests.test_defaults_interest_chrome import prepare


@pytest.mark.parametrize('width', [1280, 390])
def test_home_tab_shared_icons(chrome_preview, width):
    call, evaluate = prepare(chrome_preview, width)
    evaluate("location.hash='home';window.dispatchEvent(new Event('hashchange'))")
    wait_for(evaluate, "document.querySelectorAll('#homeTabs [role=tab]').length===3")
    result = evaluate("""(()=>{
      return [...document.querySelectorAll('#homeTabs [role=tab]')].map(b=>{
        const icon=b.querySelector('.wealth-ui-icon'), style=getComputedStyle(icon, '::before');
        return {icon:icon.dataset.icon, hidden:icon.getAttribute('aria-hidden'),
          content:style.content,font:style.fontFamily,tabFont:getComputedStyle(b).fontFamily,
          fits:b.scrollWidth<=b.clientWidth+1};
      });
    })()""")
    assert [r['icon'] for r in result] == ['portfolio', 'calendar-grid', 'invest']
    assert all(r['hidden']=='true' and r['content'] not in ('none','""') for r in result)
    assert all('Wealth Tossface' in r['font'] and 'Pretendard' in r['tabFont'] for r in result)
    assert all(r['fits'] for r in result)
    if width == 1280 and os.environ.get('WEALTH_HOME_ICON_SCREENSHOT'):
        Path(os.environ['WEALTH_HOME_ICON_SCREENSHOT']).write_bytes(
            base64.b64decode(call('Page.captureScreenshot', {'format':'png'})['data']))
