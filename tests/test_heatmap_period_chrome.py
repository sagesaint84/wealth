"""Synthetic heatmap card and treemap period contract in Chromium."""
import pytest

from tests.test_account_reorder_runtime import chrome_preview
from tests.test_home_three_tabs_chrome import BOOT, wait_for


@pytest.mark.parametrize('width', [412, 1280])
def test_heatmap_period_rendering(chrome_preview, width):
    call, evaluate, port = chrome_preview
    call('Page.addScriptToEvaluateOnNewDocument', {'source': BOOT})
    call('Emulation.setDeviceMetricsOverride', {'width': width, 'height': 1000, 'deviceScaleFactor': 1, 'mobile': width < 500})
    call('Page.navigate', {'url': f'http://127.0.0.1:{port}/#invest'})
    wait_for(evaluate, 'typeof window.renderHeatmaps==="function" && typeof dashboard!=="undefined" && !!dashboard && !!document.querySelector("[data-invest=heatmap]")')
    evaluate("""(()=>{document.querySelector('[data-invest=heatmap]').click();
      window.__heatRows=[{code:'A',name:'예시 A',currency:'KRW',market:'KRX',quantity:10,
      market_value_krw:1200,cost_value_krw:1000,profit_krw:200,day_change_rate:3,period_changes:{'1M':0}},
      {code:'B',name:'예시 B',currency:'KRW',market:'KRX',quantity:10,market_value_krw:800,
      cost_value_krw:1000,profit_krw:-200,day_change_rate:-2,period_changes:{'1M':-8}}];
      dashboard.holdings=__heatRows;
      document.querySelector('#wealthPeriodHeader button:nth-child(3)').click();
      document.querySelector('#heatmapViewTabs [data-view="treemap"]').click();
      window.renderHeatmaps({holdings:__heatRows});})()""")
    wait_for(evaluate, 'document.querySelectorAll("#assetHeatmapContainer .heatmap-tile").length===2')
    assert evaluate("""[...document.querySelectorAll('#assetHeatmapContainer .heatmap-tile')]
      .map(el=>JSON.parse(decodeURIComponent(el.dataset.info)).selected_rate).sort((a,b)=>a-b).join(',')""") == '-8,0'
    evaluate("""(()=>{document.querySelector('#heatmapViewTabs [data-view="cards"]').click();
      window.renderHeatmaps({holdings:__heatRows});})()""")
    wait_for(evaluate, 'document.querySelectorAll("#assetHeatmapContainer .heatmap-card-item").length===2')
    rates=evaluate("[...document.querySelectorAll('#assetHeatmapContainer .heatmap-card-rate')].map(e=>e.textContent)")
    assert len(rates)==2
    assert rates[0].startswith('+0') and rates[1].startswith('-8')

    assert evaluate('__tabs.errors') == []
