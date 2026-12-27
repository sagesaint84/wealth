import base64
import json
import os
from pathlib import Path

import pytest

from app.services.notification_templates import catalog_for_ui
from tests.test_account_reorder_runtime import chrome_preview, wait_for
from tests.test_settings_surface_chrome import start
from tests.test_workflow_ux_chrome import click


@pytest.mark.parametrize("width", [1280, 390])
def test_notification_template_edit_and_mask(chrome_preview, width):
    catalog = json.dumps(catalog_for_ui(), ensure_ascii=True)
    boot = """
const templateFetch=window.fetch;
window.fetch=async function(url,options={}){
 const response=await templateFetch.apply(this,arguments);
 if(new URL(String(url),location.href).pathname==='/api/settings/automation'){
   const data=await response.json();
   data.template_catalog=CATALOG;
   return {ok:response.ok,status:response.status,json:async()=>data};
 }
 return response;
};
""".replace("CATALOG", catalog)
    call, evaluate = start(chrome_preview, width, boot)
    click(call, evaluate, '#settingsNotificationsTab')
    wait_for(evaluate, "document.querySelectorAll('#settingsNotificationTemplates textarea').length===16")
    assert evaluate("document.querySelector('#settingsNotificationTemplates textarea').value.includes('{name}')")
    assert evaluate("document.querySelectorAll('#settingsNotificationTemplates .notification-template-preview').length") == 16
    wait_for(evaluate, "document.getElementById('settingsBotStatus').textContent.includes('••••••••')")
    assert evaluate("document.getElementById('settingsBotToken').value") == ''
    if os.environ.get('WEALTH_TEMPLATE_CAPTURE'):
        evaluate("""(async()=>{const d=document.querySelector('#settingsNotificationTemplates details');
          document.querySelectorAll('body *').forEach(e=>{if(e.childElementCount===0&&e.textContent.includes('가상 미리보기에서는 저장하지 않습니다'))e.style.display='none';});
          d.open=true; d.scrollIntoView({block:'start'});for(let i=0;i<5;i++)await new Promise(requestAnimationFrame);return true;})()""")
        image=call('Page.captureScreenshot', {'format':'png'})['data']
        path=Path(os.environ['WEALTH_TEMPLATE_CAPTURE']) / f'{width}.png'
        path.parent.mkdir(parents=True,exist_ok=True)
        path.write_bytes(base64.b64decode(image))
    evaluate("""(()=>{const input=document.querySelector('#settingsNotificationTemplates textarea');
      input.value='알림 {name}';input.dispatchEvent(new Event('input',{bubbles:true}));})()""")
    assert '예시기업' in evaluate("document.querySelector('#settingsNotificationTemplates .notification-template-preview').textContent")
    evaluate("document.getElementById('settingsSaveAutomation').click()")
    wait_for(evaluate, "__settingsProbe.requests.some(r=>r.path==='/api/settings/automation'&&r.method==='PATCH')")
    body=evaluate("__settingsProbe.requests.filter(r=>r.path==='/api/settings/automation'&&r.method==='PATCH').at(-1).body")
    assert body['automation']['notification_templates']['ipo_sub_tomorrow']=='알림 {name}'
