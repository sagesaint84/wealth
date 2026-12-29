import base64
import os
from pathlib import Path

from tests.test_account_reorder_runtime import chrome_preview, wait_for
from tests.test_settings_surface_chrome import start
from tests.test_workflow_ux_chrome import click

BOOT = r"""
const prefFetch=window.fetch;
window.fetch=async function(url,options={}){
 if(new URL(String(url),location.href).pathname==='/api/settings/automation/startup')
   return {ok:true,json:async()=>({prices:true,stock_record:true,snapshot:true,focus_refresh:true})};
 return prefFetch.apply(this,arguments);
};
"""


def test_automation_controls_and_text_save(chrome_preview):
    call, evaluate = start(chrome_preview, 1280, BOOT)
    click(call, evaluate, '#settingsNotificationsTab')
    wait_for(evaluate, "!document.getElementById('settingsNotificationsFields').disabled")
    assert evaluate("document.querySelector('.wealth-refresh-actions #refreshAllButton') !== null")
    for button in ("refreshButton", "syncAccountsButton"):
        assert evaluate(f"document.querySelector('#settingsNotificationsPanel #{button}').getBoundingClientRect().width > 0")
    assert evaluate("document.getElementById('settingsStartupPrices').checked")
    for key in ("Holdings", "Trades", "Realized", "Income"):
        assert evaluate(f"document.getElementById('settingsStartup{key}').getBoundingClientRect().width > 0")
        assert evaluate(f"document.getElementById('settingsStartup{key}').checked")
    if os.environ.get('WEALTH_AUTOMATION_CAPTURE'):
        evaluate("""(async()=>{document.getElementById('settingsStartupPrices').closest('h4')
          ?.scrollIntoView();document.getElementById('settingsStartupPrices').scrollIntoView({block:'center'});
          for(let i=0;i<4;i++)await new Promise(requestAnimationFrame);return true;})()""")
        image = call('Page.captureScreenshot', {'format': 'png'})['data']
        path = Path(os.environ['WEALTH_AUTOMATION_CAPTURE'])
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(base64.b64decode(image))
    evaluate("""(()=>{document.getElementById('settingsStartupPrices').checked=false;
      document.getElementById('settingsStartupTrades').click();
      document.getElementById('settingsStartupIncome').click();
      document.getElementById('settingsStartupStock').checked=false;
      document.getElementById('settingsText-daily_close-before').value='마감 확인';
      document.getElementById('notify-HIGH20').click();
      document.getElementById('technicalWeeklyAlert').click();
      document.getElementById('display-RSI_COOLING').click();
      document.getElementById('technicalKrTime').value='17:10';
      document.getElementById('settingsSaveAutomation').click();})()""")
    wait_for(evaluate, "__settingsProbe.requests.some(r=>r.path==='/api/settings/automation'&&r.method==='PATCH')")
    body=evaluate("__settingsProbe.requests.filter(r=>r.path==='/api/settings/automation'&&r.method==='PATCH').at(-1).body")
    signals = body['automation']['holding_signals']
    assert signals['notify']['HIGH20'] and not signals['display']['RSI_COOLING']
    assert signals['kr_time'] == '17:10'
    assert signals['weekly_alert'] and not signals['monthly_alert']
    startup = body['automation']['startup_refresh']
    assert startup['holdings'] and startup['realized']
    assert not startup['trades'] and not startup['income']
    assert body['automation']['startup_refresh']['prices'] is False
    assert body['automation']['startup_refresh']['stock_record'] is False
    assert body['automation']['startup_refresh']['snapshot'] is True
    assert body['automation']['notification_text']['daily_close']['before'] == '마감 확인'
