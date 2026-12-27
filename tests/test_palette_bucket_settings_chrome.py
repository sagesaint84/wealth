"""Synthetic display palette integration with the existing planning store."""
import base64
import os
from pathlib import Path

from tests.test_account_reorder_runtime import chrome_preview, wait_for
from tests.test_asset_bucket_chrome import BOOT as PLANNING_BOOT
from tests.test_settings_surface_chrome import start
from tests.test_workflow_ux_chrome import click

BOOT = PLANNING_BOOT + r"""
const paletteFetch=window.fetch;
window.fetch=async function(url,options={}){
 if(new URL(String(url),location.href).pathname==='/api/color-preferences'){
  return {ok:true,json:async()=>({calendar_event_colors:{},asset_category_colors:{},
   stock_category_colors:{},financial_semantic_colors:{debt:'#C4A1F5'},journal_stock_colors:{}})};
 }
 return paletteFetch.apply(this,arguments);
};
"""


def test_palette_bucket_settings(chrome_preview):
    call, evaluate = start(chrome_preview, 1280, BOOT)
    click(call, evaluate, '#settingsDesignTab')
    wait_for(evaluate, "!![...document.querySelectorAll('#designColors section')].find(s=>s.querySelector('h4')?.textContent==='전략 버킷')")
    assert evaluate("""(()=>{const sections=[...document.querySelectorAll('#designColors section')];
      const asset=sections.find(s=>s.querySelector('h4').textContent==='자산 분류');
      return [...asset.querySelectorAll('.design-color-name')].filter(n=>n.textContent==='부채').length===1
        &&!sections.some(s=>s.querySelector('h4').textContent==='금융 의미');})()""")
    assert evaluate("""(()=>{const section=[...document.querySelectorAll('#designColors section')]
      .find(s=>s.querySelector('h4').textContent==='배당·이자');
      return [...section.querySelectorAll('.design-color-name')].map(n=>n.textContent).join('|');
      })()""") == '이자|분리과세 대상 배당금|일반 배당금'
    evaluate("""(()=>{
      for(const [label,color] of [['국내주식','#FF5A5F'],['해외ETF','#796CFF'],['부동산','#22C7B8']])
        WealthColorPreferences.register('asset_category_colors',label,color);
      for(const [label,color] of [['미국 대표지수','#796CFF'],['반도체','#FF5A5F']])
        WealthColorPreferences.register('stock_category_colors',label,color);
    })()""")
    if os.environ.get('WEALTH_PALETTE_CAPTURE'):
        evaluate("""(async()=>{document.getElementById('designColors').scrollIntoView({block:'center'});
          for(let i=0;i<4;i++)await new Promise(requestAnimationFrame);return true;})()""")
        image=call('Page.captureScreenshot', {'format':'png'})['data']
        dest=Path(os.environ['WEALTH_PALETTE_CAPTURE'])
        dest.parent.mkdir(parents=True,exist_ok=True)
        dest.write_bytes(base64.b64decode(image))
    evaluate("""(()=>{const section=[...document.querySelectorAll('#designColors section')]
      .find(s=>s.querySelector('h4').textContent==='전략 버킷');
      const row=[...section.querySelectorAll('.design-color-row')].find(r=>r.textContent.includes('코어'));
      row.querySelector('input').value='#123456';row.querySelector('button').click();})()""")
    wait_for(evaluate, "__qState.buckets.find(b=>b.id==='core').color==='#123456'")
    assert evaluate("__qState.accounts.a") == 'core'
    assert evaluate("__qState.buckets.find(b=>b.id==='growth').target") == 40
