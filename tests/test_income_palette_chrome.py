"""Check shared dividend colors on portfolio and actual/forecast cards."""
import base64
import io
import os
from pathlib import Path

from tests.test_account_reorder_runtime import chrome_preview, wait_for


def capture(call, evaluate, selector, name):
    if not os.getenv('WEALTH_CAPTURE_INCOME_PALETTE'):
        return
    from PIL import Image
    bounds = evaluate("""(() => {
      const el=document.querySelector(%s);el.scrollIntoView({block:'center',behavior:'instant'});
      const r=el.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height};
    })()""" % repr(selector))
    shot = call('Page.captureScreenshot', {'format':'png','captureBeyondViewport':False})
    img = Image.open(io.BytesIO(base64.b64decode(shot['data'])))
    x,y,w,h = (bounds[k] for k in ('x','y','w','h'))
    dest = Path(__file__).resolve().parents[1] / 'docs/mockups/income-palette'
    dest.mkdir(parents=True, exist_ok=True)
    img.crop((round(x),round(y),round(x+w),round(y+h))).save(dest / (name+'.png'))


def test_portfolio_and_dividend_palette(chrome_preview):
    call, evaluate, port = chrome_preview
    call('Emulation.setDeviceMetricsOverride', {'width':1280,'height':900,'deviceScaleFactor':1,'mobile':False})
    call('Page.navigate', {'url':f'http://127.0.0.1:{port}/#invest'})
    wait_for(evaluate, "window.WealthStartup?.canRead() && !!window.WealthColorPreferences && !!document.getElementById('dividendRow').getClientRects().length")
    evaluate("""WealthColorPreferences.replace({calendar_event_colors:{dividend:'#12AB34'}});
      window.dispatchEvent(new CustomEvent('wealth:colors'))""")
    assert evaluate("getComputedStyle(document.getElementById('divLabelText')).color==='rgb(18, 171, 52)'")
    assert evaluate("getComputedStyle(document.getElementById('summaryActualDividend')).color==='rgb(18, 171, 52)'")
    if os.getenv('WEALTH_CAPTURE_INCOME_PALETTE'):
        evaluate("""WealthColorPreferences.replace({});document.getElementById('dividendRow').style.display='flex';
          document.getElementById('summaryActualDividend').textContent='₩19,987,044';
          document.getElementById('summaryActualDivYear').textContent='+₩11,422,415';
          document.getElementById('summaryActualDivMonth').textContent='+₩694,126'""")
        capture(call, evaluate, '#dividendRow', 'portfolio')
    call('Page.navigate', {'url':f'http://127.0.0.1:{port}/#dividend'})
    wait_for(evaluate, "window.WealthStartup?.canRead() && currentIncomeTab==='dividend' && !setIncomeTab.pendingTarget && startupReadPending.size===0 && !!window.renderActualDividends")
    evaluate("""WealthColorPreferences.replace({calendar_event_colors:{dividend:'#12AB34'}});
      WealthDateScope.selectBucket('dividend','2026-11','1M');
      window.renderActualDividends({records:[{id:'a',code:'005930',date:'2026-11-27',amount_krw:900000,
        high_dividend_status:'분리과세 적용',_high_dividend_auto:true},
        {id:'b',code:'ABC',date:'2026-11-27',currency:'USD',amount_krw:200000,high_dividend_status:'일반과세'}],available_years:['2026']})""")
    assert evaluate("document.getElementById('divMonthlyAvg').dataset.incomeCategory==='special'")
    assert evaluate("document.getElementById('divPayingCount').dataset.incomeCategory==='general'")
    assert evaluate("getComputedStyle(document.getElementById('divPayingCount')).color!==getComputedStyle(document.getElementById('divMonthlyAvg')).color")
    if os.getenv('WEALTH_CAPTURE_INCOME_PALETTE'):
        evaluate("WealthColorPreferences.replace({})")
        capture(call, evaluate, '#dividendPanel .dividend-summary-cards', 'actual')
    evaluate("""currentDividendMode='estimated';window.renderDividends({
      holding_dividends:[],monthly_schedule:[{month:Number(WealthDividendForecastModel.kstToday().slice(5,7)),
        total_krw:1100,items:[{code:'005930',currency:'KRW',payout_krw:900},{code:'ABC',currency:'USD',payout_krw:200}]}],
      dividend_intelligence:{instruments:[]}})""")
    color = evaluate("({color:getComputedStyle(document.getElementById('divMonthlyAvg')).color,cls:document.getElementById('divMonthlyAvg').className,palette:WealthColorPreferences.incomeColors()})")
    assert color['color'].startswith('color(srgb '), color
    assert evaluate("document.getElementById('divMonthlyAvg').dataset.incomeCategory==='special' && document.getElementById('divPayingCount').dataset.incomeCategory==='general'")
    colors = evaluate("""(() => {
      WealthColorPreferences.replace({});
      const node=document.getElementById('divMonthlyAvg'), before=getComputedStyle(node).color;
      WealthColorPreferences.replace({calendar_event_colors:{dividend:'#12AB34'}});
      return [before,getComputedStyle(node).color];
    })()""")
    assert colors[0] != colors[1]
    evaluate("WealthColorPreferences.replace({})")
    if os.getenv('WEALTH_CAPTURE_INCOME_PALETTE'):
        capture(call, evaluate, '#dividendPanel .dividend-summary-cards', 'forecast')
