"""Shared grouped editors preserve numeric form consumers and native constraints."""
import base64
from pathlib import Path
import pytest
from tests.test_account_reorder_runtime import chrome_preview
from tests.test_defaults_interest_chrome import prepare
from tests.test_workflow_ux_chrome import FRAMES

@pytest.mark.parametrize('width',[1280,412,750])
def test_shared_amount_editors(chrome_preview,width):
    call,evaluate=prepare(chrome_preview,width)
    evaluate("WealthMoneyInput.scan(document)")
    for form_id,name,raw in [
        ('wealthHistoryEditForm','assets','2712988080.57'),
        ('wealthHistoryEditForm','debt','150000000'),
        ('assetRecordForm','total_value_krw','1322597078.41'),
        ('holdingForm','avg_price','15357.25'),
        ('accountEditForm','cash_krw','10229907'),
        ('accountEditForm','cash_usd','11767.34'),
        ('bankAccountForm','balance','-6578788'),
        ('insuranceAccountForm','monthly_premium','626040'),
        ('accountEditForm','annual_deposit','18000000'),
    ]:
        evaluate(f"""(()=>{{const form=document.getElementById('{form_id}'),source=form.elements.namedItem('{name}');
source.value='{raw}';WealthMoneyInput.scan(form);
window.__source=source;window.__editor=source.parentElement.querySelector('.wealth-money-editor');
window.__eventAmount=null;source.oninput=()=>{{__eventAmount=Number(source.value)}};
__editor.value=WealthMoneyInput.groupAmount('{raw}');__editor.dispatchEvent(new Event('input',{{bubbles:true}}));}})()""")
        assert evaluate('__source.value')==raw
        assert evaluate('__eventAmount')==float(raw)
        assert evaluate('new FormData(__source.form).get(__source.name)')==raw
        assert evaluate("__editor.value.includes(',')")
        assert evaluate("__source.parentElement.querySelectorAll('.wealth-money-editor').length")==1
        assert evaluate("__editor.name")==''
    evaluate("const rb=document.getElementById('rbDeposit');rb.value='2000000';WealthMoneyInput.scan(rb.form)")
    assert evaluate("document.getElementById('rbDeposit').parentElement.querySelector('.wealth-money-editor').value")=='2,000,000'
    assert evaluate("new FormData(document.getElementById('rbDeposit').form).get('deposit')")=='2000000'
    assert evaluate("document.querySelector('#rbDeposit + .wealth-money-editor').matches('.wealth-ui-input[data-ui=input]')")
    assert evaluate("getComputedStyle(document.querySelector('#rbDeposit + .wealth-money-editor')).backgroundColor===getComputedStyle(document.getElementById('rbDeposit')).backgroundColor")
    assert evaluate("getComputedStyle(document.querySelector('#rbDeposit + .wealth-money-editor')).borderRadius===getComputedStyle(document.getElementById('rbDeposit')).borderRadius")
    # Real text insertion in the middle, with decimal precision and raw event delivery.
    evaluate("document.getElementById('bankAccountDialog').showModal();__source=document.getElementById('bankBalanceInput');__source.value='12345.67';WealthMoneyInput.scan(__source.form);__editor=__source.parentElement.querySelector('.wealth-money-editor');__editor.focus();__editor.setSelectionRange(2,2)")
    call('Input.insertText',{'text':'9'})
    assert evaluate('__source.value')=='129345.67'
    assert evaluate('__editor.value')=='129,345.67'
    evaluate("__editor.value='abc';__editor.dispatchEvent(new Event('input',{bubbles:true}))")
    assert evaluate('!__source.checkValidity()')
    evaluate("__editor.value='-6,578,788';__editor.dispatchEvent(new Event('input',{bubbles:true}));WealthMoneyInput.scan(__source.form)")
    assert evaluate('__source.checkValidity()')
    evaluate("__editor.blur();__editor.focus()")
    assert evaluate("__source.parentElement.querySelector('.korean-currency-hint').style.display")=='flex'
    assert evaluate("(()=>{const a=__editor.getBoundingClientRect(),h=__source.parentElement.querySelector('.korean-currency-hint').getBoundingClientRect();return h.left>=a.right&&h.top<a.bottom})()")
    evaluate(FRAMES)
    assert evaluate("(()=>{const d=document.getElementById('bankAccountDialog');return d.scrollWidth<=d.clientWidth+1})()")
    assert evaluate("(()=>{const f=document.getElementById('bankAccountForm'),a=f.elements.balance.parentElement.getBoundingClientRect(),m=f.elements.memo.parentElement.getBoundingClientRect();return m.top>=a.bottom&&Math.abs(m.width-a.width)<2})()")
    directory=Path('docs/mockups/shared-money-inline');directory.mkdir(parents=True,exist_ok=True)
    (directory/f'bank-{width}.png').write_bytes(base64.b64decode(call('Page.captureScreenshot',{'format':'png'})['data']))
    evaluate("document.getElementById('bankAccountDialog').close();document.getElementById('insuranceAccountDialog').showModal();WealthMoneyInput.scan(document.getElementById('insuranceAccountForm'))")
    evaluate(FRAMES)
    (directory/f'insurance-{width}.png').write_bytes(base64.b64decode(call('Page.captureScreenshot',{'format':'png'})['data']))
    # Types that do not represent money stay native. Currency switching keeps one editor.
    assert evaluate("document.querySelector('#holdingForm [name=quantity]').type")=='number'
    assert evaluate("!document.querySelector('#holdingForm [name=quantity]').classList.contains('wealth-money-source')")
    evaluate("document.getElementById('insuranceAccountDialog').close();const f=document.getElementById('holdingForm');f.elements.currency.value='USD';f.elements.currency.dispatchEvent(new Event('change',{bubbles:true}));WealthMoneyInput.scan(f)")
    assert evaluate("document.querySelector('#holdingForm [name=avg_price]').parentElement.querySelector('.usd-currency-hint').style.display")=='flex'
    # Trailing decimal edits keep a usable numeric source and precise display.
    evaluate("(()=>{const f=document.getElementById('holdingForm'),s=f.elements.avg_price,e=s.parentElement.querySelector('.wealth-money-editor');e.value='12,345.';e.dispatchEvent(new Event('input',{bubbles:true}))})()")
    assert evaluate("document.querySelector('#holdingForm [name=avg_price]').value")=='12345'
    assert evaluate("document.querySelector('#holdingForm .wealth-money-editor').value")=='12,345.'
    evaluate("(()=>{const s=document.querySelector('#accountEditForm [name=cash_usd]'),e=s.parentElement.querySelector('.wealth-money-editor');e.value='-';e.dispatchEvent(new Event('input',{bubbles:true}));window.__partialValid=s.validity.valid})()")
    assert evaluate('__partialValid') is False
    evaluate("document.getElementById('bankAccountForm').reset()")
    evaluate(FRAMES)
    assert evaluate("document.getElementById('bankBalanceInput').parentElement.querySelector('.wealth-money-editor').value")==''
