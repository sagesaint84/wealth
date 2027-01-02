"""Stock allocation display preferences and holding sector editing in Chrome."""
from tests.test_account_reorder_runtime import chrome_preview, wait_for
from tests.test_settings_surface_chrome import start
from tests.test_asset_bucket_chrome import BOOT
from tests.test_workflow_ux_chrome import FRAMES


def test_stock_sector_display_and_edit(chrome_preview):
    _, evaluate = start(chrome_preview, 1280, BOOT)
    wait_for(evaluate, '!!dashboard')
    evaluate("""Object.defineProperty(window,'currentUserProfile',{
      configurable:true,get:()=>({username:'synthetic'})});location.hash='invest'""")
    evaluate(FRAMES)
    evaluate("""document.querySelector('[data-invest=overview]').click();
      dashboard.sector_classifications=Array.from({length:17},(_,i)=>({
        name:'Sector '+i,market_value_krw:100-i,holding_count:1,profit_krw:0,return_rate:0}));
      renderClassifications();""")
    assert evaluate("document.querySelectorAll('#sectorDonutWrap .wealth-portfolio-legend-row:not([hidden])').length") == 10
    evaluate("""(()=>{const select=document.querySelector('.stock-sector-display-controls select');
      select.value='5';select.dispatchEvent(new Event('change'));})()""")
    assert evaluate("localStorage.getItem('wealth.stock-sector-limit.v1:synthetic')") == '5'
    assert evaluate("document.querySelectorAll('#sectorDonutWrap .wealth-portfolio-legend-row:not([hidden])').length") == 5
    evaluate("document.querySelector('.stock-sector-remainder').click()")
    assert evaluate("document.querySelectorAll('#sectorDonutWrap .wealth-portfolio-legend-row:not([hidden])').length") == 17
    evaluate("""dashboard.holdings=[{id:'h1',account_id:'a',code:'GOOGL',name:'Sample Alphabet',
      sector:'Other',currency:'USD',quantity:1,avg_price:1,current_price:1,market_value_krw:100}];
      document.querySelector('[data-invest=holdings]').click();
      searchInput.value='';searchInput.dispatchEvent(new Event('input',{bubbles:true}));
      document.querySelector('[data-sector-edit]').click();""")
    assert evaluate("holdingDialog.open && document.activeElement===holdingForm.elements.sector")
    assert evaluate("[...holdingForm.elements.sector.options].some(o=>o.value==='커뮤니케이션')")
