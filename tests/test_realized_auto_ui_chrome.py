"""Verify automatic status checks without contacting broker services."""
import base64
import os
from pathlib import Path

import pytest
from tests.test_account_reorder_runtime import chrome_preview, wait_for
from tests.test_defaults_interest_chrome import prepare


@pytest.mark.parametrize("width", [412, 1280])
def test_realized_status_checks_and_short_ui(chrome_preview, width):
    call, evaluate = prepare(chrome_preview, width)
    evaluate("""window.__autoCalls=[];const oldFetch=window.fetch;
      window.fetch=function(url,options={}){
        const path=new URL(String(url),location.href).pathname;
        if(['/api/realized-auto-collect','/api/toss-wts/status','/api/toss-wts/feed/confirm',
          '/api/kis/status','/api/nh/status','/api/kiwoom/status','/api/kb/status'].includes(path)){
          __autoCalls.push(path);
          return Promise.resolve(new Response(JSON.stringify(path==='/api/realized-auto-collect'
            ? {status:'success',pnl:2} : {configured:false,adapter_ready:false,accounts:[]}),{status:200}));
        }
        return oldFetch.apply(this,arguments);
      };setIncomeTab('pnl');""")
    wait_for(evaluate, "__autoCalls.includes('/api/realized-auto-collect')")
    for tab, path in [
        ("Toss", "/api/toss-wts/status"), ("Kis", "/api/kis/status"),
        ("Nh", "/api/nh/status"), ("Kiwoom", "/api/kiwoom/status"), ("Kb", "/api/kb/status"),
    ]:
        evaluate(f"document.getElementById('btnTabBroker{tab}').click()")
        wait_for(evaluate, f"__autoCalls.includes('{path}')")
    assert evaluate("!document.querySelector('#realizedPnlPanel #btnCheckTossWtsStatus, #realizedPnlPanel #btnCheckKisStatus, #realizedPnlPanel #btnCheckNhStatus, #realizedPnlPanel #btnCheckKiwoomStatus, #realizedPnlPanel #btnCheckKbStatus')")
    assert evaluate("[...document.querySelectorAll('#realizedPnlPanel .toss-wts-banner')].every(e=>!e.getClientRects().length)")
    wait_for(evaluate, "document.getElementById('realizedAutoStatus').textContent === ''")
    assert evaluate("[...document.querySelectorAll('#realizedPnlPanel .toss-wts-status-text')].every(e=>e.hidden || e.textContent.includes('연결 확인 필요'))")
    if os.environ.get("WEALTH_WRITE_MOCKUPS") == "1":
        evaluate("location.hash='income'")
        wait_for(evaluate, "!document.querySelector('#incomeTabs').closest('[data-wealth-page]').hidden")
        evaluate("document.querySelector('#incomeTabs [data-income=pnl]').click()")
        wait_for(evaluate, "document.getElementById('realizedPnlPanel').getClientRects().length>0")
        evaluate("setIncomeTab('pnl');document.getElementById('btnTabBrokerToss').click()")
        evaluate("""
          document.getElementById('tossWtsStatusText').hidden=true;
          document.getElementById('tossWtsStatusText').style.display='none';
          document.getElementById('realizedAutoStatus').textContent='';
          document.getElementById('toast').style.display='none';
          document.querySelectorAll('#realizedPnlPanel .toss-wts-status-message').forEach(e=>e.style.display='none');
          document.querySelector('.broker-feed-switcher').scrollIntoView({block:'center'});""")
        folder = Path("docs/mockups/realized-auto")
        folder.mkdir(parents=True, exist_ok=True)
        (folder / f"screen-{width}.png").write_bytes(base64.b64decode(call("Page.captureScreenshot", {"format":"png"})["data"]))
