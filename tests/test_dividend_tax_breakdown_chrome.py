"""Check dividend breakdown cards with synthetic records in the existing preview."""
import base64
import io
import os
from pathlib import Path

import pytest

from tests.test_account_reorder_runtime import chrome_preview, wait_for


@pytest.mark.parametrize("width", [390, 1280])
@pytest.mark.parametrize("mode", ["actual", "estimated"])
def test_dividend_tax_breakdown(chrome_preview, width, mode):
    call, evaluate, port = chrome_preview
    call("Emulation.setDeviceMetricsOverride", {"width":width, "height":900,
        "deviceScaleFactor":1, "mobile":width < 500})
    call("Page.navigate", {"url":f"http://127.0.0.1:{port}/#dividend"})
    wait_for(evaluate, "!!window.WealthDividendScreenModel && typeof window.renderDividends === 'function' && typeof window.renderActualDividends === 'function'")
    wait_for(evaluate, "window.WealthStartup?.canRead() && currentIncomeTab==='dividend' && !setIncomeTab.pendingTarget && startupReadPending.size===0 && !!document.getElementById('dividendPanel').getClientRects().length")
    if mode == "actual":
        evaluate("""(() => {
          currentOwner='모두'; selectedDividendYear='2026'; selectedDividendMonth=null;
          WealthDateScope.selectBucket('dividend','2026-11','1M');
          actualDividendData={records:[
            {id:'a',code:'005930',date:'2026-11-27',currency:'KRW',amount_krw:900,
             high_dividend_status:'분리과세 적용',_high_dividend_auto:true,
             tax_estimate:{gross_amount_krw:1000,high_dividend_applied_amount_krw:1000}},
            {id:'b',code:'ABC',date:'2026-11-27',currency:'USD',amount_krw:200,high_dividend_status:'일반과세'},
            {id:'c',code:'000001',date:'2026-11-27',currency:'KRW',amount_krw:50,high_dividend_status:'공시 확인 대기'}
          ],available_years:['2026'],monthly_schedule:[]};
          window.renderActualDividends(actualDividendData);
        })()""")
        label = "분리과세 대상 배당금"
    else:
        evaluate("""(() => {
          currentDividendMode='estimated';
          const month=Number(WealthDividendForecastModel.kstToday().slice(5,7));
          window.renderDividends({holding_dividends:[],total_evaluation_krw:10000,
            dividend_intelligence:{instruments:[{code:'005930',high_dividend_qualification:{
              status:'official_qualified',correction_review:'latest_kind_listing'}}]},
            monthly_schedule:[{month,total_krw:1150,items:[
              {code:'005930',name:'합성 고배당',currency:'KRW',quantity:10,payout_krw:900},
              {code:'ABC',name:'합성 일반',currency:'USD',quantity:2,payout_krw:200},
              {code:'000001',name:'합성 미확인',currency:'KRW',quantity:1,payout_krw:50}
            ]}]});
        })()""")
        label = "분리과세 대상 예상"
    assert evaluate(f"document.getElementById('divCardLabel3').textContent === '{label}'")
    assert evaluate("document.getElementById('divMonthlyAvg').textContent.includes('900')")
    assert evaluate("document.getElementById('divPayingCount').textContent.includes('250')")
    assert evaluate("!document.getElementById('divTotalHoldings').textContent.includes('제외')")
    assert evaluate("""(() => {const h=document.querySelector('#dividendPanel .dividend-summary-cards');
      const r=h.getBoundingClientRect();return !h.hidden && r.width>0 && r.right<=innerWidth+1;})()""")
    if os.getenv("WEALTH_CAPTURE_DIVIDEND_BREAKDOWN"):
        if mode == "estimated":
            evaluate("document.getElementById('divYield').textContent='₩1,150'")
        evaluate("document.querySelector('#dividendPanel .dividend-summary-cards').scrollIntoView({block:'center',behavior:'instant'})")
        bounds = evaluate("""(() => {const h=document.querySelector('#dividendPanel .dividend-summary-cards');
          const r=h.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};})()""")
        target = Path(__file__).resolve().parents[1] / "docs/mockups/dividend-summary-cards"
        target.mkdir(parents=True, exist_ok=True)
        image = call("Page.captureScreenshot", {"format":"png","captureBeyondViewport":False})
        from PIL import Image
        screenshot = Image.open(io.BytesIO(base64.b64decode(image["data"])))
        x, y = bounds["x"], bounds["y"]
        screenshot.crop((round(x), round(y), round(x+bounds["width"]),
                         round(y+bounds["height"]))).save(target / f"{mode}-{width}.png")
