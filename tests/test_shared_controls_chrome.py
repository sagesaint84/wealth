import base64
import os
from pathlib import Path

import pytest

from tests.test_account_reorder_runtime import chrome_preview, wait_for
from tests.test_settings_surface_chrome import start
from tests.test_workflow_ux_chrome import click

BOOT = """
let displayPrefs={title_font:'pretendard',title_size:'normal',title_weight:'default',
 body_font:'pretendard',body_size:'normal',body_weight:'default',body_leading:'default',
 number_font:'body',number_size:'inherit',number_weight:'default',number_tabular:true};
const controlsFetch=window.fetch;
window.fetch=async function(url,options={}){
 if(new URL(String(url),location.href).pathname==='/api/display-preferences'){
   if(options.method==='PUT')displayPrefs=JSON.parse(options.body);
   return {ok:true,status:200,json:async()=>({...displayPrefs})};
 }
 return controlsFetch.apply(this,arguments);
};
"""


@pytest.mark.parametrize("width", [390, 1280])
@pytest.mark.parametrize("theme", ["purple", "oled", "white"])
def test_shared_design_controls(chrome_preview, width, theme):
    call, evaluate = start(chrome_preview, width, BOOT)
    click(call, evaluate, "#settingsDesignTab")
    wait_for(evaluate, "!!document.querySelector('#designTitleFont') && !document.getElementById('settingsDesignPanel').hidden")
    click(call, evaluate, f"[data-design-theme={theme}]")
    wait_for(evaluate, f"document.querySelector('[data-design-theme={theme}]').getAttribute('aria-pressed')==='true'")
    controls = evaluate("""[...document.querySelectorAll('#settingsDesignPanel select')].map(e=>{
      const s=getComputedStyle(e);return {background:s.backgroundColor,scheme:s.colorScheme,border:s.borderTopStyle};
    })""")
    assert len(controls) == 21
    assert evaluate("[...document.querySelectorAll('#settingsDesignPanel select')].every(e=>e.selectedOptions.length===1 && !!e.selectedOptions[0].textContent)")
    assert all(c["background"] != "rgba(0, 0, 0, 0)" and c["border"] == "solid" for c in controls)
    assert all(c["scheme"] == ("light" if theme == "white" else "dark") for c in controls)
    assert evaluate("""(()=>{const b=document.querySelector('[data-design-theme][aria-pressed=true]');
      return b.classList.contains('wealth-ui-button') && getComputedStyle(b).backgroundColor!=='rgba(0, 0, 0, 0)';})()""")
    assert evaluate("""(()=>{const e=document.createElement('select');document.body.append(e);
      const s=getComputedStyle(e);const result=s.backgroundColor!=='rgba(0, 0, 0, 0)' && s.borderTopStyle==='solid';
      e.remove();return result;})()""")
    if theme == "purple" and os.environ.get("WEALTH_CONTROLS_CAPTURE"):
        evaluate("""(async()=>{document.querySelector('#settingsDesignPanel .design-type-group')
          .closest('.settings-section').scrollIntoView({block:'start'});
          document.querySelectorAll('.toast').forEach(e=>e.style.display='none');
          for(let i=0;i<5;i++)await new Promise(requestAnimationFrame);return true;})()""")
        path = Path(os.environ["WEALTH_CONTROLS_CAPTURE"]) / f"{width}.png"
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(base64.b64decode(call("Page.captureScreenshot", {"format": "png"})["data"]))


def test_visible_native_controls_across_settings(chrome_preview):
    call, evaluate = start(chrome_preview, 1280, BOOT)
    for tab in ["Api", "Notifications", "Design"]:
        click(call, evaluate, f"#settings{tab}Tab")
        controls = evaluate("""[...document.querySelectorAll('#settingsSurface button, #settingsSurface select')]
          .filter(e=>e.getClientRects().length && getComputedStyle(e).visibility!=='hidden')
          .filter(e=>['rgb(239, 239, 239)','rgb(240, 240, 240)','rgb(255, 255, 255)'].includes(getComputedStyle(e).backgroundColor))
          .map(e=>({tag:e.tagName,id:e.id,cls:e.className,text:e.textContent.slice(0,35)}))""")
        assert controls == [], f"{tab}: {controls}"


def test_visible_native_controls_across_main_views(chrome_preview):
    call, evaluate = start(chrome_preview, 1280, BOOT)
    for view in ["home", "invest", "assets", "income", "settings"]:
        click(call, evaluate, f"[data-wealth-view={view}]")
        wait_for(evaluate, f"location.hash==='#%s'" % view)
        controls = evaluate("""[...document.querySelectorAll('button,select')]
          .filter(e=>e.getClientRects().length && getComputedStyle(e).visibility!=='hidden')
          .filter(e=>['rgb(239, 239, 239)','rgb(240, 240, 240)'].includes(getComputedStyle(e).backgroundColor))
          .map(e=>({tag:e.tagName,id:e.id,cls:e.className,text:e.textContent.slice(0,35)}))""")
        assert controls == [], f"{view}: {controls}"


