"""Focused holdings search reset using the existing synthetic Chrome preview."""
from tests.test_account_reorder_runtime import chrome_preview, wait_for
from tests.test_asset_bucket_chrome import BOOT
from tests.test_settings_surface_chrome import start
from tests.test_workflow_ux_chrome import FRAMES


def test_sector_search_can_be_cleared(chrome_preview):
    call, evaluate = start(chrome_preview, 1280, BOOT)
    wait_for(evaluate, '!!dashboard && !!window.WealthFormat')
    evaluate("""(()=>{
      dashboard.holdings=[
        {id:'s1',account_id:'a',code:'111',name:'Sample chip',sector:'Semiconductor',currency:'KRW',quantity:1,market_value_krw:100},
        {id:'s2',account_id:'b',code:'222',name:'Sample bank',sector:'Finance',currency:'KRW',quantity:1,market_value_krw:200}
      ];
      location.hash='invest';
    })()""")
    evaluate(FRAMES)
    evaluate("""(()=>{
      document.querySelector('[data-invest=overview]').click();
      dashboard.sector_classifications=[{name:'Semiconductor',market_value_krw:100,holding_count:1,profit_krw:0,return_rate:0}];
      renderClassifications();
      document.querySelector('#sectorDonutWrap .wealth-portfolio-name').click();
    })()""")
    assert evaluate("searchInput.value==='Semiconductor'")
    assert evaluate("!document.getElementById('holdingsPanel').innerText.includes('Sample bank')")
    assert evaluate("getComputedStyle(clearHoldingsSearch).display!=='none'")
    evaluate('clearHoldingsSearch.click()')
    assert evaluate("searchInput.value==='' && document.getElementById('holdingsPanel').innerText.includes('Sample bank')")
    assert evaluate("getComputedStyle(clearHoldingsSearch).display==='none'")
    evaluate("searchInput.focus();searchInput.value='Semiconductor';searchInput.setSelectionRange(4,4);searchInput.dispatchEvent(new Event('input',{bubbles:true}));")
    for key, code, expected in [('Backspace', 8, 'Semconductor'), ('Delete', 46, 'Semonductor')]:
        call('Input.dispatchKeyEvent', {'type':'keyDown','key':key,'code':key,'windowsVirtualKeyCode':code})
        call('Input.dispatchKeyEvent', {'type':'keyUp','key':key,'code':key,'windowsVirtualKeyCode':code})
        assert evaluate(f"searchInput.value==='{expected}' && document.activeElement===searchInput")
    evaluate("""searchInput.value='Semiconductor';searchInput.dispatchEvent(new Event('input',{bubbles:true}));
      searchInput.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));""")
    assert evaluate("searchInput.value==='' && document.getElementById('holdingsPanel').innerText.includes('Sample bank')")
