"""Synthetic browser checks for chart switching and calendar spacing."""
import json

from tests.test_account_reorder_runtime import chrome_preview, wait_for
from tests.test_settings_surface_chrome import start
from tests.test_asset_bucket_chrome import BOOT


def test_chart_styles_and_sparse_dates(chrome_preview):
    _, evaluate = start(chrome_preview, 1280, BOOT)
    wait_for(evaluate, "!!window.WealthUnifiedTimeseries && !!document.getElementById('wealthHistoryPlot')")
    evaluate("""currentOwner='Synthetic'; WealthUnifiedTimeseries.modes.networth='1Y';
      WealthUnifiedTimeseries.showNetWorthRecords([
        {date:'2016-01-01',net_worth:100,assets:120,debt:20,components:{real_estate:120}},
        {date:'2026-01-01',net_worth:200,assets:220,debt:20,components:{real_estate:220}}
      ],currentOwner);""")
    wait_for(evaluate, "!!document.querySelector('[data-chart-style-kind=networth]')")
    evaluate("document.querySelector('[data-chart-style-kind=networth] [data-chart-style=line]').click()")
    assert evaluate("document.querySelectorAll('#wealthHistoryPlot circle').length") == 2
    assert evaluate("""(()=>{const p=[...document.querySelectorAll('#wealthHistoryPlot circle')];
      return Number(p[1].getAttribute('cx'))-Number(p[0].getAttribute('cx'))>800})()""")
    evaluate("document.querySelector('[data-chart-style-kind=networth] [data-chart-style=bar]').click()")
    assert evaluate("!!document.querySelector('#wealthHistoryPlot .wealth-unified-flow-bar')")

    rows = [
        {'owner':'Synthetic','date':'2025-01-01','total_value_krw':100,
         'day_profit_krw':0,'sector_values_krw':{'Semiconductor':60,'Finance':40}},
        {'owner':'Synthetic','date':'2026-01-01','total_value_krw':200,'day_profit_krw':10},
    ]
    evaluate(f"currentRecordView='combo';allAssetRecords={json.dumps(rows)};"
             "renderAssetRecords(allAssetRecords);WealthUnifiedTimeseries.renderStock()")
    wait_for(evaluate, "!!document.querySelector('[data-chart-style-kind=stock]')")
    evaluate("document.querySelector('[data-chart-style-kind=stock] [data-chart-style=bar]').click()")
    assert evaluate("!!document.querySelector('#assetChart .wealth-unified-flow-bar[data-series-key]')")
    assert evaluate("document.querySelector('#assetChart .wealth-unified-flow-legend').textContent.includes('분류 기록 없음')")
    evaluate("document.querySelector('[data-chart-style-kind=stock] [data-chart-style=line]').click()")
    assert evaluate("!!document.querySelector('#assetChart polyline')")
