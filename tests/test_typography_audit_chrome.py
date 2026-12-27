import json

import pytest

from tests.test_account_reorder_runtime import chrome_preview, wait_for
from tests.test_settings_surface_chrome import start
from tests.test_workflow_ux_chrome import click
from tests.test_shared_controls_chrome import BOOT


TAB_SELECTOR = '[role=tab],[data-invest],[data-cat],[data-income],[data-subtab],[data-div-mode]'
VISIBLE_TABS = """[...document.querySelectorAll(%s)].map((e,i)=>({i,
  key:e.id || (e.parentElement.closest('[id]')?.id||'')+' '+[...e.attributes].filter(a=>a.name.startsWith('data-')).map(a=>a.name+'='+a.value).join(' '),
  visible:!!e.getClientRects().length && getComputedStyle(e).visibility!=='hidden' && !e.disabled}))
  .filter(e=>e.visible)"""
VISIBLE_TABS %= json.dumps(TAB_SELECTOR)


AUDIT = """(()=>{
  const root=document.documentElement, props=['--wealth-font-scale','--wealth-title-scale','--wealth-number-scale'];
  const freeze=document.createElement('style');freeze.textContent='*{transition:none!important;animation:none!important}';document.head.append(freeze);
  const previous=props.map(p=>root.style.getPropertyValue(p));
  const nodes=[...document.querySelectorAll('.wealth-layout *')].filter(e=>
    Array.from(e.childNodes).some(n=>n.nodeType===3 && /[가-힣A-Za-z0-9]/.test(n.textContent.trim())) &&
    !e.closest('script,style,svg,option,code,pre,kbd,samp,.wealth-ui-icon') &&
    e.getClientRects().length && parseFloat(getComputedStyle(e).fontSize)>0 && getComputedStyle(e).visibility!=='hidden');
  const sizes=nodes.map(e=>getComputedStyle(e).fontSize);
  props.forEach(p=>root.style.setProperty(p,'1.25'));
  const unchanged=nodes.filter((e,i)=>getComputedStyle(e).fontSize===sizes[i]);
  props.forEach((p,i)=>previous[i]?root.style.setProperty(p,previous[i]):root.style.removeProperty(p));freeze.remove();
  return {total:nodes.length,unchanged:unchanged.length,
    examples:unchanged.slice(0,12).map(e=>({tag:e.tagName,cls:typeof e.className==='string'?e.className:'',
      text:e.textContent.trim().slice(0,25),size:getComputedStyle(e).fontSize}))};
})()"""

FONT_AUDIT = """(()=>{
  const root=document.documentElement, props=['--font-ui','--wealth-title-font','--wealth-number-font'];
  const previous=props.map(p=>root.style.getPropertyValue(p));
  const freeze=document.createElement('style');freeze.textContent='*{transition:none!important;animation:none!important}';document.head.append(freeze);
  const nodes=[...document.querySelectorAll('.wealth-layout *')].filter(e=>
    Array.from(e.childNodes).some(n=>n.nodeType===3 && /[가-힣A-Za-z0-9]/.test(n.textContent.trim())) &&
    !e.closest('script,style,svg,option,code,pre,kbd,samp,.wealth-ui-icon,.ipo-code-badge,.stock-suggestion-code') &&
    e.getClientRects().length && parseFloat(getComputedStyle(e).fontSize)>0 && getComputedStyle(e).visibility!=='hidden');
  const fonts=nodes.map(e=>getComputedStyle(e).fontFamily);
  props.forEach((p,i)=>root.style.setProperty(p,['Georgia','Courier New','Arial'][i]));
  const unchanged=nodes.filter((e,i)=>getComputedStyle(e).fontFamily===fonts[i]);
  const examples=unchanged.slice(0,12).map(e=>({tag:e.tagName,cls:typeof e.className==='string'?e.className:'',
    text:e.textContent.trim().slice(0,25),font:getComputedStyle(e).fontFamily}));
  props.forEach((p,i)=>previous[i]?root.style.setProperty(p,previous[i]):root.style.removeProperty(p));freeze.remove();
  return {total:nodes.length,unchanged:unchanged.length,examples};
})()"""

