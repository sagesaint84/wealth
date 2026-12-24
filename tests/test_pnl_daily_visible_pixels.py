"""Check that long daily PnL charts actually paint their visible bars."""

import base64
import io
import json
import threading
import time
import urllib.request
from urllib.parse import urlsplit

import pytest

from tests.chrome_harness import chrome_session
from tests.test_realized_pnl_viewport import StaticPreview, _chrome_path, static_preview_server


class LongDailyPreview(StaticPreview):
    def do_GET(self):
        if urlsplit(self.path).path == '/api/realized-pnl':
            records = [
                {'date': '2021-01-01', 'owner': '모두', 'broker': '가상증권', 'name': '가상종목', 'pnl_krw': 500000},
                {'date': '2026-12-22', 'owner': '모두', 'broker': '가상증권', 'name': '가상종목', 'pnl_krw': 150000},
                {'date': '2026-12-24', 'owner': '모두', 'broker': '가상증권', 'name': '가상종목', 'pnl_krw': -271967},
            ]
            self.send({'records': records, 'monthly': [], 'available_years': [2021, 2026]})
            return
        super().do_GET()


@pytest.mark.parametrize('width,height', [(390, 844), (1440, 900)])
def test_long_daily_chart_paints_latest_and_oldest_bars(width, height):
    websocket = pytest.importorskip('websocket')
    image = pytest.importorskip('PIL.Image')
    chrome = _chrome_path()
    if chrome is None:
        pytest.skip('Chromium browser unavailable')
    server = static_preview_server(LongDailyPreview)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    connection = None
    try:
        with chrome_session(chrome, 'wealth-daily-pixels-') as (_, port, _):
            targets = json.load(urllib.request.urlopen(f'http://127.0.0.1:{port}/json', timeout=5))
            target = next(item for item in targets if item.get('type') == 'page')
            connection = websocket.create_connection(target['webSocketDebuggerUrl'], timeout=30)
            request_id = 0

            def call(method, params=None):
                nonlocal request_id
                request_id += 1
                connection.send(json.dumps({'id': request_id, 'method': method, 'params': params or {}}))
                while True:
                    response = json.loads(connection.recv())
                    if response.get('id') == request_id:
                        assert 'error' not in response, response
                        return response['result']

            def evaluate(expression):
                result = call('Runtime.evaluate', {'expression': expression, 'returnByValue': True, 'awaitPromise': True})
                assert 'exceptionDetails' not in result, result
                return result['result'].get('value')

            call('Emulation.setDeviceMetricsOverride', {'width': width, 'height': height, 'deviceScaleFactor': 1, 'mobile': width < 500})
            call('Page.navigate', {'url': f'http://127.0.0.1:{server.server_port}/#pnl'})
            for _ in range(150):
                if evaluate("!!window.WealthUnifiedTimeseries && !!document.querySelector('#pnlBarChartWrap .wealth-unified-flow-bar')"):
                    break
                time.sleep(0.1)
            assert evaluate("!!document.querySelector('#pnlBarChartWrap .wealth-unified-flow-bar')")
            evaluate("(async()=>{const u=window.WealthUnifiedTimeseries; u.modes.pnl=window.WealthTimeseriesPeriodCore.MODES.DAY; await u.renderPnl(); await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))); document.querySelector('#pnlBarChartWrap .wealth-unified-viewport').scrollIntoView({block:'center'});})()")

            for date, direction, color in [('2026-12-24', 'initial', 'blue'), ('2021-01-01', 'start', 'red')]:
                rect = evaluate("""(async()=>{
                  const viewport=document.querySelector('#pnlBarChartWrap .wealth-unified-viewport');
                  viewport.scrollLeft= %s;
                  await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
                  const bar=viewport.querySelector('.wealth-unified-flow-bar[data-bucket-key="%s"]');
                  const b=bar.getBoundingClientRect(), v=viewport.getBoundingClientRect();
                  const s=viewport.querySelector('svg'), sr=s.getBoundingClientRect();
                  return {date:'%s',x:b.x,y:b.y,w:b.width,h:b.height,
                    viewport:{x:v.x,y:v.y,width:v.width,client:viewport.clientWidth,scroll:viewport.scrollLeft,total:viewport.scrollWidth},
                    svg:{x:sr.x,y:sr.y,width:sr.width,viewBox:s.getAttribute('viewBox')},
                    visible:b.left>=v.left-1 && b.right<=v.right+1 && b.top>=v.top && b.bottom<=v.bottom+1};
                })()""" % ("viewport.scrollLeft" if direction == 'initial' else '0', date, date))
                assert rect['visible'] and rect['w'] >= 2 and rect['h'] >= 2, json.dumps(rect)
                shot = call('Page.captureScreenshot', {'format': 'png', 'captureBeyondViewport': False})
                screenshot = image.open(io.BytesIO(base64.b64decode(shot['data']))).convert('RGB')
                x, y, w, h = (rect[key] for key in ('x', 'y', 'w', 'h'))
                pixels = screenshot.crop((int(x), int(y), int(x+w), int(y+h))).getdata()
                matches = sum(1 for red, green, blue in pixels if blue > 150 and green > 90 and red < 120) if color == 'blue' else sum(
                    1 for red, green, blue in pixels if red > 170 and green < 130 and blue < 150)
                assert matches > 2, (date, rect, matches)
    finally:
        if connection:
            connection.close()
        server.shutdown()
        server.server_close()
