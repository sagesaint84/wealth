from tests.test_account_reorder_runtime import chrome_preview, wait_for


def test_compare_opens_current_records_and_edit(chrome_preview):
    call, evaluate, port = chrome_preview
    call('Page.navigate', {'url': f'http://127.0.0.1:{port}/#dividend'})
    wait_for(evaluate, "!!document.getElementById('dividendTaxCompareBtn') && typeof window.openDividendRecordDialog==='function'")
    evaluate("""(()=>{const original=fetch;window.fetch=(url,options)=>{
      if(String(url).startsWith('/api/actual-dividends?'))return Promise.resolve(new Response(JSON.stringify({records:[
        {id:'synthetic',date:'2026-11-27',name:'합성 종목',code:'005930',amount:1000,
         currency:'KRW',high_dividend_status:'공시 확인 대기',
         tax_estimate:{capital_exempt_amount_krw:0,high_dividend_applied_amount_krw:0}}
      ]}),{status:200,headers:{'Content-Type':'application/json'}}));
      return original.apply(window,arguments);
    };})()""")
    evaluate("document.getElementById('dividendTaxCompareBtn').click()")
    wait_for(evaluate, "document.getElementById('dividendTaxComparePanel').textContent.includes('합성 종목')")
    assert evaluate("document.querySelectorAll('#dividendTaxComparePanel a[target=_blank]').length") == 2
    evaluate("document.querySelector('[data-tax-compare-edit]').click()")
    assert evaluate("!!document.querySelector('#dividendRecordDialog[open],#dividendRecordDialog.show')") or evaluate(
        "!!document.querySelector('dialog[open]')")