CHART_AUDIT = """(()=>{
  const root=document.documentElement, prop='--wealth-font-scale', old=root.style.getPropertyValue(prop);
  const freeze=document.createElement('style');freeze.textContent='*{transition:none!important;animation:none!important}';document.head.append(freeze);
  const nodes=[...document.querySelectorAll('.wealth-layout svg text')].filter(e=>
    e.textContent.trim() && e.getClientRects().length && getComputedStyle(e).visibility!=='hidden'
    && parseFloat(getComputedStyle(e).fontSize)>0);
  const sizes=nodes.map(e=>getComputedStyle(e).fontSize);
  root.style.setProperty(prop,'1.25');
  const unchanged=nodes.filter((e,i)=>getComputedStyle(e).fontSize===sizes[i]);
  const examples=unchanged.slice(0,12).map(e=>({text:e.textContent.trim().slice(0,25),
    size:getComputedStyle(e).fontSize,cls:e.closest('svg')?.getAttribute('class')}));
  old?root.style.setProperty(prop,old):root.style.removeProperty(prop);freeze.remove();
  return {total:nodes.length,unchanged:unchanged.length,examples};
})()"""


@pytest.mark.parametrize("width", [390, 750, 1280])
def test_typography_audit_subtabs(chrome_preview, width):
    call, evaluate = start(chrome_preview, width, BOOT)
    failures = []
    checked = 0
    total = 0
    for view in ["home", "invest", "assets", "income", "settings"]:
        click(call, evaluate, f"[data-wealth-view={view}]")
        wait_for(evaluate, f"location.hash==='#%s'" % view)
        seen = set()
        while True:
            tabs = [t for t in evaluate(VISIBLE_TABS) if t["key"] not in seen]
            if not tabs:
                break
            tab = tabs[0]
            seen.add(tab["key"])
            selector = f"document.querySelectorAll({json.dumps(TAB_SELECTOR)})[{tab['i']}]"
            evaluate(f"""(async()=>{{const e={selector};if(e && e.getClientRects().length) e.click();
              await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);return true;}})()""")
            result = evaluate(AUDIT)
            checked += 1
            total += result["total"]
            if result["unchanged"]:
                failures.append((view, tab["key"], result["examples"]))
            fonts = evaluate(FONT_AUDIT)
            if fonts["unchanged"]:
                failures.append((view, tab["key"], "font", fonts["examples"]))
            chart = evaluate(CHART_AUDIT)
            if chart["unchanged"]:
                failures.append((view, tab["key"], "chart", chart["examples"]))
    assert checked > 10
    assert not failures, failures
    print(f"width={width}: {checked} tab states, {total} text observations")


def test_typography_audit_main_views(chrome_preview):
    call, evaluate = start(chrome_preview, 1280, BOOT)
    for view in ["home", "invest", "assets", "income", "settings"]:
        click(call, evaluate, f"[data-wealth-view={view}]")
        wait_for(evaluate, f"location.hash==='#%s'" % view)
        result = evaluate("""(()=>{
          const root=document.documentElement, props=['--wealth-font-scale','--wealth-title-scale','--wealth-number-scale'];
          const freeze=document.createElement('style');freeze.textContent='*{transition:none!important;animation:none!important}';document.head.append(freeze);
          const previous=props.map(p=>root.style.getPropertyValue(p));
          const nodes=[...document.querySelectorAll('.wealth-layout *')].filter(e=>
            Array.from(e.childNodes).some(n=>n.nodeType===3 && /[가-힣A-Za-z0-9]/.test(n.textContent.trim())) &&
            !e.closest('script,style,svg,option,code,pre,kbd,samp,.wealth-ui-icon') &&
            e.getClientRects().length && parseFloat(getComputedStyle(e).fontSize)>0 && getComputedStyle(e).visibility!=='hidden');
          const sizes=nodes.map(e=>getComputedStyle(e).fontSize);
          props.forEach(p=>root.style.setProperty(p,'1.25'));
          const unchanged=nodes.filter((e,i)=>getComputedStyle(e).fontSize===sizes[i]);
          props.forEach((p,i)=>previous[i]?root.style.setProperty(p,previous[i]):root.style.removeProperty(p));freeze.remove();
          return {total:nodes.length,unchanged:unchanged.length,
            examples:unchanged.slice(0,35).map(e=>({tag:e.tagName,cls:typeof e.className==='string'?e.className:'',
              text:e.textContent.trim().slice(0,25),size:getComputedStyle(e).fontSize}))};
        })()""")
        assert result["total"] > 0
        assert result["unchanged"] == 0, (view, result["examples"])