def test_selects_follow_body_size_preference(chrome_preview):
    call, evaluate = start(chrome_preview, 1280, BOOT)
    click(call, evaluate, "#settingsDesignTab")
    wait_for(evaluate, "document.getElementById('designBodySize').value==='normal'")
    sizes = []
    for size in ["small", "normal", "larger"]:
        evaluate(f"""(()=>{{const e=document.getElementById('designBodySize');
          e.value='{size}';e.dispatchEvent(new Event('change',{{bubbles:true}}));}})()""")
        result = evaluate("""(()=>{const probe=document.createElement('span');
          probe.style.fontSize='var(--ui-text-body)';document.body.append(probe);
          const result=[getComputedStyle(document.getElementById('designTitleFont')).fontSize,
            getComputedStyle(probe).fontSize];probe.remove();return result;})()""")
        assert result[0] == result[1]
        sizes.append(float(result[0].removesuffix("px")))
    assert sizes[0] < sizes[1] < sizes[2]


def test_caption_size_is_independent(chrome_preview):
    call, evaluate = start(chrome_preview, 1280, BOOT)
    click(call, evaluate, "#settingsDesignTab")
    wait_for(evaluate, "!!document.getElementById('designCaptionSize')")
    evaluate("""(()=>{const e=document.getElementById('designCaptionSize');e.value='larger';
      e.dispatchEvent(new Event('change',{bubbles:true}));})()""")
    assert evaluate("document.documentElement.style.getPropertyValue('--wealth-font-scale')") == "1"
    assert evaluate("getComputedStyle(document.querySelector('.design-preview .wealth-caption')).fontSize") == "15px"
    click(call, evaluate, "#designSave")
    wait_for(evaluate, "document.documentElement.dataset.captionSize==='custom'")


def test_typography_role_overrides(chrome_preview):
    call, evaluate = start(chrome_preview, 1280, BOOT)
    click(call, evaluate, "#settingsDesignTab")
    wait_for(evaluate, "!!document.getElementById('designChartSize')")
    evaluate("""(()=>{for(const [id,value] of Object.entries({
      designControlSize:'large',designTableSize:'small',designChartSize:'larger',
      designCaptionFont:'serif',designChartFont:'system'})){
      const e=document.getElementById(id);e.value=value;e.dispatchEvent(new Event('change',{bubbles:true}));
    }})()""")
    assert evaluate("document.documentElement.dataset.controlSize") == "custom"
    assert evaluate("document.documentElement.dataset.tableSize") == "custom"
    assert evaluate("document.documentElement.dataset.chartSize") == "custom"
    result = evaluate("""(()=>{const box=document.createElement('div');
      box.innerHTML='<table><tr><td>표</td></tr></table><svg class="wealth-unified-chart"><text>축</text></svg>';
      document.body.append(box);const result=[getComputedStyle(box.querySelector('td')).fontSize,
      getComputedStyle(box.querySelector('text')).fontSize];box.remove();return result;})()""")
    assert result == ["10.8px", "15px"]
    preview = evaluate("""(()=>{const p=document.querySelector('.design-preview');
      return ['input','td','svg text','code','.wealth-caption','.design-preview-body']
        .map(selector=>!!p.querySelector(selector));})()""")
    assert all(preview)
    assert evaluate("getComputedStyle(document.querySelector('.design-preview td')).fontSize") == "10.8px"
    assert evaluate("getComputedStyle(document.querySelector('.design-preview svg text')).fontSize") == "15px"
    if os.environ.get("WEALTH_CONTROLS_CAPTURE"):
        evaluate("""(async()=>{const d=document.getElementById('designChartSize').closest('details');
          d.open=true;d.scrollIntoView({block:'start'});document.querySelectorAll('.toast').forEach(e=>e.style.display='none');
          for(let i=0;i<5;i++)await new Promise(requestAnimationFrame);return true;})()""")
        path = Path(os.environ["WEALTH_CONTROLS_CAPTURE"]) / "typography-details.png"
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(base64.b64decode(call("Page.captureScreenshot", {"format": "png"})["data"]))
        evaluate("""(async()=>{document.querySelector('.design-preview').scrollIntoView({block:'center'});
          for(let i=0;i<5;i++)await new Promise(requestAnimationFrame);return true;})()""")
        path.with_name("typography-preview.png").write_bytes(
            base64.b64decode(call("Page.captureScreenshot", {"format": "png"})["data"]))
    click(call, evaluate, "#designSave")
    wait_for(evaluate, "displayPrefs.chart_size==='larger'")
