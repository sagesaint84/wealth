"""Annual dividend selection and configured chart colors in Chromium."""
import base64
import io
import os
from pathlib import Path

from tests.test_account_reorder_runtime import chrome_preview, wait_for


def capture_chart(call, evaluate, name):
    if not os.getenv('WEALTH_CAPTURE_DIVIDEND_COLORS'):
        return
    from PIL import Image
    bounds = evaluate("""(() => {
      const host=document.getElementById('dividendBarChartWrap');
      host.scrollIntoView({block:'center',behavior:'instant'});
      const r=host.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height};
    })()""")
    shot = call('Page.captureScreenshot', {'format':'png','captureBeyondViewport':False})
    image = Image.open(io.BytesIO(base64.b64decode(shot['data'])))
    x,y,w,h = (bounds[k] for k in ('x','y','w','h'))
    target = Path(__file__).resolve().parents[1] / 'docs/mockups/dividend-chart-colors'
    target.mkdir(parents=True, exist_ok=True)
    image.crop((round(x),round(y),round(x+w),round(y+h))).save(target / (name+'.png'))


def test_dividend_year_selection_and_colors(chrome_preview):
    call, evaluate, port = chrome_preview
    call('Emulation.setDeviceMetricsOverride', {'width':1280,'height':900,'deviceScaleFactor':1,'mobile':False})
    call('Page.addScriptToEvaluateOnNewDocument', {'source': """
      const fetchOriginal=window.fetch;
      window.fetch=(url,...args)=>{
        if(String(url).startsWith('/api/actual-dividends')) return Promise.resolve(new Response(JSON.stringify({
          records:[{id:'a',owner:'모두',date:'2026-11-27',code:'005930',amount_krw:100}],
          interest_records:[{id:'i',owner:'모두',date:'2026-11-27',amount_krw:10}],
          available_years:['2026'],monthly_schedule:[]
        }),{status:200,headers:{'Content-Type':'application/json'}}));
        return fetchOriginal.call(window,url,...args);
      };
    """})
    call('Page.navigate', {'url':f'http://127.0.0.1:{port}/#dividend'})
    wait_for(evaluate, "window.WealthStartup?.canRead() && currentIncomeTab==='dividend' && !setIncomeTab.pendingTarget && startupReadPending.size===0 && !!window.WealthUnifiedTimeseries")
    evaluate("WealthDateScope.setMode('dividend','1Y')")
    wait_for(evaluate, "!!document.querySelector('#dividendBarChartWrap [data-bucket-key=\"2026\"]')")
    evaluate("""(() => {
      WealthColorPreferences.replace({calendar_event_colors:{dividend:'#12AB34'}});
      window.dispatchEvent(new CustomEvent('wealth:colors'));
    })()""")
    wait_for(evaluate, "document.querySelector('#dividendBarChartWrap [data-series-key=dividend_value]')?.getAttribute('fill')==='#12AB34'")
    assert evaluate("""(() => {
      const d=document.querySelector('#dividendBarChartWrap [data-series-key=dividend_value]');
      const i=document.querySelector('#dividendBarChartWrap [data-series-key=interest_value]');
      return !!d && !!i && d.getAttribute('fill')!==i.getAttribute('fill');
    })()""")
    wait_for(evaluate, """!!document.querySelector('#dividendBarChartWrap .wealth-unified-bucket-target[data-bucket-key="2026"]')""")
    evaluate("""document.querySelector('#dividendBarChartWrap .wealth-unified-bucket-target[data-bucket-key="2026"]')
      .dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))""")
    wait_for(evaluate, "WealthDateScope.get('dividend').mode==='1Y'")
    assert evaluate("document.querySelector('[data-date-scope=dividend] [data-mode=\"1Y\"]').classList.contains('active')")
    assert evaluate("""(() => {
      const host=document.createElement('div');
      WealthUnifiedTimeseries.renderForecast(host,[{period:'2026-12',month:12,total_krw:100}],12,()=>{});
      return host.querySelector('[data-series-key=forecast_value]')?.getAttribute('fill')==='#12AB34';
    })()""")
    if os.getenv('WEALTH_CAPTURE_DIVIDEND_COLORS'):
        evaluate("""WealthColorPreferences.replace({});
          window.dispatchEvent(new CustomEvent('wealth:colors'))""")
        wait_for(evaluate, "document.querySelector('#dividendBarChartWrap [data-series-key=dividend_value]')?.getAttribute('fill')==='#FFE082'")
        capture_chart(call, evaluate, 'actual-year')
        evaluate("""(() => {
          WealthColorPreferences.replace({});
          const host=document.getElementById('dividendBarChartWrap');
          WealthUnifiedTimeseries.renderForecast(host,[{period:'2026-12',month:12,total_krw:100},
            {period:'2027-01',month:1,total_krw:70},{period:'2027-02',month:2,total_krw:90}],12,()=>{});
        })()""")
        capture_chart(call, evaluate, 'forecast')

    # Aggregated chart buckets must preserve the user's explicit filter.
    evaluate("WealthDateScope.setRange('dividend','2026-11-01','2026-11-30')")
    wait_for(evaluate, "!!document.querySelector('#dividendBarChartWrap .wealth-unified-bucket-target')")
    evaluate("""document.querySelector('#dividendBarChartWrap .wealth-unified-bucket-target')
      .dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))""")
    assert evaluate("WealthDateScope.get('dividend').mode==='RANGE' && WealthDateScope.get('dividend').from==='2026-11-01'")
    evaluate("WealthDateScope.setMode('dividend','ALL')")
    wait_for(evaluate, "!!document.querySelector('#dividendBarChartWrap .wealth-unified-bucket-target')")
    evaluate("""document.querySelector('#dividendBarChartWrap .wealth-unified-bucket-target')
      .dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))""")
    assert evaluate("WealthDateScope.get('dividend').mode==='ALL'")
