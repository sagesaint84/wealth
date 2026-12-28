"""Check shared dividend colors on portfolio and actual/forecast cards."""
import base64
import io
import os
from pathlib import Path

from tests.test_account_reorder_runtime import chrome_preview, wait_for


def test_asset_portfolio_labels_follow_amount_colors(chrome_preview):
    call, evaluate, port = chrome_preview
    call('Emulation.setDeviceMetricsOverride', {'width':1280,'height':1200,'deviceScaleFactor':1,'mobile':False})
    call('Page.navigate', {'url':f'http://127.0.0.1:{port}/#home'})
    wait_for(evaluate, "window.WealthStartup?.canRead() && !!document.getElementById('wealthAssetDebtDetail').getClientRects().length")
    checks = evaluate("""(() => {
      WealthColorPreferences.replace({calendar_event_colors:{dividend:'#12AB34'},financial_semantic_colors:{debt:'#123ABC'}});
      const signed=['wealthAssetStockExpected','wealthAssetPropertyExpected','wealthAssetTradeDetail','wealthAssetPropertyRealized'];
      signed.forEach((id,i)=>{const el=document.getElementById(id);el.classList.remove('is-positive','is-negative');el.classList.add(i%2?'is-negative':'is-positive');});
      ['wealthAssetDividendDetail','wealthAssetDebtDetail'].forEach(id=>document.getElementById(id).classList.add('is-positive'));
      return [...signed,'wealthAssetDividendDetail','wealthAssetDebtDetail'].map(id=>{
        const amount=document.getElementById(id), label=amount.parentElement.querySelector('em');
        return [getComputedStyle(label).color,getComputedStyle(amount).color];
      });
    })()""")
    assert all(label == amount for label, amount in checks), checks
    neutral = evaluate("""['wealthAssetStockDetail','wealthAssetPropertyDetail','wealthAssetInsuranceDetail','wealthAssetDepositDetail','wealthAssetSafeDetail'].map(id=>{
      const amount=document.getElementById(id), label=amount.parentElement.querySelector('em');
      return [getComputedStyle(label).color,getComputedStyle(amount).color];
    })""")
    assert all(label == amount and label.startswith('color(srgb ') for label, amount in neutral), neutral
    if os.getenv('WEALTH_CAPTURE_INCOME_PALETTE'):
        evaluate("""WealthColorPreferences.replace({});
          Object.entries({wealthAssetNetWorth:'1,200,000,000원',wealthAssetInvest:'980,000,000원',wealthAssetExpected:'120,000,000원',wealthAssetRealized:'35,000,000원',wealthAssetSafe:'320,000,000원',wealthAssetDebtDetail:'100,000,000원',wealthAssetStockExpected:'+20,000,000원',wealthAssetPropertyExpected:'-5,000,000원',wealthAssetDividendDetail:'+₩5,000,000',wealthAssetTradeDetail:'+35,000,000원',wealthAssetPropertyRealized:'-5,000,000원'}).forEach(([id,value])=>document.getElementById(id).textContent=value)""")
        capture(call, evaluate, '#wealthAssetKpis', 'asset-label-colors')


