from tests.test_market_signals_holdings_chrome import start,chrome_preview,wait_for
def test_reload(chrome_preview):
    call, ev, port = chrome_preview
    call("Page.addScriptToEvaluateOnNewDocument", {"source": """
    const oldFetch=window.fetch;
    window.fetch=async function(url,options){
      const p=new URL(String(url),location.href).pathname;
      if(p==='/api/planning') {
        if(sessionStorage.getItem('hold')) await new Promise(r=>window.releaseHistory=r);
        return {ok:true,json:async()=>({revision:1,buckets:[],history:[{date:'2026-10-20',owner:'모두',net_worth:100000},{date:'2026-10-21',owner:'모두',net_worth:200000}]})};
      }
      if(p==='/api/dashboard'&&sessionStorage.getItem('hold')) await new Promise(r=>window.releaseDashboard=r);
      return oldFetch.apply(this,arguments);
    }
    """})
    start(chrome_preview,1280,route="home")
    wait_for(ev,"document.querySelector('#wealthAssetNetWorth').textContent!=='—' && localStorage.getItem('wealth.display.views.v1')?.includes('history')")
    amount=ev("document.querySelector('#wealthAssetNetWorth').textContent")
    ev("sessionStorage.setItem('hold','1')")
    call("Page.addScriptToEvaluateOnNewDocument", {"source": """
    const latestFetch=window.fetch;
    window.fetch=async function(url,options){
      if(new URL(String(url),location.href).pathname==='/api/dashboard') await new Promise(r=>window.releaseDashboard=r);
      return latestFetch.apply(this,arguments);
    }
    """})
    call('Page.reload',{'ignoreCache':True})
    wait_for(ev,"typeof releaseDashboard==='function' && typeof releaseHistory==='function'")
    assert ev("document.querySelector('#wealthAssetNetWorth').textContent")==amount
    assert ev("document.querySelector('#homePortfolioAllocation').childElementCount>0")
    ev("document.querySelector('#homeTab-history').click()")
    wait_for(ev,"document.querySelector('#wealthHistoryPlot .wealth-unified-chart-shell')!==null")
    assert ev("document.querySelector('#wealthHistoryDetails [data-history-edit]').disabled")
    ev("window.savedPlot=document.querySelector('#wealthHistoryPlot').firstElementChild")
    ev("window.releaseHistory();window.releaseDashboard()")
    wait_for(ev,"!document.querySelector('#wealthHistoryDetails [data-history-edit]').disabled")
    assert ev("document.querySelector('#wealthHistoryPlot').childElementCount>0")
    assert ev("window.savedPlot===document.querySelector('#wealthHistoryPlot').firstElementChild")
    ev("document.querySelector('#homeTab-portfolio').click()")
    ev("window.dispatchEvent(new CustomEvent('wealth:owner-selected',{detail:'다른 가족'}))")
    assert ev("document.querySelector('#wealthAssetNetWorth').textContent") == '—'
    assert ev("document.querySelector('#homePortfolioAllocation').childElementCount") == 0

def test_saved_normal_layout_across_pages(chrome_preview):
    from tests.test_market_signals_holdings_chrome import start
    call, ev = start(chrome_preview, 390, route="home")
    wait_for(ev, "localStorage.getItem('wealth.dashboard.source.v1')!==null")
    call("Page.addScriptToEvaluateOnNewDocument", {"source": """
      const fetchBeforeHold=window.fetch;
      window.fetch=function(url,options) {
        const path=new URL(String(url),location.href).pathname;
        if(path==='/api/dashboard') return new Promise(resolve=>{
          (window.releaseDashboards ||= []).push(()=>resolve(fetchBeforeHold.call(window,url,options)));
        });
        return fetchBeforeHold.apply(this,arguments);
      };
    """})
    ev("location.hash='assets'")
    wait_for(ev, "document.querySelector('[data-wealth-page=assets]').hidden===false")
    call("Page.reload", {"ignoreCache": True})
    wait_for(ev, "window.releaseDashboards?.length>0 && document.querySelector('#catPanelSecurities').getClientRects().length>0")
    assert ev("!document.querySelector('.wealth-cached-panel') && !!document.querySelector('#catPanelSecurities').innerText.trim()")
    ev("location.hash='invest'")
    wait_for(ev, "document.querySelector('[data-wealth-page=invest]').hidden===false")
    ev("document.querySelector('[data-invest=holdings]').click()")
    wait_for(ev, "document.querySelector('#holdingsPanel').getClientRects().length>0")
    assert ev("!document.querySelector('.wealth-cached-panel') && !!document.querySelector('#holdingsPanel').innerText.trim()")
    ev("window.releaseDashboards.forEach(release=>release())")
