"""Color settings keep controls aligned and separate journal stocks from sectors."""
from tests.test_account_reorder_runtime import chrome_preview, wait_for
from tests.test_settings_surface_chrome import start
from tests.test_workflow_ux_chrome import click

BOOT = r"""
const paletteFetch=window.fetch;
window.fetch=async function(url,options={}){
 if(new URL(String(url),location.href).pathname==='/api/color-preferences'){
  return {ok:true,json:async()=>({
   calendar_event_colors:{},asset_category_colors:{},
   stock_category_colors:{semiconductor:'#FF1234','id:journal-stock%3Aus%3AQLD':'#123456'},
   financial_semantic_colors:{},journal_stock_colors:{}
  })};
 }
 return paletteFetch.apply(this,arguments);
};
"""


def test_palette_alignment_and_sector_separation(chrome_preview):
    call, evaluate = start(chrome_preview, 1280, BOOT)
    click(call, evaluate, '#settingsDesignTab')
    wait_for(evaluate, "document.querySelectorAll('.design-color-row').length>5")
    result = evaluate("""(()=>{
      const section=[...document.querySelectorAll('#designColors section')].find(s=>s.querySelector('h4')?.textContent==='주식 분류');
      const rows=[...section.querySelectorAll('.design-color-row')];
      const calendar=[...document.querySelectorAll('#designColors section')][0];
      const xs=[...calendar.querySelectorAll('input[type=color]')].map(e=>e.getBoundingClientRect().left);
      return {labels:rows.map(r=>r.querySelector('.design-color-name').textContent),
        aligned:xs.every(x=>Math.abs(x-xs[0])<1)};
    })()""")
    assert result['aligned']
    assert result['labels'] == ['반도체']

    evaluate("""window.WealthSectorView.registerCategories([
      {name:'반도체',market_value_krw:100},
      {name:'금융·지주',market_value_krw:50},
      {name:'전력·인프라',market_value_krw:25}
    ])""")
    wait_for(evaluate, "document.querySelectorAll('#designColors .design-color-row').length>10")
    assert evaluate("""window.WealthColorPreferences.findStockCategory('반도체')?.label""") == '반도체'
