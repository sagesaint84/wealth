"""Synthetic real-DOM regression and bounded work counters; no operating data."""
import pytest

from tests.test_account_reorder_runtime import chrome_preview, wait_for
from tests.test_static_transport_chrome import transport_server


@pytest.mark.parametrize("width", [412, 1280])
def test_deferred_account_views_and_unrelated_mutation_cost(chrome_preview, width):
    call, evaluate, _ = chrome_preview
    call("Emulation.setDeviceMetricsOverride", {
        "width": width, "height": 900, "deviceScaleFactor": 1, "mobile": False,
    })
    with transport_server(True) as port:
        call("Page.navigate", {"url": f"http://127.0.0.1:{port}/#home"})
        wait_for(evaluate, "typeof rawDashboard!=='undefined' && !!rawDashboard && !!WealthStartup?.canRead()")
        assert evaluate("document.getElementById('accountList').children.length") == 0
        assert evaluate("document.getElementById('banksListWrap').children.length") == 0
        evaluate("location.hash='assets'")
        wait_for(evaluate, "document.querySelectorAll('#accountList .account-row').length>0")
        wait_for(evaluate, "WealthColorPreferences.loaded")
        assert evaluate("document.getElementById('banksListWrap').children.length") == 0
        assert evaluate("document.getElementById('realEstateGrid').children.length") == 0
        evaluate(r"""(() => {
          window.__securitiesProbe={colorScans:0,fullAccountScans:0,hiddenHomeWrites:0};
          const query=Document.prototype.querySelectorAll;
          Document.prototype.querySelectorAll=function(selector){
            if(selector==='[data-journal-color]')__securitiesProbe.colorScans++;
            return query.call(this,selector);
          };
          const elementQuery=Element.prototype.querySelectorAll;
          Element.prototype.querySelectorAll=function(selector){
            if(this.id==='accountsPanel'&&selector==='.mini-delete-button')__securitiesProbe.fullAccountScans++;
            return elementQuery.call(this,selector);
          };
          new MutationObserver(()=>__securitiesProbe.hiddenHomeWrites++)
            .observe(document.getElementById('homePortfolioAllocation'),{childList:true,subtree:true});
        })()""")
        # Drain normal entry work before measuring an isolated account-row change.
        evaluate("new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))")
        result = evaluate(r"""(async () => {
          Object.assign(__securitiesProbe,{colorScans:0,fullAccountScans:0,hiddenHomeWrites:0});
          const row=document.querySelector('#accountList .account-row');
          const start=performance.now();
          for(let i=0;i<35;i++){const span=document.createElement('span');span.textContent='synthetic';row.append(span);span.remove();}
          await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
          return {...__securitiesProbe,settleMs:performance.now()-start};
        })()""")
        print(f'account_mutation_work[{width}]={result}')
        assert result["colorScans"] == 0
        assert result["fullAccountScans"] == 0
        assert result["hiddenHomeWrites"] == 0
        # Latest data must reach a deferred view after a hidden refresh.
        evaluate("location.hash='home'")
        wait_for(evaluate, "document.querySelector('.wealth-workspace').dataset.activeView==='home'")
        evaluate("""(() => {
          const next=structuredClone(rawDashboard);next.accounts[0].name='synthetic-updated';
          rawDashboard=next;renderWithOwner(next,currentOwner);
        })()""")
        assert not evaluate("[...document.querySelectorAll('#accountList .account-name-text')].some(node=>node.textContent==='synthetic-updated')")
        evaluate("location.hash='assets'")
        wait_for(evaluate, "[...document.querySelectorAll('#accountList .account-name-text')].some(node=>node.textContent==='synthetic-updated')")
        assert evaluate("[...document.querySelectorAll('#accountList .account-name-text')].some(node=>node.textContent==='synthetic-updated')")
        evaluate("__securitiesProbe.hiddenHomeWrites=0;renderWithOwner(rawDashboard,currentOwner)")
        assert evaluate("__securitiesProbe.hiddenHomeWrites") == 0
        evaluate("window.__securitiesListWrites=0;new MutationObserver(()=>__securitiesListWrites++).observe(document.getElementById('accountList'),{childList:true,subtree:true})")
        evaluate("document.querySelector('[data-cat=banking]').click()")
        wait_for(evaluate, "document.querySelectorAll('#banksListWrap tbody tr').length>0")
        evaluate("document.querySelector('[data-cat=securities]').click()")
        evaluate("new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))")
        assert evaluate("__securitiesListWrites") == 0
        evaluate("document.querySelector('[data-cat=real_estate]').click()")
        wait_for(evaluate, "document.getElementById('realEstateGrid').children.length>0")
        evaluate("location.hash='home'")
        wait_for(evaluate, "document.querySelector('.wealth-workspace').dataset.activeView==='home' && document.getElementById('homePortfolioAllocation').childElementCount>0")
        assert evaluate("document.documentElement.scrollWidth<=innerWidth+1")