@pytest.mark.parametrize("width", [390, 1280])
def test_typography_with_populated_dividends(chrome_preview, width):
    call, evaluate, port = chrome_preview
    call("Page.addScriptToEvaluateOnNewDocument", {"source": BOOT})
    call("Emulation.setDeviceMetricsOverride", {"width": width, "height": 900,
        "deviceScaleFactor": 1, "mobile": width < 500})
    call("Page.navigate", {"url": f"http://127.0.0.1:{port}/#dividend"})
    wait_for(evaluate, """window.WealthStartup?.canRead() && currentIncomeTab==='dividend'
      && !setIncomeTab.pendingTarget && startupReadPending.size===0
      && typeof window.renderActualDividends==='function' && typeof window.renderDividends==='function'""")
    evaluate("""(()=>{
      currentOwner='모두';selectedDividendYear='2026';selectedDividendMonth=null;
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
    assert evaluate("document.getElementById('divMonthlyAvg').textContent.includes('900')")
    for audit in (AUDIT, FONT_AUDIT, CHART_AUDIT):
        result = evaluate(audit)
        assert not result["unchanged"] and (result["total"] > 0 or audit == CHART_AUDIT), result
    evaluate("""(()=>{
      currentDividendMode='estimated';
      const month=Number(WealthDividendForecastModel.kstToday().slice(5,7));
      window.renderDividends({holding_dividends:[],total_evaluation_krw:10000,
        dividend_intelligence:{instruments:[{code:'005930',high_dividend_qualification:{
          status:'official_qualified',correction_review:'latest_kind_listing'}}]},
        monthly_schedule:[{month,total_krw:1150,items:[
          {code:'005930',name:'합성 고배당',currency:'KRW',quantity:10,payout_krw:900},
          {code:'ABC',name:'합성 일반',currency:'USD',quantity:2,payout_krw:200},
          {code:'000001',name:'합성 미확인',currency:'KRW',quantity:1,payout_krw:50}]}]});
    })()""")
    assert evaluate("document.getElementById('divMonthlyAvg').textContent.includes('900')")
    for audit in (AUDIT, FONT_AUDIT, CHART_AUDIT):
        result = evaluate(audit)
        assert not result["unchanged"] and (result["total"] > 0 or audit == CHART_AUDIT), result


def test_svg_chart_typography_roles(chrome_preview):
    call, evaluate = start(chrome_preview, 1280, BOOT)
    evaluate("""(()=>{
      const host=document.createElement('div');host.id='chartTypographyProbe';
      host.innerHTML='<svg class="wealth-unified-chart" width="300" height="150"></svg>';
      const svg=host.firstElementChild;
      for(const [i,size] of ['9','9.5','10','10.5','11','11.5'].entries()){
        const text=document.createElementNS('http://www.w3.org/2000/svg','text');
        text.setAttribute('font-size',size);text.setAttribute('y',String(15+i*20));text.textContent='Synthetic '+size;svg.append(text);
      }
      document.body.append(host);
    })()""")
    result = evaluate(CHART_AUDIT)
    assert result["total"] >= 6 and result["unchanged"] == 0, result
    click(call, evaluate, "#settingsDesignTab")
    wait_for(evaluate, "!!document.getElementById('designChartSize')")
    evaluate("""(()=>{
      for(const [id,value] of Object.entries({designChartSize:'larger',designChartFont:'serif'})){
        const e=document.getElementById(id);e.value=value;e.dispatchEvent(new Event('change',{bubbles:true}));
      }
    })()""")
    styles = evaluate("""[...document.querySelectorAll('#chartTypographyProbe text')]
      .map(e=>[getComputedStyle(e).fontSize,getComputedStyle(e).fontFamily])""")
    assert all(size == '15px' and 'Georgia' in font for size, font in styles), styles
