"""Chrome verifies independent typography settings against the real settings UI."""
from tests.test_account_reorder_runtime import chrome_preview, wait_for
from tests.test_settings_surface_chrome import start
from tests.test_workflow_ux_chrome import click

BOOT = r"""
window.__displaySaved=JSON.parse(sessionStorage.getItem('display-test')||'null')||{
 title_font:'pretendard',title_size:'normal',title_weight:'default',
 body_font:'pretendard',body_size:'normal',body_weight:'default',body_leading:'default',
 number_font:'body',number_size:'inherit',number_weight:'default',number_tabular:true
};
const displayFetch=window.fetch;
window.fetch=async function(url,options={}) {
 if(new URL(String(url),location.href).pathname==='/api/display-preferences'){
  if(options.method==='PUT'){
   __displaySaved=JSON.parse(options.body);
   sessionStorage.setItem('display-test',JSON.stringify(__displaySaved));
  }
  return {ok:true,json:async()=>structuredClone(__displaySaved)};
 }
 return displayFetch.apply(this,arguments);
};
"""


def test_display_typography_preview_save_reset(chrome_preview):
    call, evaluate = start(chrome_preview, 1280, BOOT)
    click(call, evaluate, '#settingsDesignTab')
    wait_for(evaluate, "!!document.querySelector('#designSave:not(:disabled)')")
    evaluate("""(()=>{
      for(const [id,value] of Object.entries({designTitleFont:'serif',designTitleSize:'larger',
        designBodyFont:'system',designBodySize:'small',designBodyLeading:'relaxed',
        designNumberFont:'mono',designNumberSize:'large',designNumberWeight:'bold'})){
        const e=document.getElementById(id);e.value=value;e.dispatchEvent(new Event('change',{bubbles:true}));
      }
    })()""")
    assert evaluate("document.documentElement.style.getPropertyValue('--wealth-title-scale')") == '1.25'
    assert evaluate("document.documentElement.style.getPropertyValue('--wealth-font-scale')") == '0.9'
    assert evaluate("document.documentElement.style.getPropertyValue('--wealth-number-scale')") == '1.12'
    assert evaluate("document.documentElement.style.getPropertyValue('--wealth-body-leading')") == '1.75'
    styles = evaluate("""(()=>{
      const box=document.createElement('div');
      box.innerHTML='<h2>제목</h2><p>본문</p><strong class="wealth-design-number">123</strong>';
      document.body.append(box);
      const result=[...box.children].map(e=>getComputedStyle(e).fontFamily);
      box.remove();return result;
    })()""")
    assert 'Georgia' in styles[0]
    assert 'system-ui' in styles[1]
    assert 'monospace' in styles[2]
    click(call, evaluate, '#designSave')
    wait_for(evaluate, "__displaySaved.number_font==='mono'")
    assert evaluate("__displaySaved.title_font") == 'serif'
    click(call, evaluate, '#designReset')
    wait_for(evaluate, "__displaySaved.number_font==='body'")
    assert evaluate("document.documentElement.style.getPropertyValue('--wealth-title-scale')") == '1'
