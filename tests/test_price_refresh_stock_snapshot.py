import shutil
import subprocess
from pathlib import Path

import pytest

from tests.test_account_reorder_runtime import chrome_preview


def test_price_refresh_updates_today_stock_record_after_success():
    if not shutil.which("node"):
        pytest.skip("Node is required")
    controller = Path(__file__).resolve().parents[1] / "app/static/wealth-global-action-controller.js"
    script = r"""
const assert = require('node:assert/strict');
global.window = {
  WealthStartup: {canRead: () => true, loadVisible: async () => eventsForRead.push(['visible'])},
  dispatchEvent: () => {}
};
let eventsForRead = [];
global.document = {getElementById: () => null};
global.CustomEvent = class {};
require(process.argv[2]);
require(process.argv[1]);
async function run(fail, buttonId) {
  const events = [], handlers = {};
  eventsForRead = events;
  const app = {
    $: selector => ({addEventListener: (_event, fn) => { handlers[selector] = fn; }}),
    currentOwner: '모두',
    action: async (_button, request, after) => { try { await request(); await after(); } catch (_) {} },
    api: async (url, opts) => {
      events.push([url, opts.method]);
      if (fail && url === '/api/refresh-prices') throw Error('refresh failed');
      return {};
    },
    loadDashboard: async snapshot => events.push(['dashboard', snapshot]),
    apiSnapshot: null,
    invalidateStartupReads: () => events.push(['invalidate']),
    loadAssetRecords: async owner => events.push(['records', owner]),
    loadMarkets: async () => events.push(['markets'])
  };
  window.WealthGlobalActionController.bindPortfolioRefresh(app);
  await handlers['#'+buttonId]({currentTarget:{}});
  return events;
}
(async () => {
  for (const button of ['refreshButton','refreshMarketButton']) {
    assert.deepEqual(await run(false,button), [
      ['/api/refresh-prices','POST'], ['dashboard',true], ['/api/planning/snapshot-all','POST'], ['invalidate'], ['visible'], ['markets']
    ]);
    assert.deepEqual(await run(true,button), [['/api/refresh-prices','POST']]);
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
"""
    subprocess.run(["node", "-e", script, str(controller),
                    str(controller.with_name("wealth-financial-refresh.js"))], check=True)

def test_price_refresh_browser_snapshot_order(chrome_preview):
    from tests.test_account_reorder_runtime import wait_for
    from tests.test_settings_surface_chrome import start
    _, evaluate = start(chrome_preview, 1280)
    wait_for(evaluate, "window.WealthStartup?.canRead() && !loadAssetDataForUser.pending")
    evaluate(r"""(() => {
      const original = window.fetch;
      window.__snapshotCalls = [];
      window.fetch = function(input, options={}) {
        const url = new URL(input instanceof Request ? input.url : input, location.href);
        const method = (options.method || (input instanceof Request ? input.method : 'GET')).toUpperCase();
        if (url.origin === location.origin) {
          __snapshotCalls.push([method, url.pathname, url.search]);
          if (url.pathname === '/api/sync/all' && method === 'POST')
            return Promise.resolve(Response.json({message:'합성 동기화', brokers:[], synced:0, errors:[]}));
          if (url.pathname === '/api/refresh-prices' && method === 'POST')
            return Promise.resolve(Response.json({message:'합성 시세 갱신'}));
          if (url.pathname === '/api/planning/snapshot-all' && method === 'POST')
            return Promise.resolve(Response.json({message:'합성 저장'}));
          if (url.pathname === '/api/dashboard' && url.searchParams.get('record_snapshots') === 'true')
            return Promise.resolve(Response.json(rawDashboard));
        }
        return original.apply(this, arguments);
      };
      document.getElementById('refreshAllButton').click();
    })()""")
    wait_for(evaluate, "__snapshotCalls.some(c=>c[1]==='/api/planning/snapshot-all')")
    calls = evaluate("__snapshotCalls")
    refresh = next(i for i, c in enumerate(calls) if c[:2] == ['POST', '/api/refresh-prices'])
    snapshot = next(i for i, c in enumerate(calls) if c[1] == '/api/dashboard' and 'record_snapshots=true' in c[2])
    records = next(i for i, c in enumerate(calls) if c[:2] == ['POST', '/api/planning/snapshot-all'])
    assert refresh < snapshot < records, calls
