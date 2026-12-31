"""Account image review fills the form without saving until account save."""
import pytest
from tests.test_account_reorder_runtime import chrome_preview, wait_for
from tests.test_defaults_interest_chrome import prepare


@pytest.mark.parametrize("width", [412, 1280])
def test_image_review_applies_exact_cost(chrome_preview, width):
    _, evaluate = prepare(chrome_preview, width)
    evaluate("""rawDashboard.holdings=[{id:'h1',account_id:'a1',name:'KODEX',code:'379810',
      quantity:1410,avg_price:25273,currency:'KRW'}];
      openAccountEditDialog({id:'a1',broker:'NH투자증권',name:'ISA',owner:'아빠'});
      window.fetch=async()=>new Response(JSON.stringify({rows:[{id:'h1',name:'KODEX',
        quantity:1410,avg_price:25273,purchase_amount:35635989}],warnings:[]}),{status:200});
      const transfer=new DataTransfer();transfer.items.add(new File(['x'],'test.jpg',{type:'image/jpeg'}));
      const input=document.getElementById('accountHoldingsImage');input.files=transfer.files;
      input.dispatchEvent(new Event('change'));document.getElementById('accountHoldingsAnalyze').click();""")
    wait_for(evaluate, "!!document.querySelector('#accountHoldingsImageReview button')")
    evaluate("document.querySelector('#accountHoldingsImageReview button').click()")
    assert evaluate("document.querySelector('[data-holding-field=purchase_amount]').value") == "35635989"
    assert evaluate("document.querySelector('[data-holding-field=quantity]').value") == "1410"