def test_asset_debt_color_and_portfolio_titles(chrome_preview):
    call, evaluate, port = chrome_preview
    call('Emulation.setDeviceMetricsOverride', {'width':1280,'height':900,'deviceScaleFactor':1,'mobile':False})
    call('Page.navigate', {'url':f'http://127.0.0.1:{port}/#home'})
    wait_for(evaluate, "window.WealthStartup?.canRead() && !!document.getElementById('wealthAssetDebtDetail').getClientRects().length")
    sizes = evaluate("""Object.fromEntries(Object.entries({assetTitle:'#homeAssetPortfolioPanel .wealth-section-heading h3',stockTitle:'#summaryPanel .panel-head h2',assetAmount:'#wealthAssetNetWorth',stockAmount:'#totalValue',assetLabel:'.wealth-asset-kpi > div > span:first-child',stockLabel:'#totalInvestLabelText'}).map(([key,selector])=>[key,getComputedStyle(document.querySelector(selector)).fontSize]))""")
    assert sizes['assetTitle'] == sizes['stockTitle']
    assert sizes['assetAmount'] == sizes['stockAmount'] == '19px'
    assert sizes['assetLabel'] == sizes['stockLabel'] == '14.5px'
    colors = evaluate("""(() => {
      const node=document.getElementById('wealthAssetDebtDetail');
      WealthColorPreferences.replace({}); const before=getComputedStyle(node).color;
      WealthColorPreferences.replace({financial_semantic_colors:{debt:'#123ABC'}});
      return [before,getComputedStyle(node).color];
    })()""")
    assert colors == ['rgb(196, 161, 245)', 'rgb(18, 58, 188)']
    if os.getenv('WEALTH_CAPTURE_INCOME_PALETTE'):
        evaluate("""WealthColorPreferences.replace({});
          Object.entries({wealthAssetNetWorth:'1,200,000,000원',wealthAssetInvest:'980,000,000원',
            wealthAssetExpected:'120,000,000원',wealthAssetRealized:'35,000,000원',wealthAssetSafe:'320,000,000원',
            wealthAssetDebtDetail:'100,000,000원',wealthAssetDividendDetail:'+₩5,000,000'}).forEach(([id,value])=>document.getElementById(id).textContent=value)""")
        capture(call, evaluate, '#wealthAssetKpis', 'asset-typography')
    assert evaluate("!document.querySelector('#homeAssetPortfolioPanel [data-semantic-color]')")
    call('Page.navigate', {'url':f'http://127.0.0.1:{port}/#assets'})
    wait_for(evaluate, "window.WealthStartup?.canRead() && !!document.querySelector('[data-cat=real_estate]')")
    evaluate("document.querySelector('[data-cat=real_estate]').click()")
    wait_for(evaluate, "!!document.querySelector('#catPanelRealEstate [data-semantic-color][data-inline-color]') && !!document.getElementById('totalRealEstateDebtVal').getClientRects().length")
    assert evaluate("""(() => {
      WealthColorPreferences.replace({financial_semantic_colors:{debt:'#123ABC'}});
      return getComputedStyle(document.getElementById('totalRealEstateDebtVal')).color==='rgb(18, 58, 188)';
    })()""")
    if os.getenv('WEALTH_CAPTURE_PROPERTY_DEBT'):
        evaluate("""WealthColorPreferences.replace({});
          document.getElementById('totalRealEstateDebtVal').textContent='₩150,000,000';
          document.getElementById('totalRealEstateDebtSub').textContent='담보·전세대출: ₩0 · 임대보증금: ₩150,000,000'""")
        os.environ['WEALTH_CAPTURE_INCOME_PALETTE'] = '1'
        try:
            capture(call, evaluate, '#catPanelRealEstate .saving-stat-card:has(#totalRealEstateDebtVal)', 'property-debt')
        finally:
            del os.environ['WEALTH_CAPTURE_INCOME_PALETTE']
    assert evaluate("""(() => {
      const button=document.querySelector('[data-semantic-color]'); button.click();
      return !!document.querySelector('.wealth-visualization-editor .wealth-color-palette');
    })()""")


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
    call('Page.navigate', {'url':f'http://127.0.0.1:{port}/#home'})
    wait_for(evaluate, "window.WealthStartup?.canRead() && !!window.WealthColorPreferences && !!document.getElementById('wealthAssetDividendDetail').getClientRects().length")
    colors = evaluate("""(() => {
      const node=document.getElementById('wealthAssetDividendDetail');
      node.classList.add('is-positive');
      WealthColorPreferences.replace({calendar_event_colors:{dividend:'#12AB34'}});
      const custom=getComputedStyle(node).color;
      WealthColorPreferences.replace({});
      return [custom,getComputedStyle(node).color];
    })()""")
    assert colors == ['rgb(18, 171, 52)', 'rgb(255, 224, 130)']
    if os.getenv('WEALTH_CAPTURE_INCOME_PALETTE'):
        evaluate("document.getElementById('wealthAssetDividendDetail').textContent='+₩19,633,708'")
        capture(call, evaluate, '#wealthAssetDividendDetail', 'asset-portfolio')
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
    expected = color['palette']['special'].lstrip('#')
    rgb = tuple(int(expected[i:i+2], 16) for i in (0, 2, 4))
    assert color['color'] == f'rgb({rgb[0]}, {rgb[1]}, {rgb[2]})', color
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
