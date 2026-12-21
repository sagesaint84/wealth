"""Navigation and journal paging with synthetic, in-memory responses."""
from tests.test_account_reorder_runtime import chrome_preview, wait_for
from tests.test_static_transport_chrome import transport_server


BOOT = r"""
window.__journalRequests = [];
const nativeFetch = window.fetch;
window.fetch = function(url, options = {}) {
  const path = new URL(String(url), location.href).pathname;
  if (!path.startsWith('/api/trade-journal/')) return nativeFetch.apply(this, arguments);
  __journalRequests.push(path);
  const accounts = [{id:'a', owner:'아빠', label:'예시 계좌'}];
  const common = {revision:1, editor:'synthetic', accounts, owners:['아빠']};
  if (path.endsWith('/records')) {
    const day = new Intl.DateTimeFormat('en-CA', {timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'})
      .formatToParts(new Date());
    const part = key => day.find(p => p.type === key).value;
    const order_day = [part('year'),part('month'),part('day')].join('-');
    const items = Array.from({length:121}, (_, i) => ({
      id:'r'+i, owner:'아빠', account:'예시 계좌', account_id:'a', market:'kr',
      currency:'KRW', code:String(i).padStart(6,'0'), name:'예시 종목 '+i,
      order_day, order_time:'12:00:00', side:'buy', quantity:'1', amount:'10000',
      sector:'예시', method:'general'
    }));
    return Promise.resolve(Response.json({...common,items}));
  }
  if (path.endsWith('/plans')) return Promise.resolve(Response.json({...common,items:[]}));
  if (path.endsWith('/sync')) return Promise.resolve(Response.json({schedule:{enabled:false,kr:'20:50',us:'10:00'},markets:{}}));
  return Promise.resolve(Response.json({}));
};
"""


def test_holdings_and_money_journal_navigation_and_paging(chrome_preview):
    call, evaluate, _ = chrome_preview
    call('Page.addScriptToEvaluateOnNewDocument', {'source': BOOT})
    with transport_server(True) as port:
        call('Page.navigate', {'url': f'http://127.0.0.1:{port}/#invest'})
        wait_for(evaluate, '!!document.querySelector("[data-invest=holdings]") && !!document.querySelector("#rebalancingPanel")')
        assert evaluate('!document.querySelector("[data-invest=rebalancing], [data-invest=trades]")')
        evaluate('document.querySelector("[data-invest=holdings]").click()')
        assert evaluate('document.querySelector("#holdingsPanel").nextElementSibling.id === "rebalancingPanel"')
        assert evaluate('!!document.querySelector("#rebalancingPanel").getClientRects().length')
        evaluate('location.hash = "#trades"')
        wait_for(evaluate, 'document.querySelector("#tradePageStatus")?.textContent.includes("121")')
        assert evaluate('document.querySelector("#tradeJournalPanel").closest("[data-wealth-page]").dataset.wealthPage === "income"')
        assert evaluate('document.querySelector("#incomeTabs [data-income=trades]").getAttribute("aria-selected") === "true"')
        assert evaluate('document.querySelector("#tradeCount").textContent.includes("121")')
        assert evaluate('document.querySelectorAll("#tradeResults tbody tr:not(.journal-detail)").length') == 50
        evaluate('document.querySelector("#tradePageNext").click()')
        assert evaluate('document.querySelector("#tradePageStatus").textContent.includes("51–100")')
        evaluate('document.querySelector("#tradePageNext").click()')
        assert evaluate('document.querySelectorAll("#tradeResults tbody tr:not(.journal-detail)").length') == 21
        evaluate('document.querySelector("#tradePagePrev").click()')
        assert evaluate('document.querySelector("#tradePageStatus").textContent.includes("51–100")')
