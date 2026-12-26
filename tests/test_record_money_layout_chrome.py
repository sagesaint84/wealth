import pytest
from tests.test_account_reorder_runtime import chrome_preview
from tests.test_defaults_interest_chrome import prepare

@pytest.mark.parametrize('width',[1280,412])
def test_record_money_layout(chrome_preview,width):
    _,evaluate=prepare(chrome_preview,width)
    evaluate("""(()=>{const f=document.getElementById('assetRecordForm');f.elements.total_value_krw.value='1322597078.41';WealthMoneyInput.scan(f);document.getElementById('assetRecordDialog').showModal()})()""")
    assert evaluate("""(()=>{const f=document.getElementById('assetRecordForm'),a=f.elements.total_value_krw.parentElement;const e=a.querySelector('.wealth-money-editor').getBoundingClientRect(),h=a.querySelector('.korean-currency-hint').getBoundingClientRect();return h.left>=e.right-1&&h.top<e.bottom || h.top>=e.bottom-1})()""")
    assert evaluate("""(()=>{const d=document.getElementById('assetRecordDialog');return d.scrollWidth<=d.clientWidth+1})()""")
    assert evaluate("""(()=>{const f=document.getElementById('assetRecordForm');return f.elements.total_value_krw.value==='1322597078.41'})()""")
