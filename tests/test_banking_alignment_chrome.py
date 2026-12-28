"""Bank column alignment and loan card layout in Chrome."""
from tests.test_account_reorder_runtime import chrome_preview, wait_for, BOOT, HELPERS


def test_bank_columns_and_loan_cards(chrome_preview):
    call, evaluate, port = chrome_preview
    call('Page.addScriptToEvaluateOnNewDocument', {'source': BOOT})
    call('Emulation.setDeviceMetricsOverride', {'width': 1600, 'height': 1000, 'deviceScaleFactor': 1, 'mobile': False})
    call('Page.navigate', {'url': f'http://127.0.0.1:{port}/#assets'})
    wait_for(evaluate, "document.readyState==='complete' && typeof renderSavings==='function' && !document.getElementById('accountOrderLock').disabled")
    evaluate('(()=>{' + HELPERS + "switchAccountCategory('banking');draw();return true;})()")
    result = evaluate("""(()=>{
      const tables=[...document.querySelectorAll('#banksListWrap .banks-table')];
      const columns=tables.map(t=>[...t.querySelectorAll('thead th')].map(n=>n.getBoundingClientRect().left));
      const cards=[...document.querySelectorAll('#loansGrid .loan-card')].slice(0,3).map(n=>({x:n.getBoundingClientRect().left,y:n.getBoundingClientRect().top}));
      return {columns,cards,labels:[...tables[0].querySelectorAll('tbody td')].map(n=>n.dataset.label)};
    })()""")
    assert len(result['columns']) >= 2
    assert all(abs(a-b)<1 for a,b in zip(*result['columns'][:2]))
    assert result['labels'][:4] == ['은행','계좌 이름','계좌 번호','소유자']
    assert len(result['cards']) == 3
    assert len({round(c['x']) for c in result['cards']}) == 3
    assert len({round(c['y']) for c in result['cards']}) == 1
    call('Emulation.setDeviceMetricsOverride', {'width': 390, 'height': 844, 'deviceScaleFactor': 1, 'mobile': True})
    assert evaluate("""(()=>{
      const cards=[...document.querySelectorAll('#loansGrid .loan-card')];
      return cards.every(n=>{const r=n.getBoundingClientRect();return r.left>=0 && r.right<=innerWidth;})
        && new Set(cards.map(n=>Math.round(n.getBoundingClientRect().left))).size===1;
    })()""")
