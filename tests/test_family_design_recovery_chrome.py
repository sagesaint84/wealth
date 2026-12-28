import base64
import os
from pathlib import Path

import pytest

from tests.test_account_reorder_runtime import chrome_preview
from tests.test_market_signals_holdings_chrome import start


@pytest.mark.parametrize('width', [390, 1280])
def test_family_failure_retry_and_sold_tab(chrome_preview, width):
    call, evaluate, _ = chrome_preview
    start(chrome_preview, width, route='home')
    evaluate("""window.__familyFail=true;
      window.__familyTest=WealthFamilyFeatureController.create({
        currentOwner:'모두',toast:()=>{},api:async()=>{
          if(window.__familyFail) throw Error('synthetic 503');
          return {members:['가족 예시']};
        }
      }).publicActions;
      window.__familyTest.renderFamilyMemberList(['기존 구성원']);
      true""")
    def capture(name):
        directory = os.environ.get('WEALTH_DESIGN_EVIDENCE')
        if directory:
            target = Path(directory)
            target.mkdir(parents=True, exist_ok=True)
            (target / f'{width}-{name}.png').write_bytes(base64.b64decode(call('Page.captureScreenshot', {'format':'png'})['data']))
    # Reproduce the old empty-list presentation with synthetic data.
    evaluate("""document.getElementById('familyManagerDialog').showModal();
      __familyTest.renderFamilyMemberList([]); true""")
    capture('before-empty')
    evaluate("document.getElementById('familyManagerDialog').close(); __familyTest.renderFamilyMemberList(['기존 구성원']); __familyTest.openFamilyManager()")
    assert evaluate("!document.getElementById('familyMemberStatus').hidden && !document.getElementById('familyMemberRetry').hidden")
    assert evaluate("document.querySelector('#familyMemberList input').value") == '기존 구성원'
    capture('after-error')
    evaluate("window.__familyFail=false; document.getElementById('familyMemberRetry').click()")
    from tests.test_account_reorder_runtime import wait_for
    wait_for(evaluate, "document.getElementById('familyMemberStatus').hidden && document.querySelector('#familyMemberList input')?.value==='가족 예시'")
    assert evaluate("document.documentElement.scrollWidth<=innerWidth")
    evaluate("document.getElementById('familyManagerDialog').close()")
    assert evaluate("""(()=>{const sold=document.querySelector('.real-estate-subtab[data-subtab=sold]');
      const other=document.querySelector('.real-estate-subtab:not([data-subtab=sold])');
      if(!sold || !other || sold.hasAttribute('style')) return false;
      const a=sold.cloneNode(true), b=other.cloneNode(true);
      a.classList.add('active'); b.classList.add('active');
      a.style.position=b.style.position='absolute'; document.body.append(a,b);
      const same=getComputedStyle(a).backgroundColor===getComputedStyle(b).backgroundColor;
      a.remove(); b.remove(); return same;
    })()""")
