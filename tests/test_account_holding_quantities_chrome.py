"""Account edit uses only the selected account's holdings."""
import base64
import os
from pathlib import Path

import pytest

from tests.test_account_reorder_runtime import chrome_preview, wait_for
from tests.test_defaults_interest_chrome import prepare
from tests.test_workflow_ux_chrome import FRAMES


@pytest.mark.parametrize("width", [412, 750, 1280])
def test_account_edit_quantities(chrome_preview, width):
    call, evaluate = prepare(chrome_preview, width)
    evaluate("""rawDashboard.holdings=[
      {id:'h1',account_id:'toss-a',name:'예시 지수 ETF',code:'123456',quantity:12,avg_price:100,currency:'USD'},
      {id:'h2',account_id:'other',name:'다른 계좌',code:'654321',quantity:3}
    ];openAccountEditDialog({id:'toss-a',broker:'예시증권',name:'ISA',owner:'아빠'});""")
    wait_for(evaluate, "document.getElementById('accountEditDialog').open")
    assert evaluate("document.querySelectorAll('#accountEditHoldings [data-holding-id]').length") == 1
    assert evaluate("document.querySelector('#accountEditHoldings input').value") == "12"
    evaluate(FRAMES)
    assert evaluate("""(()=>{const d=document.getElementById('accountEditDialog');
      return d.scrollWidth<=d.clientWidth+1;})()""")
    if os.environ.get("WEALTH_WRITE_MOCKUPS") == "1":
        evaluate("document.getElementById('accountEditHoldings').scrollIntoView({block:'center'})")
        evaluate(FRAMES)
        folder = Path("docs/mockups/account-holdings")
        folder.mkdir(parents=True, exist_ok=True)
        (folder / f"account-{width}.png").write_bytes(
            base64.b64decode(call("Page.captureScreenshot", {"format": "png"})["data"]))
    assert evaluate("document.querySelector('#accountEditHoldings [data-holding-field=avg_price]').value") == "100"
    evaluate("""document.querySelector('#accountEditHoldings [data-holding-field=quantity]').value='15.5';
      document.querySelector('#accountEditHoldings [data-holding-field=avg_price]').value='123.45'""")
    evaluate("""window.__accountPayload=null;const originalFetch=window.fetch;
      window.fetch=function(url,options={}){
        if(String(url)==='/api/accounts/toss-a' && options.method==='PUT'){
          window.__accountPayload=JSON.parse(options.body);
          return Promise.resolve(new Response(JSON.stringify({message:'저장'}),{status:200}));
        }
        return originalFetch.apply(this,arguments);
      };saveEditAccount();""")
    wait_for(evaluate, "!!window.__accountPayload")
    assert evaluate("__accountPayload.holding_quantities") == [
        {"id": "h1", "quantity": 15.5, "original_quantity": 12,
         "avg_price": 123.45, "original_avg_price": 100}
    ]
