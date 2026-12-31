"""Native dialog geometry and role hierarchy with synthetic, read-only data."""
import base64
import json

import pytest

from tests.test_account_reorder_runtime import chrome_preview, wait_for
from tests.test_savings_contributions_chrome import BOOT
from tests.test_settings_surface_chrome import FRAMES, click, no_overflow, start


SIZES = {
    'compact': 'accountCashDialog ledgerCardPayDialog familyManagerDialog forcePasswordModal changePasswordModal'.split(),
    'wide': 'ipoHistoricalImportDialog accountImportDialog importDialog accountEditDialog insuranceAccountDialog realEstateDialog ledgerCardsDialog ledgerExcelDialog pnlImportDialog adminUsersModal'.split(),
    'xwide': ['stockChartDialog'],
    'standard': 'holdingDialog dividendImportDialog assetRecordDialog accountAddDialog bankAccountDialog savingAccountDialog savingContributionsDialog nationalPensionHistoryDialog loanAccountDialog realEstateSellDialog ledgerTxDialog ledgerRecurringDialog dividendRecordDialog pnlRecordDialog ipoManualSaleDialog wealth-history-dialog'.split(),
}
WIDTHS = {'compact': 500, 'standard': 620, 'wide': 760, 'xwide': 900}
GUARD = r'''
window.__dialogProbe={mutations:[],charts:[],emptyChart:false};
const dialogFetch=window.fetch;
window.fetch=async function(url,options={}){
 const address=new URL(String(url),location.href),method=(options.method||'GET').toUpperCase();
 if(address.origin!==location.origin)throw new Error('External request prohibited');
 if(address.pathname==='/api/realized-auto-collect' && method==='POST')
  return {ok:true,status:200,json:async()=>({status:'ok'})};
 if(!['GET','HEAD'].includes(method)){
  __dialogProbe.mutations.push({url:String(url),method});
  if(address.pathname==='/api/refresh-prices')return {ok:false,status:503,json:async()=>({detail:'Read-only synthetic preview'})};
  throw new Error('Mutation prohibited');
 }
 if(address.pathname.startsWith('/api/stock-chart/')){
  __dialogProbe.charts.push(address.search);
  const candles=__dialogProbe.emptyChart?[]:Array.from({length:20},(_,i)=>({date:`2026-10-${String(i+1).padStart(2,'0')}`,close:10000+i*100,volume:1000+i*10}));
  return {ok:true,status:200,json:async()=>({candles})};
 }
 if(address.pathname==='/api/auth/me'&&__dialogProbe.forcePassword){
  const response=await dialogFetch.apply(this,arguments),data=await response.json();
  return {ok:true,status:200,json:async()=>({...data,must_change_password:true})};
 }
 return dialogFetch.apply(this,arguments);
};
'''
MEASURE = r'''(()=>{
const box=e=>{const r=e.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height};};
const d=document.querySelector('dialog[open]'),h=d.querySelector('.dialog-head h2'),c=d.querySelector('.dialog-head .close');
const localScroll=e=>{for(let p=e.parentElement;p&&p!==d;p=p.parentElement)if(['auto','scroll'].includes(getComputedStyle(p).overflowX))return true;return false;};
const overflow=[...d.querySelectorAll('input,select,textarea,button,p,h2,h3,h4,.form-grid,.admin-table-wrap')]
 .filter(e=>e.getClientRects().length&&!localScroll(e)).filter(e=>{const r=e.getBoundingClientRect(),b=box(d);return r.left<b.left-1||r.right>b.right+1;})
 .map(e=>e.id||e.className||e.tagName);
const roles={};for(const [name,selector] of Object.entries({description:'.dialog-description,.ipo-manual-sale-note',subheading:'.dialog-subheading',empty:'.dialog-empty,#ledgerCardsList .empty,#ledgerRecurringList .empty,.admin-empty-cell'})){
 roles[name]=[...d.querySelectorAll(selector)].filter(e=>e.getClientRects().length).map(e=>({font:parseFloat(getComputedStyle(e).fontSize),line:getComputedStyle(e).lineHeight,color:getComputedStyle(e).color}));}
return {id:d.id||'wealth-history-dialog',className:d.className,box:box(d),title:h&&box(h),titleFont:h&&getComputedStyle(h).fontSize,
close:c&&box(c),closeName:c&&(c.getAttribute('aria-label')||c.textContent),scroll:d.scrollWidth,client:d.clientWidth,overflow,roles,
controls:[...d.querySelectorAll('input,select,textarea')].filter(e=>e.getClientRects().length).map(e=>({id:e.id,width:box(e).width,height:box(e).height,font:getComputedStyle(e).fontSize}))};
})()'''


def screenshot(call, path):
    path.write_bytes(base64.b64decode(call('Page.captureScreenshot', {'format': 'png'})['data']))


def fits(row, width):
    assert row['box']['left'] >= -1, row
    assert row['box']['right'] <= width + 1, row
    assert row['scroll'] <= row['client'] + 1, row
    assert not row['overflow'], row
    if row['close']:
        close, title, bounds = row['close'], row['title'], row['box']
        assert 40 <= close['width'] <= 46 and 40 <= close['height'] <= 46, row
        assert bounds['left'] <= close['left'] < close['right'] <= bounds['right'], row
        assert bounds['top'] <= close['top'] < close['bottom'] <= bounds['bottom'], row
        assert title['right'] <= close['left'] + 1, row
        assert row['closeName'] != '×', row
    else:
        assert row['id'] == 'forcePasswordModal', row


@pytest.mark.parametrize('width', [1280, 390])
@pytest.mark.parametrize('theme', ['purple', 'white', 'oled'])
def test_all_dialog_roles_geometry_and_readonly_lifecycle(chrome_preview, width, theme, tmp_path):
    call, evaluate = start(chrome_preview, width, BOOT + GUARD)
    call('Emulation.setDeviceMetricsOverride', {'width': width, 'height': 844 if width == 390 else 900,
         'deviceScaleFactor': 1, 'mobile': width == 390})
    wait_for(evaluate, "!!document.getElementById('nationalPensionHistoryDialog')&&!!window.WealthSavingsContributions")
    # Authentication's existing price-refresh POST is synthetic in GUARD. Measure
    # dialog actions separately from that initial page bootstrap request.
    evaluate('window.bootstrapMutations=__dialogProbe.mutations.splice(0)')
    assert all(item['url'] == '/api/refresh-prices' for item in evaluate('bootstrapMutations'))
    evaluate("document.querySelector('.toast')?.classList.remove('show')")
    evaluate(f"document.documentElement.dataset.theme={json.dumps(theme)}")
    evaluate("currentOwner='모두';renderSavings(__contributions.savings,__contributions.banks,[],'모두');WealthSavingsContributions.open('housing')")
    evaluate("document.getElementById('savingContributionsDialog').close();openLedgerRecurringModal();document.getElementById('ledgerRecurringDialog').close()")
    evaluate("document.getElementById('adminUserListTbody').innerHTML='<tr><td class=admin-empty-cell colspan=4>등록된 사용자가 없습니다.</td></tr>'")
    evaluate("openStockChart('SYN','가상 종목',10000,'KRW')")
    wait_for(evaluate, "!!document.querySelector('#stockChartContainer svg')")
    evaluate("document.getElementById('stockChartDialog').close()")
    evaluate("window.dialogSheet=[...document.styleSheets].find(s=>s.href&&s.href.includes('wealth-dialog-system.css'))")
    # Width/header changes must preserve form-control typography and dimensions.
    form_styles = r'''[...document.querySelectorAll('dialog label,dialog input,dialog select,dialog textarea,dialog .button')]
      .filter(e=>!e.matches('.close')).map(e=>{const s=getComputedStyle(e);return [e.id,e.name,s.fontSize,s.fontWeight,s.lineHeight,s.padding,s.height];})'''
    evaluate('dialogSheet.disabled=true')
    old_styles = evaluate(form_styles)
    old_titles = evaluate("""(()=>{const fonts={};for(const d of document.querySelectorAll('dialog')){
      const title=d.querySelector('.dialog-head h2');if(!title)continue;
      d.showModal();fonts[d.id||'wealth-history-dialog']=getComputedStyle(title).fontSize;d.close();}return fonts;})()""")
    evaluate('dialogSheet.disabled=false')
    assert evaluate(form_styles) == old_styles
    rows = []
    representatives = {'familyManagerDialog', 'savingContributionsDialog', 'ledgerCardsDialog', 'stockChartDialog', 'adminUsersModal'}
    for size, ids in SIZES.items():
        for dialog_id in ids:
            selector = '.wealth-history-dialog' if dialog_id == 'wealth-history-dialog' else '#' + dialog_id
            evaluate(f"document.querySelector({json.dumps(selector)}).showModal()")
            evaluate(FRAMES)
            row = evaluate(MEASURE)
            rows.append(row)
            fits(row, width)
            assert row['box']['width'] == (366 if width == 390 else WIDTHS[size]), row
            assert row['titleFont'] == old_titles[dialog_id], row
            for role in row['roles']['description']:
                assert role['font'] == 12, row
            for role in row['roles']['subheading']:
                assert role['font'] == (15 if dialog_id == 'savingContributionsDialog' else 14), row
            for role in row['roles']['empty']:
                assert role['font'] == 12, row
            if dialog_id == 'adminUsersModal':
                assert evaluate("document.querySelector('#adminUsersModal .admin-empty-cell').getBoundingClientRect().width<=document.querySelector('#adminUsersModal .admin-table-wrap').clientWidth+1")
            if dialog_id in representatives:
                screenshot(call, tmp_path / f'{dialog_id}-{width}-{theme}.png')
            evaluate(f"document.querySelector({json.dumps(selector)}).close()")
    (tmp_path / 'dialog-matrix.json').write_text(json.dumps(rows, ensure_ascii=False, indent=2), encoding='utf-8')
    # Data tables keep their intentional local scroll; only empty tables shrink.
    evaluate("document.getElementById('adminUserListTbody').innerHTML='<tr><td>synthetic</td><td>일반 사용자</td><td>활성</td><td>관리</td></tr>';document.getElementById('adminUsersModal').showModal()")
    fits(evaluate(MEASURE), width)
    if width == 390:
        assert evaluate("document.querySelector('#adminUsersModal .admin-table-wrap').scrollWidth>document.querySelector('#adminUsersModal .admin-table-wrap').clientWidth")
    evaluate("document.getElementById('adminUsersModal').close()")
    # A long Korean title exercises wrapping independently of existing short titles.
    for dialog_id in ('familyManagerDialog', 'holdingDialog', 'adminUsersModal', 'stockChartDialog'):
        evaluate(f"window.longDialog=document.getElementById({json.dumps(dialog_id)});window.longTitle=longDialog.querySelector('.dialog-head h2');window.oldTitle=longTitle.innerHTML;longTitle.textContent='매우 긴 예·적금 상품 및 자동이체 납입 내역 관리';longDialog.showModal()")
        evaluate(FRAMES)
        fits(evaluate(MEASURE), width)
        evaluate('longDialog.close();longTitle.innerHTML=oldTitle')
    # Real close delegation and Escape remain usable; forced-password stays mandatory.
    evaluate("document.getElementById('holdingDialog').showModal()")
    click(call, evaluate, '#holdingDialog .close')
    assert not evaluate("document.getElementById('holdingDialog').open")
    evaluate("document.getElementById('holdingDialog').showModal()")
    call('Input.dispatchKeyEvent', {'type': 'keyDown', 'key': 'Escape', 'code': 'Escape', 'windowsVirtualKeyCode': 27})
    call('Input.dispatchKeyEvent', {'type': 'keyUp', 'key': 'Escape', 'code': 'Escape', 'windowsVirtualKeyCode': 27})
    evaluate(FRAMES)
    assert not evaluate("document.getElementById('holdingDialog').open")
    evaluate("openStockChart('SYN','가상 종목',10000,'KRW')")
    wait_for(evaluate, "!!document.querySelector('#stockChartContainer svg')")
    click(call, evaluate, '#stockChartPeriodTabs [data-period="1W"]')
    wait_for(evaluate, "document.querySelector('#stockChartPeriodTabs [data-period=\"1W\"]').classList.contains('active')&&document.getElementById('stockChartContainer').textContent.includes('60분봉')")
    assert '?period=1W' in evaluate('__dialogProbe.charts')
    for resized in (390, 1280, width):
        call('Emulation.setDeviceMetricsOverride', {'width': resized, 'height': 900, 'deviceScaleFactor': 1, 'mobile': resized == 390})
        evaluate(FRAMES)
        fits(evaluate(MEASURE), resized)
        assert evaluate("document.querySelector('#stockChartContainer svg').getBoundingClientRect().width<=document.getElementById('stockChartContainer').clientWidth+1")
    evaluate("document.getElementById('stockChartDialog').close()")
    no_overflow(evaluate, width)
    evaluate('__dialogProbe.forcePassword=true;initAuthSession()')
    wait_for(evaluate, "document.getElementById('forcePasswordModal').open")
    call('Input.dispatchKeyEvent', {'type': 'keyDown', 'key': 'Escape', 'code': 'Escape', 'windowsVirtualKeyCode': 27})
    call('Input.dispatchKeyEvent', {'type': 'keyUp', 'key': 'Escape', 'code': 'Escape', 'windowsVirtualKeyCode': 27})
    evaluate(FRAMES)
    assert evaluate("document.getElementById('forcePasswordModal').open")
    evaluate("document.getElementById('forcePasswordModal').close()")
    assert evaluate('__dialogProbe.mutations') == []
    assert evaluate('__contributions.writes') == []
    assert evaluate('__settingsProbe.errors') == []


@pytest.mark.parametrize('width', [1280, 390])
def test_global_actions_and_split_date_inputs(chrome_preview, width):
    call, evaluate = start(chrome_preview, width, BOOT + GUARD + r"""
const guardedFetch = window.fetch;
window.__permissionFailures = [];
window.__dividendPreviewRequests = [];
window.fetch = async function(input, options) {
  const address = new URL(input instanceof Request ? input.url : String(input), location.href);
  const method = (options?.method || (input instanceof Request ? input.method : 'GET')).toUpperCase();
  if (address.origin === location.origin && address.pathname === '/api/actual-dividends/estimate' &&
      !address.search && method === 'POST') {
    __dividendPreviewRequests.push({path: address.pathname, method});
    return Response.json({tax_type_label: '합성 세금', estimated: true, gross_amount: 0, tax: 0});
  }
  const response = await guardedFetch.apply(this, arguments);
  if ([401, 403].includes(response.status)) __permissionFailures.push(response.status);
  return response;
};
""")
    wait_for(evaluate, "WealthStartup.canRead() && !loadAssetDataForUser.pending")
    assert evaluate("typeof WealthGlobalActionController.bind === 'function' && typeof setupAutoAdvancingDateInput === 'function'")
    startup = evaluate('__dialogProbe.mutations.splice(0)')
    assert all(item['url'] == '/api/refresh-prices' for item in startup)

    def route(name, ready):
        evaluate(f"location.hash={json.dumps(name)}")
        wait_for(evaluate, ready)

    def open_and_close(button, dialog):
        count = evaluate('__settingsProbe.dialogs')
        click(call, evaluate, button)
        wait_for(evaluate, f"document.getElementById('{dialog}').open")
        assert evaluate('__settingsProbe.dialogs') == count + 1
        if dialog == 'dividendRecordDialog':
            wait_for(evaluate, '__dividendPreviewRequests.length > 0')
        click(call, evaluate, f'#{dialog} .close')
        assert not evaluate(f"document.getElementById('{dialog}').open")

    route('assets', "document.querySelector('.wealth-workspace').dataset.activeView === 'assets'")
    click(call, evaluate, '#topbarFamilyTabs [data-owner="아빠"]')
    assert evaluate("currentOwner === '아빠'")
    for category, button, dialog in [
        ('securities', '#addAccountBtn', 'accountAddDialog'),
        ('banking', '#addBankIntegratedBtn', 'bankAccountDialog'),
        ('real_estate', '#addRealEstateBtn', 'realEstateDialog'),
    ]:
        click(call, evaluate, f'.account-cat-tab[data-cat="{category}"]')
        assert evaluate('WealthAssetCategoryState.current()') == category
        open_and_close(button, dialog)

    for tab, button, dialog in [
        ('pnl', '#addPnlBtn', 'pnlRecordDialog'),
        ('dividend', '#addDividendBtn', 'dividendRecordDialog'),
    ]:
        route(tab, f"document.querySelector('.wealth-workspace').dataset.incomeTab === '{tab}'")
        open_and_close(button, dialog)
    evaluate('__settingsProbe.confirmAllowed=false')
    confirm_count = evaluate('__settingsProbe.confirms.length')
    evaluate("document.getElementById('clearAllDividendBtn').closest('details').open=true")
    click(call, evaluate, '#clearAllDividendBtn')
    assert evaluate('__settingsProbe.confirms.length') == confirm_count + 1
    assert evaluate('__dialogProbe.mutations') == []
    assert evaluate('__permissionFailures') == []
    assert evaluate('__settingsProbe.errors') == []
    print(f'GLOBAL_ACTION_{width}=PASS', flush=True)

    callers = {
        'pnlSplitDateWrap': 'pnlRecordDialog',
        'divSplitDateWrap': 'dividendRecordDialog',
        'ledgerTxSplitDateWrap': 'ledgerTxDialog',
        'ledgerPaySplitDateWrap': 'ledgerCardPayDialog',
    }

    def show_date_fields(wrapper, dialog):
        evaluate(f"""
        (() => {{
          document.getElementById('{dialog}').showModal();
          const wrap = document.getElementById('{wrapper}');
          window.__dateParts = [...wrap.querySelectorAll('.date-part')];
          window.__dateNative = wrap.querySelector('input[type=date]');
        }})()
        """)

    def close_date_fields(dialog):
        evaluate(f"document.getElementById('{dialog}').close()")

    def type_text(text):
        call('Input.insertText', {'text': text})

    for wrapper, dialog in callers.items():
        show_date_fields(wrapper, dialog)
        assert evaluate(f"document.getElementById('{wrapper}').dataset.autoAdvancingInit") == 'true'
        evaluate("""
        __dateNative.value='2025-04-03';
        """)
        assert evaluate('__dateParts.map(part => part.value)') == ['2025', '04', '03']
        assert evaluate(f"""
        (() => {{
          const original = document.getElementById('{wrapper}')._syncFromNative;
          setupAutoAdvancingDateInput('#{wrapper}');
          setupAutoAdvancingDateInput('#{wrapper}');
          return original === document.getElementById('{wrapper}')._syncFromNative;
        }})()
        """), wrapper
        evaluate("""
        window.__nativeDateEvents = [];
        for (const kind of ['input', 'change']) {
          __dateNative.addEventListener(kind, event => __nativeDateEvents.push([event.type, event.target.value]));
        }
        __dateParts.forEach(part => { part.value=''; });
        __dateParts[0].focus();
        """)
        type_text('2024')
        assert evaluate('document.activeElement === __dateParts[1]'), wrapper
        type_text('2')
        assert evaluate('document.activeElement === __dateParts[2]'), wrapper
        type_text('29')
        assert evaluate('__dateNative.value') == '2024-02-29', wrapper
        assert evaluate('__nativeDateEvents') == [['input', '2024-02-29'], ['change', '2024-02-29']], wrapper

        evaluate("""
        (() => {
          const clipboardData = new DataTransfer();
          clipboardData.setData('text/plain', '2025/4/1');
          __dateParts[0].focus();
          __dateParts[0].dispatchEvent(new ClipboardEvent('paste', {clipboardData, bubbles: true, cancelable: true}));
        })()
        """)
        assert evaluate('__dateNative.value') == '2025-04-01', wrapper
        assert evaluate('document.activeElement === __dateParts[2]'), wrapper
        evaluate('__dateParts[2].select()')
        type_text('31')
        assert evaluate('__dateNative.value') == '2025-04-30', wrapper
        assert evaluate('__dateParts[2].value') == '30', wrapper
        close_date_fields(dialog)
        print(f'{width}px {wrapper}: focus, native value/events, paste, leap day, month end and repeat bind PASS', flush=True)

    for wrapper, dialog in callers.items():
        show_date_fields(wrapper, dialog)
        evaluate("""
        __dateNative.value='2024-02-29';
        window.__composition = [];
        __dateParts[2].addEventListener('input', event => {
          if (event.isComposing) __composition.push(event.data);
        });
        __dateParts[2].focus();
        __dateParts[2].setSelectionRange(0, 2);
        """)
        call('Input.imeSetComposition', {'text': '한', 'selectionStart': 1, 'selectionEnd': 1})
        assert evaluate('__composition') == ['한'], wrapper
        assert evaluate('__dateNative.value') == '2024-02-29', wrapper
        assert evaluate('document.activeElement === __dateParts[2]'), wrapper
        assert evaluate('__dateParts[2].value') == '한', f'{wrapper}: composing text was overwritten'
        call('Input.imeSetComposition', {'text': '', 'selectionStart': 0, 'selectionEnd': 0})
        close_date_fields(dialog)

    for wrapper, dialog in callers.items():
        show_date_fields(wrapper, dialog)
        for index, committed, expected, next_focus in [
            (0, '2025', '2025-04-15', 1),
            (1, '6', '2024-06-15', 2),
            (2, '30', '2024-04-30', 2),
        ]:
            for text, final_date in [('한', '2024-04-15'), (committed, expected)]:
                evaluate(f"""
                __dateNative.value='2024-04-15';
                __nativeDateEvents.length=0;
                window.__imePart=__dateParts[{index}];
                __imePart.focus();
                __imePart.select();
                """)
                end = len(text)
                call('Input.imeSetComposition', {'text': text, 'selectionStart': end, 'selectionEnd': end})
                assert evaluate('__imePart.value') == text, (wrapper, index, text)
                assert evaluate('document.activeElement === __imePart'), (wrapper, index)
                assert evaluate('__dateNative.value') == '2024-04-15', (wrapper, index)
                assert evaluate('__nativeDateEvents') == [], (wrapper, index)
                type_text(text)
                assert evaluate('__dateNative.value') == final_date, (wrapper, index, text)
                if text == '한':
                    assert evaluate('__imePart.value') == '', (wrapper, index)
                    assert evaluate('document.activeElement === __imePart'), (wrapper, index)
                    assert evaluate('__nativeDateEvents') == [], (wrapper, index)
                else:
                    assert evaluate(f'document.activeElement === __dateParts[{next_focus}]'), (wrapper, index)
                    assert evaluate('__imePart.value') == final_date.split('-')[index], (wrapper, index)
                    events = [['input', final_date], ['change', final_date]]
                    assert evaluate('__nativeDateEvents') == events, (wrapper, index)
                    evaluate("__imePart.dispatchEvent(new InputEvent('input', {inputType:'insertCompositionText', bubbles:true}))")
                    assert evaluate('__nativeDateEvents') == events, (wrapper, index)
        close_date_fields(dialog)
    assert evaluate('__dialogProbe.mutations') == []
    assert evaluate('__permissionFailures') == []
    assert evaluate('__settingsProbe.errors') == []
    assert not [event for event in evaluate.load_errors if event.get('method') == 'Runtime.exceptionThrown']
    wait_for(evaluate, '__dividendPreviewRequests.length > 0')
    preview_requests = evaluate('__dividendPreviewRequests')
    assert all(request == {'path': '/api/actual-dividends/estimate', 'method': 'POST'} for request in preview_requests)
    assert evaluate('__dialogProbe.mutations') == []
    print(f'READONLY_PREVIEW_POST_{width}={len(preview_requests)} MUTATION_REQUESTS_{width}=0', flush=True)
    print(f'SPLIT_DATE_{width}=PASS', flush=True)


@pytest.mark.parametrize('kind', ['pnl', 'dividend'])
def test_income_record_save_boundaries(chrome_preview, kind):
    _, evaluate = start(chrome_preview, 1280, GUARD)
    evaluate(f"location.hash={json.dumps(kind)}")
    wait_for(evaluate, f"document.querySelector('.wealth-workspace').dataset.incomeTab === {json.dumps(kind)}"
                       " && WealthStartup.canRead() && !loadAssetDataForUser.pending && !setIncomeTab.pendingTarget")
    scenario = r'''
const check=(value,message)=>{if(!value)throw new Error(message);};
const pnl=kind==='pnl', dialog=document.getElementById(kind+'RecordDialog');
const form=document.getElementById(kind+'RecordForm'), field=name=>form.elements.namedItem(name);
const endpoint=pnl?'/api/realized-pnl':'/api/actual-dividends';
const open=pnl?window.openPnlRecordDialog:window.openDividendRecordDialog;
const save=pnl?window.saveRealizedPnlRecord:window.saveActualDividendRecord;
const amount=pnl?'pnl':'amount', won=amount+'_krw';
const detail=document.getElementById(kind+'MonthlyDetail');
const selector='#'+detail.id+' .detail-table-wrap';
const writes=[], stock=[], fx=[];
let holdFx=false, stockStarted, lastClose;
const guardedFetch=window.fetch, nativeScroll=window.scrollTo;
const response=(body,status=200)=>Response.json(body,{status});
const hold=(requests,url)=>new Promise(resolve=>requests.push({url,resolve:(body,status)=>resolve(response(body,status))}));
window.fetch=function(input,options={}) {
  const url=new URL(input instanceof Request?input.url:input,location.href);
  const method=(options.method||(input instanceof Request?input.method:'GET')).toUpperCase();
  if(url.origin===location.origin){
    if(method==='GET'&&url.pathname==='/api/stock-search'){
      const pending=hold(stock,url);
      stockStarted?.();
      stockStarted=null;
      return pending;
    }
    if(method==='GET'&&url.pathname==='/api/historical-fx'){
      return holdFx?hold(fx,url):Promise.resolve(response({rate:1300}));
    }
    if(method==='POST'&&url.pathname==='/api/actual-dividends/estimate'){
      return Promise.resolve(response({tax_type_label:'합성 배당',gross_amount:15,tax:2.5}));
    }
    if(['POST','PUT'].includes(method)&&(url.pathname===endpoint||url.pathname.startsWith(endpoint+'/'))){
      writes.push({path:url.pathname,method,body:JSON.parse(options.body),
        contentType:new Headers(options.headers).get('content-type')});
      return Promise.resolve(response({message:'합성 저장 완료'}));
    }
  }
  return guardedFetch.apply(this,arguments);
};
const frame=()=>new Promise(requestAnimationFrame);
const take=(requests,message)=>{
  check(requests.length===1,message+' count '+requests.length);
  return requests.shift();
};
const name='합성 저장 경계 종목';
const date='2026-10-07';
async function prepare(id='',code=' syn '){
  if(dialog.open)dialog.close();
  await lastClose;
  await open(id?{id,date,owner:'모두',currency:'USD',fx_rate:1300}:null);
  check(dialog.open&&form.dataset.recordId===id,'opened expected record '+id);
  lastClose=new Promise(resolve=>dialog.addEventListener('close',resolve,{once:true}));
  const values={date,owner:'모두',broker:' 합성증권 ',account_name:' 합성계좌 ',code,
    name:' '+name+' ',currency:'USD',fx_rate:1300,memo:' 합성 메모 ',[amount]:12.5,[won]:0};
  Object.assign(values,pnl?{asset_type:'stock',is_ipo:'false'}:
    {capital_dividend_mode:'HIGH_DIVIDEND',gross_amount:15,tax:2.5,estimated_tax_rate:15,
      capital_exempt_amount:'',high_dividend_amount:10});
  for(const [key,value] of Object.entries(values))field(key).value=value;
  await frame();
  return form;
}
function saved(start,{id='',code='SYN',currency='USD',dateValue=date}={}){
  check(writes.length===start+1,'one synthetic write');
  const expected={date:dateValue,owner:'모두',broker:'합성증권',account_name:'합성계좌',code,name,
    currency,fx_rate:1300,memo:'합성 메모',[amount]:12.5,[won]:16250,
    ...(pnl?{asset_type:'stock',fx_pnl_krw:0,is_ipo:false}:
      {capital_dividend_mode:'MANUAL_OFF',high_dividend_mode:'MANUAL_ON',gross_amount:15,
        tax:2.5,estimated_tax_rate:0.15,capital_exempt_amount:null,high_dividend_amount:10})};
  const {path,method,body,contentType}=writes[start];
  check(path===endpoint+(id?'/'+id:'')&&method===(id?'PUT':'POST')&&contentType==='application/json','write contract');
  const sort=o=>JSON.stringify(Object.entries(o).sort(([a],[b])=>a.localeCompare(b)));
  check(sort(body)===sort(expected),'payload '+JSON.stringify(body));
  check(!dialog.open,'successful save closed dialog');
}
function replaceScrollTarget(){
  document.querySelector(selector)?.remove();
  const wrap=document.createElement('div'),content=document.createElement('div');
  wrap.className='detail-table-wrap';
  Object.assign(wrap.style,{display:'block',height:'64px',overflow:'auto'});
  content.style.height='320px';wrap.append(content);detail.prepend(wrap);
  return wrap;
}
const spacer=document.createElement('div');
spacer.style.height='1600px';document.body.append(spacer);
try {
  await prepare();
  const originalWrap=replaceScrollTarget();
  originalWrap.scrollTop=36;
  nativeScroll.call(window,{top:120,behavior:'instant'});
  const savedY=window.scrollY,savedTop=originalWrap.scrollTop;
  check(savedY>0&&savedTop===36,'nonzero scroll fixture');
  const scrollCalls=[];let rebuilt;
  window.scrollTo=function(options,...args){
    if(options?.behavior==='instant'&&options.top===savedY){
      scrollCalls.push(options.top);
      if(scrollCalls.length===1)rebuilt=replaceScrollTarget();
    }
    return nativeScroll.call(window,options,...args);
  };
  await save();saved(0);
  await frame();
  window.scrollTo=nativeScroll;
  check(scrollCalls.length===2&&window.scrollY===savedY,'page scroll restores immediately and on RAF');
  check(rebuilt&&rebuilt!==originalWrap&&rebuilt.scrollTop===savedTop,'replacement detail scroll restored');

  await prepare('synthetic-edit');await save();saved(1,{id:'synthetic-edit'});
  for(const change of ['close','input','record']){
    await prepare('synthetic-edit','');
    const before=writes.length, pending=save();
    const lookup=take(stock,'save lookup');
    check(lookup.url.searchParams.get('q')===name,'lookup uses trimmed name');
    if(change==='close')dialog.close();
    if(change==='input'){
      field('memo').value='새 사용자 입력';
      field('memo').dispatchEvent(new Event('input',{bubbles:true}));
    }
    if(change==='record')form.dataset.recordId='synthetic-other';
    lookup.resolve({code:'LATE',currency:'KRW'});
    await pending;
    check(writes.length===before&&field('code').value===''&&field('currency').value==='USD','discard after '+change);
    if(change==='input')check(field('memo').value==='새 사용자 입력'&&dialog.open,'typed value kept');
    if(change==='record')check(form.dataset.recordId==='synthetic-other'&&dialog.open,'new record kept');
  }

  await prepare('','');
  const autocompleteStarted=new Promise(resolve=>{stockStarted=resolve;});
  field('name').dispatchEvent(new Event('change',{bubbles:true}));
  // Release autocomplete while the separate save lookup is still pending.
  await autocompleteStarted;
  const autocomplete=take(stock,'autocomplete request');
  const autoSave=save(),lookup=take(stock,'save lookup alongside autocomplete');
  autocomplete.resolve({found:true,code:'STALE',name,currency:'KRW'});
  await frame();
  check(field('code').value===''&&field('currency').value==='USD','old autocomplete did not update form');
  lookup.resolve({found:true,name,code:'FRESH',currency:'KRW'});
  await autoSave;saved(2,{code:'FRESH',currency:'KRW'});
  check(field('code').value==='FRESH'&&field('currency').value==='KRW','save lookup applied');

  await prepare('','');
  holdFx=true;
  field('date').value='2026-10-08';
  field('date').dispatchEvent(new Event('change',{bubbles:true}));
  const fxLookup=take(fx,'historical FX request');
  const fxSave=save(),fxStock=take(stock,'save lookup alongside FX');
  check(fxLookup.url.searchParams.get('date')==='2026-10-08','historical FX request date');
  // Resolving fetch does not complete Response.json() or the change handler.
  // Signal completion when the product writes the readonly won display.
  const displayedWon=field(won);
  const nativeValue=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value');
  const previousValue=Object.getOwnPropertyDescriptor(displayedWon,'value');
  const fxDisplayed=new Promise(resolve=>{
    Object.defineProperty(displayedWon,'value',{configurable:true,get:nativeValue.get,set(value){
      nativeValue.set.call(this,value);
      resolve();
    }});
  });
  try {
    fxLookup.resolve({rate:1400});holdFx=false;
    await fxDisplayed;
  } finally {
    if(previousValue)Object.defineProperty(displayedWon,'value',previousValue);
    else delete displayedWon.value;
  }
  const shownRate=field('fx_rate').value, shownWon=displayedWon.value;
  const fxState=JSON.stringify({rate:shownRate,won:shownWon,currency:field('currency').value,amount:field(amount).value});
  check(Number(shownRate)===1400,'FX rate expected 1400: '+fxState);
  check(Number(shownWon)===17500,'FX won display expected 17500: '+fxState);
  fxStock.resolve({found:true,name,code:'FX',currency:'USD'});
  await fxSave;saved(3,{code:'FX',dateValue:'2026-10-08'});

  await prepare('','');
  const fallback=save();
  take(stock,'failed lookup').resolve({detail:'합성 검색 실패'},503);
  await fallback;
  check(writes.length===4&&dialog.open,'unconfirmed code keeps form open');
  check(__dialogProbe.mutations.every(({url})=>new URL(url,location.href).pathname==='/api/refresh-prices'),
    'no save escaped the synthetic request handler '+JSON.stringify(__dialogProbe.mutations));
  return {writes:writes.length,remainingLookups:stock.length+fx.length};
} finally {
  window.fetch=guardedFetch;window.scrollTo=nativeScroll;spacer.remove();
  if(dialog.open)dialog.close();
}
'''
    assert evaluate(f'(async(kind)=>{{{scenario}}})({json.dumps(kind)})') == {
        'writes': 4, 'remainingLookups': 0,
    }


@pytest.mark.parametrize('kind', ['pnl', 'dividend'])
def test_income_record_delete_boundaries(chrome_preview, kind):
    _, evaluate = start(chrome_preview, 1280, GUARD)
    evaluate(f"location.hash={json.dumps(kind)}")
    ready = (f"document.querySelector('.wealth-workspace').dataset.incomeTab === {json.dumps(kind)}"
             " && WealthStartup.canRead() && !loadAssetDataForUser.pending && !setIncomeTab.pendingTarget")
    if kind == 'pnl':
        ready += " && WealthStartup.visible('realizedPnlPanel')"
    wait_for(evaluate, ready)
    scenario = r'''
const pnl=kind==='pnl', id='synthetic-delete', owner='합성 가족', year='2024', tradeType='ipo';
const endpoint=pnl?'/api/realized-pnl':'/api/actual-dividends';
const record={id,date:'2024-04-12',name:'합성 종목',pnl_krw:1200,amount_krw:1200,income_kind:'dividend'};
const confirmMessage=`'2024-04-12 합성 종목 (${money(1200)})' ${pnl?'매도 실현손익':'배당'} 내역을 삭제할까요?`;
// Keep the scroll fixture outside the live income panel, which may redraw in
// the background after navigation while this synthetic delete is running.
const detail=document.createElement('div'), yearSelect=document.getElementById('pnlYearSelect');
const scrollSelector=pnl?'#pnlMonthlyDetail .detail-table-wrap':'#dividendMonthlyDetail .div-detail-grid, #dividendMonthlyDetail .detail-table-wrap';
const yearChildren=[...yearSelect.childNodes], yearValue=yearSelect.value;
const original={fetch:window.fetch,confirm:window.confirm,scroll:window.scrollTo,y:window.scrollY,
  querySelector:document.querySelector.bind(document),getDetail:WealthUnifiedTimeseries.getDetail,
  renderPnl:window.renderRealizedPnl,loadDividend:window.loadActualDividends};
const trace=[], blocked=[];
let approved=false, failed=false, replacement;
const successMessage='합성 삭제 완료', errorMessage='합성 삭제 실패';
const same=(actual,expected,label)=>{
  if(JSON.stringify(actual)!==JSON.stringify(expected))throw new Error(label+': '+JSON.stringify(actual));
};
const frame=()=>new Promise(requestAnimationFrame);
function replaceTable(){
  const wrap=document.createElement('div'),content=document.createElement('div');
  wrap.className=pnl?'detail-table-wrap':'div-detail-grid';
  Object.assign(wrap.style,{display:'block',height:'64px',overflow:'auto'});
  content.style.height='320px';wrap.append(content);detail.replaceChildren(wrap);
  return wrap;
}
const spacer=document.createElement('div');
spacer.style.height='1600px';
try {
  document.body.append(detail);
  document.querySelector=selector=>selector===scrollSelector
    ? detail.querySelector(pnl?'.detail-table-wrap':'.div-detail-grid')
    : original.querySelector(selector);
  document.body.append(spacer);
  detail.style.display='block';
  const initial=replaceTable();
  initial.scrollTop=36;
  original.scroll.call(window,{top:120,behavior:'instant'});
  const savedY=window.scrollY;
  same([savedY>0,initial.scrollTop],[true,36],'scroll fixture');

  window.confirm=message=>{trace.push(['confirm',message]);return approved;};
  WealthUnifiedTimeseries.getDetail=key=>key===kind?{items:[record]}:original.getDetail(key);
  window.fetch=function(input,options={}){
    const url=new URL(input instanceof Request?input.url:input,location.href);
    const method=(options.method||(input instanceof Request?input.method:'GET')).toUpperCase();
    if(url.origin===location.origin&&method==='DELETE'&&url.pathname===endpoint+'/'+id&&!url.search){
      trace.push([method,url.pathname]);
      return Promise.resolve(failed?Response.json({detail:errorMessage},{status:503}):Response.json({message:successMessage}));
    }
    if(url.origin!==location.origin||!['GET','HEAD'].includes(method)){
      blocked.push([method,url.pathname]);
      throw new Error('Unexpected request blocked: '+method+' '+url.pathname);
    }
    if(pnl&&method==='GET'&&url.pathname===endpoint&&url.searchParams.get('owner')===owner){
      trace.push(['pnl',url.searchParams.get('owner'),url.searchParams.get('year'),url.searchParams.get('trade_type')]);
      return Promise.resolve(Response.json({records:[],available_years:[year],deleteProbe:true}));
    }
    return original.fetch.apply(this,arguments);
  };

  // Run the exported deletion actions with real API handling and isolated refresh boundaries.
  const app={api,money,$:selector=>document.querySelector(selector),html:escapeHtml,currentOwner:owner,realEstateFeature:{rawRealEstates:[]},
    toast:(message,isError=false)=>trace.push(['toast',message,isError]),
    loadDashboard:async()=>{trace.push(['dashboard']);},
    renderRealEstateWithOwner:scope=>trace.push(['real-estate',scope]),
    updateOverviewCardsAllTime:async scope=>{trace.push(['overview',scope]);}};
  const income=WealthIncomeFeatureController.create(app);
  income.legacyState.selectedPnlYear=year;
  income.legacyState.currentPnlTradeType=tradeType;
  const remove=pnl?income.actions.deletePnl:income.actions.deleteDividend;
  const button=document.createElement('button');button.dataset.id=id;
  const rebuild=()=>{
    replacement=replaceTable();
    original.scroll.call(window,{top:0,behavior:'instant'});
  };
  window.renderRealizedPnl=data=>{
    if(data?.deleteProbe)rebuild();
    else original.renderPnl(data);
  };
  window.loadActualDividends=async (scope,...args)=>{
    if(scope!==owner)return original.loadDividend(scope,...args);
    trace.push(['dividend',scope]);rebuild();
  };
  const scrollCalls=[];
  window.scrollTo=function(options,...args){
    scrollCalls.push([options.top,options.behavior]);
    return original.scroll.call(window,options,...args);
  };

  const confirmOnly=[['confirm',confirmMessage]], request=[...confirmOnly,['DELETE',endpoint+'/'+id]];
  await remove(button);
  same(trace,confirmOnly,'cancel');
  same(scrollCalls,[],'cancel scroll');

  trace.length=0;approved=true;
  await remove(button);
  await frame();
  const refresh=pnl?[['dashboard'],['pnl',owner,year,tradeType],['real-estate',owner]]:[['dividend',owner]];
  same(trace,[...request,['toast',successMessage,false],...refresh,['overview',owner]],'success sequence');
  same(scrollCalls,[[savedY,'instant'],[savedY,'instant']],'immediate and frame scroll');
  same([initial.isConnected,Boolean(replacement?.isConnected),window.scrollY,replacement?.scrollTop],
    [false,true,savedY,36],'scroll restored on replacement table');

  trace.length=0;scrollCalls.length=0;failed=true;
  await remove(button);
  same(trace,[...request,['toast',errorMessage,true]],'failure sequence');
  same(scrollCalls,[],'failure scroll');

  // Existing bank, savings, loan, insurance and real-estate callers use these defaults.
  trace.length=0;
  await WealthOperationFeedback.confirmAndDelete(app,{
    confirmMessage:'합성 기본 삭제 확인',request:async()=>{trace.push(['request']);},
    successMessage:'합성 기본 삭제 완료',afterSuccess:async()=>{trace.push(['after']);},
  });
  same(trace,[['confirm','합성 기본 삭제 확인'],['request'],['toast','합성 기본 삭제 완료',false],
    ['dashboard'],['after']],'shared default refresh sequence');
  same(blocked,[],'unexpected network writes');
  return true;
} finally {
  window.fetch=original.fetch;window.confirm=original.confirm;window.scrollTo=original.scroll;
  document.querySelector=original.querySelector;
  WealthUnifiedTimeseries.getDetail=original.getDetail;
  window.renderRealizedPnl=original.renderPnl;window.loadActualDividends=original.loadDividend;
  detail.remove();
  if(pnl){yearSelect.replaceChildren(...yearChildren);yearSelect.value=yearValue;}
  spacer.remove();original.scroll.call(window,{top:original.y,behavior:'instant'});
}
'''
    assert evaluate(f'(async(kind)=>{{{scenario}}})({json.dumps(kind)})') is True


@pytest.mark.parametrize('kind', ['add', 'edit'])
def test_securities_account_save_boundaries(chrome_preview, kind):
    _, evaluate = start(chrome_preview, 1280, GUARD)
    wait_for(evaluate, 'WealthStartup.canRead() && rawDashboard?.accounts?.length'
                       ' && !loadAssetDataForUser.pending')
    scenario = r'''
const adding=kind==='add', stem=adding?'accountAdd':'accountEdit', id='demo-stock-b';
const form=document.getElementById(stem+'Form'), dialog=document.getElementById(stem+'Dialog');
const button=document.getElementById(stem+'SaveBtn'), other=document.getElementById(adding?'accountEditSaveBtn':'accountAddSaveBtn');
const field=name=>form.elements.namedItem(name), payloadInput=()=>[...new FormData(form)];
const account=data=>data.accounts.find(item=>item.id===id);
const original={fetch:window.fetch,alert:window.alert,toast:window.toast,render:window.render,
  raw:rawDashboard,dashboard,owner:currentOwner,close:dialog.close,closeDescriptor:Object.getOwnPropertyDescriptor(dialog,'close')};
const server=structuredClone(rawDashboard), thisYear=new Date().getFullYear(), year=String(thisYear-1), prior=String(thisYear-2);
const history=[{year,deposit:2100000,is_deductible:true,income_level:'low'},
  {year:prior,deposit:1400000,is_deductible:true,income_level:'low'}];
Object.assign(account(server),{broker:'합성증권',name:'합성 기존 IRP',owner:'엄마',account_type:'irp',
  account_no:'기존 번호',stock_value_krw:100000,tax_deductible:true,income_level:'low',yearly_contributions:history});
server.summary.usd_krw_rate=1400;
const url='/api/accounts'+(adding?'':'/'+id), method=adding?'POST':'PUT';
const save=adding?window.saveNewAccount:window.saveEditAccount;
const otherSave=adding?window.saveEditAccount:window.saveNewAccount;
const busy=node=>[node.disabled,node.getAttribute('aria-busy'),node.textContent];
const idle=busy(button), otherIdle=busy(other), pending=[true,'true','처리 중…'];
const trace=[], writes=[], blocked=[];
let respond, awaitingWrite=false;
const same=(actual,expected,label)=>{
  if(JSON.stringify(actual)!==JSON.stringify(expected))throw new Error(label+': '+JSON.stringify(actual));
};
const json=(body,status=200)=>({ok:status===200,status,json:async()=>body});
const settled=()=>new Promise(resolve=>{
  const observer=new MutationObserver(()=>{
    if(!button.disabled){observer.disconnect();resolve();}
  });
  observer.observe(button,{attributes:true,attributeFilter:['disabled']});
});
function prepare(failed){
  if(adding)accountFeature.actions.openAccountAddDialog();
  else openAccountEditDialog(account(rawDashboard));
  same(dialog.open,true,'production dialog opens');
  const name=adding?'account_name':'name';
  const values={broker:adding?' 합성증권 ':'  ',[name]:adding?' 합성 신규 IRP ':failed?' 합성 수정 중 ':' ',
    account_no:failed?' SYN-20 ':' ',owner:failed?'아빠':'',account_type:'irp',tax_deductible:'false',
    income_level:failed?'':'high',annual_deposit:'3200000',isa_transfer_amount:failed?'':'1700000',
    isa_transfer_year:failed?'':'2025',cash_krw:failed?'':'550000',cash_usd:failed?'':'12.5'};
  for(const [name,value] of Object.entries(values))field(name).value=value;
  if(!adding)form.querySelector('.pension-entry-year').value=year+'년';
}
function expected(failed){
  const name=adding?'합성 신규 IRP':failed?'합성 수정 중':'합성 기존 IRP';
  const income_level=failed?'low':'high';
  const entry={year:adding?'2026':year,deposit:3200000,is_deductible:false,income_level};
  return {broker:'합성증권',...(adding?{account_name:name}:{}),name,account_no:failed?'SYN-20':'',
    owner:failed?'아빠':adding?'모두':'엄마',account_type:'irp',tax_deductible:false,income_level,
    annual_deposit:3200000,isa_transfer_amount:failed?0:1700000,isa_transfer_year:failed?'2026':'2025',
    yearly_contributions:adding?[entry]:[entry,history[1]],cash_krw:failed?0:550000,cash_usd:failed?0:12.5};
}
try {
  currentOwner='모두';rawDashboard=structuredClone(server);dashboard=structuredClone(server);
  window.alert=message=>trace.push(['alert',message]);
  window.toast=(message,isError=false)=>trace.push(['toast',message,isError,dialog.open]);
  window.render=data=>{
    if(awaitingWrite)trace.push(['render',account(data)?.cash_krw,account(data)?.owner]);
    return original.render(data);
  };
  dialog.close=function(...args){
    const result=original.close.apply(this,args);
    trace.push(['close',dialog.open]);
    return result;
  };
  window.fetch=function(input,options={}){
    const address=new URL(input instanceof Request?input.url:input,location.href);
    const requestMethod=(options.method||(input instanceof Request?input.method:'GET')).toUpperCase();
    if(address.origin===location.origin&&address.pathname===url&&!address.search&&requestMethod===method){
      awaitingWrite=false;
      trace.push([method,dialog.open]);
      writes.push({method:requestMethod,path:address.pathname,contentType:new Headers(options.headers).get('Content-Type'),
        body:JSON.parse(options.body)});
      return new Promise(resolve=>{respond=resolve;});
    }
    if(address.origin!==location.origin||!['GET','HEAD'].includes(requestMethod)){
      blocked.push([requestMethod,address.pathname]);
      return Promise.resolve(json({detail:'Read-only synthetic preview'},403));
    }
    if(requestMethod==='GET'&&address.pathname==='/api/dashboard'){
      trace.push(['dashboard',dialog.open]);
      return Promise.resolve(json(structuredClone(server)));
    }
    return original.fetch.apply(this,arguments);
  };

  for(const failed of [false,true]){
    prepare(failed);
    const before=payloadInput(), count=writes.length, payload=expected(failed);
    const done=settled();
    trace.length=0;awaitingWrite=true;
    button.click();
    const submitted=adding?[['POST',true]]:[['render',payload.cash_krw,payload.owner],['close',false],['PUT',false]];
    same(trace,submitted,'save begins in the existing order');
    same(writes.slice(count),[{method,path:url,contentType:'application/json',body:payload}],'exact request');
    same([busy(button),busy(other)],[pending,otherIdle],'only the active save is pending');
    if(!adding){
      const cash=payload.cash_krw+payload.cash_usd*1400;
      for(const data of [rawDashboard,dashboard]){
        const optimistic=account(data);
        same([optimistic.name,optimistic.owner,optimistic.cash_krw,optimistic.cash_usd,optimistic.cash_total_krw],
          [payload.name,payload.owner,payload.cash_krw,payload.cash_usd,cash],'optimistic update before response');
      }
    }
    await save();
    same(writes.length,count+1,'pending guard rejects a second save');
    await otherSave();
    // The other controller reaches its own validation while this request is still pending.
    same(trace.pop(),['alert',adding?'계좌 식별자(ID)를 찾을 수 없습니다. 다시 시도해 주세요.':'증권사와 계좌 이름을 모두 입력해 주세요.'],
      'the other guard does not share pending');
    same([busy(button),busy(other)],[pending,otherIdle],'other validation restores its own button');
    same(writes.length,count+1,'other validation sends no request');

    if(!failed&&!adding)Object.assign(account(server),payload);
    const error='합성 저장 실패';
    respond(failed?json({detail:error},503):json({message:'합성 저장 완료'}));
    await done;
    same(busy(button),idle,'busy state restored');
    if(failed){
      const alertPrefix=adding?'계좌 추가 중 오류가 발생했습니다: ':'계좌 정보 저장 중 오류가 발생했습니다: ';
      const aftermath=[['alert',alertPrefix+error],['toast',error,true,adding]];
      if(!adding)aftermath.push(['dashboard',false]);
      same(trace,[...submitted,...aftermath],'failure feedback and refresh policy');
      if(adding)same([dialog.open,payloadInput()],[true,before],'failed add keeps dialog and inputs');
      else same([dialog.open,account(rawDashboard).name,account(rawDashboard).owner,account(dashboard).cash_krw],
        [false,'합성 기존 IRP','엄마',550000],'failed edit reloads the saved account');
    }else{
      const message=adding?'[합성 신규 IRP] 🌿 세액공제 제외(비공제) 계좌가 추가되었습니다.':
        '[합성 기존 IRP] 🌿 세액공제 제외(비공제) (납입 ₩3,200,000) 저장되었습니다.';
      same(trace,[...submitted,...(adding?[['close',false]]:[]),['toast',message,false,false],['dashboard',false]],'success sequence');
      same(dialog.open,false,'successful save closes dialog');
      if(adding)same([field('broker').value,field('account_name').value,field('annual_deposit').value,field('owner').value],
        ['','','','모두'],'successful add resets the form');
    }
  }
  same(blocked,[],'unexpected network writes');
  return true;
} finally {
  window.fetch=original.fetch;window.alert=original.alert;window.toast=original.toast;window.render=original.render;
  if(original.closeDescriptor)Object.defineProperty(dialog,'close',original.closeDescriptor);else delete dialog.close;
  if(dialog.open)original.close.call(dialog);
  form.reset();rawDashboard=original.raw;dashboard=original.dashboard;currentOwner=original.owner;
}
'''
    assert evaluate(f'(async(kind)=>{{{scenario}}})({json.dumps(kind)})') is True


def test_securities_account_tax_toggle_request_boundary(chrome_preview):
    _, evaluate = start(chrome_preview, 1280, GUARD)
    evaluate("location.hash='assets';switchAccountCategory('securities')")
    wait_for(evaluate, 'WealthStartup.canRead() && rawDashboard?.accounts?.length'
                       ' && !loadAssetDataForUser.pending && WealthStartup.visible("catPanelSecurities")')
    assert evaluate(r'''(async()=>{
const id='demo-stock-b', path='/api/accounts/'+id, owner='엄마', name='합성 전환 IRP';
const account=data=>data.accounts.find(item=>item.id===id);
const badge=()=>document.querySelector(`#accountList [data-toggle-tax-account-id="${id}"]`);
const badgeText=()=>badge()?.textContent.trim();
const original={fetch:window.fetch,alert:window.alert,toast:window.toast,render:window.render,
  feedback:window.WealthOperationFeedback,raw:rawDashboard,dashboard,owner:currentOwner};
const server=structuredClone(rawDashboard);
const contributions=[{year:'2025',deposit:2100000,is_deductible:true,income_level:'high'},
  {year:'2024',deposit:1200000,is_deductible:false,income_level:'low'}];
Object.assign(account(server),{broker:'합성증권',name,owner,account_type:'irp',tax_deductible:false,
  income_level:'high',annual_deposit:'2100000',isa_transfer_amount:'1400000',isa_transfer_year:'2025',
  yearly_contributions:contributions});
const trace=[], writes=[], blocked=[];
let respond;
const same=(actual,expected,label)=>{
  if(JSON.stringify(actual)!==JSON.stringify(expected))throw new Error(label+': '+JSON.stringify(actual));
};
const json=(body,status=200)=>({ok:status===200,status,json:async()=>body});
const taxFlags=()=>[account(rawDashboard).tax_deductible,account(dashboard).tax_deductible];
try {
  currentOwner=owner;
  rawDashboard=structuredClone(server);
  renderWithOwner(rawDashboard,owner);
  window.alert=message=>trace.push(['alert',message]);
  window.toast=(message,isError=false)=>trace.push(['toast',message,isError]);
  window.render=data=>{
    trace.push(['render',currentOwner,...taxFlags(),account(data)?.tax_deductible]);
    return original.render(data);
  };
  window.WealthOperationFeedback={...original.feedback,requestJson(app,endpoint,method,payload){
    trace.push(['shared',endpoint,method]);
    return original.feedback.requestJson(app,endpoint,method,payload);
  }};
  window.fetch=function(input,options={}){
    const address=new URL(input instanceof Request?input.url:input,location.href);
    const method=(options.method||(input instanceof Request?input.method:'GET')).toUpperCase();
    if(address.origin===location.origin&&method==='PUT'&&address.pathname===path&&!address.search){
      trace.push(['PUT',...taxFlags()]);
      writes.push({path:address.pathname,method,contentType:new Headers(options.headers).get('Content-Type'),
        body:JSON.parse(options.body)});
      return new Promise(resolve=>{respond=resolve;});
    }
    if(address.origin!==location.origin||!['GET','HEAD'].includes(method)){
      blocked.push([method,address.pathname]);
      return Promise.resolve(json({detail:'Read-only synthetic preview'},403));
    }
    if(method==='GET'&&address.pathname==='/api/dashboard'){
      trace.push(['dashboard']);
      return Promise.resolve(json(structuredClone(server)));
    }
    return original.fetch.apply(this,arguments);
  };

  for(const failed of [false,true]){
    // Distinct objects exercise both Dashboard copies in the optimistic update.
    dashboard=structuredClone(dashboard);
    const visibleAccount=account(dashboard), rawAccount=account(rawDashboard);
    const next=!failed, beforeCount=writes.length;
    trace.length=0;
    same(badgeText(),failed?'IRP(공제O) 🔄':'IRP(비공제) 🔄','initial badge');
    badge().click();
    const optimistic=[['render',owner,next,next,next],['shared',path,'PUT'],['PUT',next,next]];
    same(trace,optimistic,'optimistic render precedes shared request');
    same([visibleAccount.tax_deductible,rawAccount.tax_deductible],[next,next],'optimistic state in both copies');
    same(badgeText(),next?'IRP(공제O) 🔄':'IRP(비공제) 🔄','badge before response');
    same(writes.slice(beforeCount),[{path,method:'PUT',contentType:'application/json',body:{
      broker:'합성증권',name,owner,account_type:'irp',tax_deductible:next,income_level:'high',
      annual_deposit:2100000,isa_transfer_amount:1400000,isa_transfer_year:'2025',yearly_contributions:contributions,
    }}],'exact PUT and JSON payload');

    if(!failed)account(server).tax_deductible=next;
    respond(failed?json({detail:'합성 전환 실패'},503):json({message:'합성 저장 완료'}));
    await new Promise(requestAnimationFrame);
    const feedback=failed?['alert','전환 실패: 합성 전환 실패']:
      ['toast',`[${name}] 🎯 세액공제 신청으로 전환되었습니다.`,false];
    same(trace,[...optimistic,feedback,['dashboard'],['render',owner,true,true,true]],'response feedback precedes dashboard refresh');
    same([writes.length,currentOwner,...taxFlags(),badgeText()],
      [beforeCount+1,owner,true,true,'IRP(공제O) 🔄'],'one PUT and saved badge after refresh');
  }
  same(blocked,[],'no other writes');
  return true;
} finally {
  window.fetch=original.fetch;window.alert=original.alert;window.toast=original.toast;
  window.WealthOperationFeedback=original.feedback;window.render=original.render;
  currentOwner=original.owner;rawDashboard=original.raw;dashboard=original.dashboard;
  original.render(original.dashboard);
}
})()''') is True


@pytest.mark.parametrize('mode', ['edit', 'held', 'direct'])
def test_real_estate_sell_json_request_boundaries(chrome_preview, mode):
    _, evaluate = start(chrome_preview, 1280, GUARD)
    evaluate("location.hash='pnl'")
    wait_for(evaluate, 'WealthStartup.visible("realizedPnlPanel") && rawDashboard?.accounts?.length'
                       ' && !loadAssetDataForUser.pending && !setIncomeTab.pendingTarget')
    scenario = r'''
const editing=mode==='edit', held=mode==='held', owner='엄마', year='2024';
const endpoint=editing?'/api/realized-pnl/synthetic-sold':
  held?'/api/real-estates/synthetic-home/sell':'/api/real-estates/direct/sell';
const method=editing?'PUT':'POST';
const name='합성 주택', address='합성 주소', date='2024-05-09', memo='합성 매각 메모';
const purchase=300000000.25, price=350000000.75, expenses=1250000, profit=48750001;
const byId=id=>document.getElementById(id), dialog=byId('realEstateSellDialog');
const toast=byId('toast'), yearSelect=byId('pnlYearSelect');
const controls=[...dialog.querySelectorAll('input,select,textarea')];
const surfaces=[byId('reSellDialogTitle'),byId('reSellSubmitBtn'),byId('reSellOwner'),byId('reSellPnlPreview'),
  byId('reSellCalcFormula'),byId('reSellRemoveFromAssetsWrap'),toast,yearSelect];
const original={fetch:window.fetch,alert:window.alert,feedback:window.WealthOperationFeedback,close:dialog.close,
  closeDescriptor:Object.getOwnPropertyDescriptor(dialog,'close'),focus:document.activeElement,
  owner:currentOwner,raw:rawDashboard,dashboard,pnl:pnlData,year:selectedPnlYear,trade:currentPnlTradeType,
  surfaces:surfaces.map(node=>[node,[...node.childNodes],node.getAttribute('style'),node.className]),
  fields:controls.map(node=>[node,node.value,node.checked,node.readOnly,node.getAttribute('style')]),
  yearValue:yearSelect.value};
const server=structuredClone(rawDashboard);
server.family_members=['아빠','엄마'];
const trace=[],writes=[],blocked=[];
const values=()=>controls.map(node=>[node.value,node.checked]);
let respond;
const same=(actual,expected,label)=>{
  if(JSON.stringify(actual)!==JSON.stringify(expected))throw new Error(label+': '+JSON.stringify(actual));
};
const json=(body,status=200)=>({ok:status===200,status,json:async()=>body});
const mockMessage='합성 매각 응답';
try {
  currentOwner=owner;rawDashboard=structuredClone(server);selectedPnlYear=year;currentPnlTradeType='all';
  window.alert=message=>trace.push(['alert',message,dialog.open]);
  window.WealthOperationFeedback={...original.feedback,requestJson(app,url,verb,payload){
    trace.push(['shared',url,verb]);
    return original.feedback.requestJson(app,url,verb,payload);
  }};
  dialog.close=function(...args){
    trace.push(['close',toast.textContent,toast.classList.contains('error')]);
    return original.close.apply(this,args);
  };
  window.fetch=function(input,options={}){
    const address=new URL(input instanceof Request?input.url:input,location.href);
    const verb=(options.method||(input instanceof Request?input.method:'GET')).toUpperCase();
    if(address.origin===location.origin&&verb===method&&address.pathname===endpoint&&!address.search){
      trace.push(['write',dialog.open]);
      writes.push({path:address.pathname,method:verb,contentType:new Headers(options.headers).get('Content-Type'),
        body:JSON.parse(options.body)});
      return new Promise(resolve=>{respond=resolve;});
    }
    if(address.origin!==location.origin||!['GET','HEAD'].includes(verb)){
      blocked.push([verb,address.pathname]);
      return Promise.resolve(json({detail:'Read-only synthetic preview'},403));
    }
    if(verb==='GET'&&address.pathname==='/api/dashboard'){
      trace.push(['dashboard',dialog.open]);
      return Promise.resolve(json(structuredClone(server)));
    }
    if(verb==='GET'&&address.pathname==='/api/realized-pnl'&&address.searchParams.get('owner')===owner&&
       address.searchParams.get('year')!=='all'){
      trace.push(['pnl',dialog.open,address.searchParams.get('owner'),address.searchParams.get('year'),
        address.searchParams.get('trade_type')]);
      return Promise.resolve(json({records:[],available_years:[year]}));
    }
    return original.fetch.apply(this,arguments);
  };

  for(const failed of [false,true]){
    if(editing)openRealEstateSellDialog(null,{id:'synthetic-sold',name:`[부동산] ${name}`,address,owner,
      date,purchase_price:purchase,sell_price:price,expenses,memo});
    else if(held)openRealEstateSellDialog({id:'synthetic-home',name,address,owner,purchase_price:purchase,current_price:price});
    else openDirectAddSoldReDialog();
    same([dialog.open,byId('reSellOwner').value],[true,owner],'production dialog and owner');
    byId('reSellName').value=` ${name} `;
    byId('reSellAddress').value=` ${address} `;
    byId('reSellDate').value=date;
    byId('reSellPurchasePrice').value=purchase;
    byId('reSellPrice').value=price;
    byId('reSellExpenses').value=expenses;
    byId('reSellMemo').value=` ${memo} `;
    const removeChecked=held?!failed:true;
    byId('reSellRemoveFromAssets').checked=removeChecked;
    calcRealEstateSellProfit();
    same(byId('reSellPnlPreview').textContent,'+₩48,750,001','existing profit preview');
    await new Promise(requestAnimationFrame);
    const before=values(), count=writes.length;
    const body=editing?{name:`[부동산] ${name}`,code:'REAL_ESTATE',asset_type:'real_estate',date,currency:'KRW',
      pnl:profit,pnl_krw:profit,owner,memo,real_estate_name:name,purchase_price:purchase,sell_price:price,expenses,address}:
      {name,owner,purchase_price:purchase,sell_price:price,sell_date:date,expenses,address,remove_from_assets:held&&removeChecked,memo};
    trace.length=0;
    const completion=submitRealEstateSell();
    const started=[['shared',endpoint,method],['write',true]];
    same(trace,started,'request uses the shared owner before feedback');
    same(writes.slice(count),[{path:endpoint,method,contentType:'application/json',body}],'exact write');
    respond(failed?json({detail:'합성 매각 실패'},503):json({message:mockMessage}));
    await completion;
    same(writes.length,count+1,'one write per submission');
    if(failed){
      same(trace,[...started,['alert','부동산 매각 처리 오류: 합성 매각 실패',true]],'failure without refresh');
      same([dialog.open,values()],[true,before],'failure keeps dialog and inputs');
    }else{
      const message=editing?'부동산 매도 기록이 수정되었습니다.':mockMessage;
      same(trace,[...started,['close',message,false],['dashboard',false],['pnl',false,owner,year,'all']],
        'success feedback, close and refresh order');
      same(dialog.open,false,'success closes dialog');
    }
  }
  same(blocked,[],'no unexpected writes');
  return true;
} finally {
  window.fetch=original.fetch;window.alert=original.alert;window.WealthOperationFeedback=original.feedback;
  if(original.closeDescriptor)Object.defineProperty(dialog,'close',original.closeDescriptor);else delete dialog.close;
  if(dialog.open)original.close.call(dialog);
  currentOwner=original.owner;rawDashboard=original.raw;dashboard=original.dashboard;pnlData=original.pnl;
  selectedPnlYear=original.year;currentPnlTradeType=original.trade;
  render(original.dashboard);
  renderRealizedPnl(original.pnl);
  for(const [node,children,style,className] of original.surfaces){
    node.replaceChildren(...children);node.className=className;
    if(style===null)node.removeAttribute('style');else node.setAttribute('style',style);
  }
  for(const [node,value,checked,readOnly,style] of original.fields){
    node.value=value;
    if(node instanceof HTMLInputElement||node instanceof HTMLTextAreaElement){
      node.readOnly=readOnly;
      if(node instanceof HTMLInputElement)node.checked=checked;
    }
    if(style===null)node.removeAttribute('style');else node.setAttribute('style',style);
  }
  yearSelect.value=original.yearValue;
  original.focus?.focus({preventScroll:true});
}
'''
    assert evaluate(f'(async(mode)=>{{{scenario}}})({json.dumps(mode)})') is True


@pytest.mark.parametrize('case', [
    'transaction_add', 'transaction_edit', 'card_add', 'card_edit', 'card_payment',
    'recurring_add', 'recurring_edit', 'text_import', 'family_add', 'family_rename',
])
def test_ledger_family_json_request_boundaries(chrome_preview, case):
    _, evaluate = start(chrome_preview, 1280, GUARD)
    wait_for(evaluate, 'WealthStartup.canRead() && !loadAssetDataForUser.pending')
    scenario = r'''
'use strict';
const owner='엄마', date='2024-10-09', accountId='synthetic-bank', accountName='합성 통장';
const cardId='synthetic-card', recurringId='synthetic-recurring', oldName='가족 / A', newName='합성 가족';
const card={id:cardId,card_company:'신한카드',card_name:'합성 카드',owner,payment_day:15,
  linked_account_id:accountId,linked_account_name:accountName,memo:'합성 메모',unpaid_amount:12500};
const recurring={id:recurringId,name:'합성 정기지출',amount:35000,day_of_month:9,category:'주거/통신',owner,
  pay_method:'자동이체',linked_account_id:accountId,linked_account_name:'[합성은행] 합성통장 (엄마)',auto_deduct:true};
const month={year:2024,month:10,owner,transactions:[],cards:[card],recurring:[recurring]};
const transaction={date,type:'income',amount:12500,category:'기타수입',owner,merchant:'합성 거래',memo:'합성 메모'};
const {id:ignoredCardId,unpaid_amount:ignoredUnpaid,...cardBody}=card;
const {id:ignoredRecurringId,...recurringBody}=recurring;
const configs={
  transaction_add:['ledgerTxDialog','/api/ledger/transactions','POST','내역이 등록되었습니다.','저장 중 오류: ',['close','ledger','render','dashboard']],
  transaction_edit:['ledgerTxDialog','/api/ledger/transactions/synthetic-tx','PUT','내역이 수정되었습니다.','저장 중 오류: ',['close','ledger','render']],
  card_add:['ledgerCardsDialog','/api/ledger/cards','POST','신규 카드가 등록되었습니다.','카드 저장 오류: ',['cards','ledger','render']],
  card_edit:['ledgerCardsDialog','/api/ledger/cards/synthetic-card','PUT','카드 정보가 수정되었습니다.','카드 저장 오류: ',['cards','ledger','render']],
  card_payment:['ledgerCardPayDialog','/api/ledger/cards/synthetic-card/pay','POST','합성 API 응답','결제 처리 오류: ',['close','cards','ledger','render','dashboard']],
  recurring_add:['ledgerRecurringDialog','/api/ledger/recurring','POST','[합성 정기지출] 고정지출 항목이 등록되었습니다.','고정지출 저장 오류: ',['ledger','render','dashboard','open']],
  recurring_edit:['ledgerRecurringDialog','/api/ledger/recurring/synthetic-recurring','PUT','[합성 정기지출] 고정지출 항목이 수정되었습니다.','고정지출 저장 오류: ',['ledger','render','dashboard','open']],
  text_import:['ledgerExcelDialog','/api/ledger/transactions','POST','1건의 거래 내역을 일괄 가져왔습니다.'],
  family_add:['familyManagerDialog','/api/family-members','POST','합성 API 응답',null,[]],
  family_rename:['familyManagerDialog','/api/family-members/'+encodeURIComponent(oldName),'PUT','합성 API 응답',null,['dashboard']],
};
const [dialogId,path,method,message,errorPrefix,after]=configs[testCase];
const family=testCase.startsWith('family_'), importing=testCase==='text_import', editing=testCase.endsWith('_edit');
const byId=id=>document.getElementById(id), dialog=byId(dialogId);
const trace=[],writes=[],blocked=[];
const original={fetch:window.fetch,alert:window.alert,feedback:window.WealthOperationFeedback,focus:document.activeElement,
  close:Object.getOwnPropertyDescriptor(dialog,'close'),show:Object.getOwnPropertyDescriptor(dialog,'showModal'),
  nativeClose:dialog.close,nativeShow:dialog.showModal};
const formAttrs=[byId('ledgerTxForm'),byId('ledgerCardForm')].map(node=>[node,[...node.attributes].map(a=>[a.name,a.value])]);
const controls=[...new Set([...dialog.querySelectorAll('input,select,textarea'),...document.querySelectorAll('select[name=owner]')])];
const fields=controls.map(node=>[node,node.value,node.checked,[...node.childNodes]]);
const panels=[...document.querySelectorAll('#familyMemberList,#topbarFamilyTabs,#recordsFamilyTabs,#heatmapFamilyTabs,'+
  '#dividendFamilyTabs,#pnlFamilyTabs,#holdingsFamilyTabs,#familyTabs,#ledgerFamilyTabs,#ledgerCardsList,#ledgerRecurringList,'+
  '#ledgerCardFormTitle,#ledgerCardFormCancelBtn,#ledgerPayCardName,#ledgerPayUnpaidAmount,#ledgerPayAccountName,'+
  '#recurringFormTitle,#addRecurringBtn,#cancelRecurringEditBtn,#recAccountGroup')];
const presentation=panels.map(node=>[node,[...node.childNodes],node.getAttribute('style')]);
const same=(actual,expected,label)=>{
  if(JSON.stringify(actual)!==JSON.stringify(expected))throw new Error(label+': '+JSON.stringify(actual));
};
const json=(body,status=200)=>({ok:status===200,status,json:async()=>structuredClone(body)});
const toast=(text,error=false)=>trace.push(['toast',text,error]);
const loadDashboard=async()=>{trace.push('dashboard');
  if(testCase==='family_rename')same([...byId('familyMemberList').querySelectorAll('input')].map(n=>n.value),[owner,newName],
    'family list refreshed before dashboard');
};
const feedback={...original.feedback,requestJson(app,endpoint,verb,payload){
  trace.push(['shared',endpoint,verb]);
  return original.feedback.requestJson(app,endpoint,verb,payload);
}};
const previewApi=WealthApiClient.create({getStartup:()=>null,invalidateLedgerRead:()=>{}}).api;
const scopedOptions=new WeakSet();
function ledgerApi(endpoint,options={}){
  same(this,undefined,'ledger API remains a standalone call');
  scopedOptions.add(options);
  return previewApi(endpoint,options);
}
const familyApp={currentOwner:owner,toast,loadDashboard,api(endpoint,options={}){
  same(this===familyApp,true,'family API keeps app receiver');
  scopedOptions.add(options);
  return previewApi(endpoint,options);
}};
const members=()=>[...byId('familyMemberList').querySelectorAll('input')].map(n=>n.value);
const controlState=()=>[...dialog.querySelectorAll('input,select,textarea')].map(n=>[n.value,n.checked]);
let failed=false;
try {
  window.alert=text=>trace.push(['alert',text]);
  window.WealthOperationFeedback=feedback;
  dialog.close=function(...args){trace.push('close');return original.nativeClose.apply(this,args);};
  dialog.showModal=function(...args){trace.push('open');return original.nativeShow.apply(this,args);};
  window.fetch=async function(input,options={}){
    const address=new URL(input instanceof Request?input.url:input,location.href);
    const verb=(options.method||(input instanceof Request?input.method:'GET')).toUpperCase();
    // The API client copies options before passing them to fetch.
    const scoped=address.origin===location.origin && (scopedOptions.has(options)
      || (verb!=='GET' && address.pathname===path && verb===method)
      || (verb==='GET' && ['/api/ledger','/api/ledger/cards','/api/family-members'].includes(address.pathname)));
    if(scoped&&address.pathname===path&&verb===method&&!address.search){
      trace.push('write');writes.push({path:address.pathname,method:verb,contentType:new Headers(options.headers).get('Content-Type'),
        credentials:options.credentials,body:JSON.parse(options.body)});
      return (failed||(importing&&writes.length===2))?json({detail:'합성 오류'},503):json({message:'합성 API 응답',members:[owner,newName]});
    }
    if(scoped&&verb==='GET'){
      if(address.pathname==='/api/ledger/cards'){
        same(address.searchParams.get('owner'),owner,'card list owner');trace.push('cards');return json([card]);
      }
      if(address.pathname==='/api/ledger'){
        same(['owner','year','month'].map(key=>address.searchParams.get(key)),[owner,'2024','10'],'ledger refresh scope');
        trace.push('ledger');return json(month);
      }
      if(address.pathname==='/api/family-members')return json({members:[owner,oldName]});
    }
    if(address.origin!==location.origin||!['GET','HEAD'].includes(verb))blocked.push([verb,address.pathname]);
    return json({detail:'Unexpected request blocked'},403);
  };

  // Use the real controllers and API client without sharing the live ledger's chart/read state.
  const localWindow={addEventListener(){},WealthDateHelper:window.WealthDateHelper,WealthOperationFeedback:feedback,WealthLedgerData,WealthLedgerScreenController,
    WealthLedgerTransactionsView,WealthLedgerCardsView,WealthLedgerRecurringView,
    WealthLedgerReads,WealthLedgerWrites,WealthLedgerCardController,
    WealthLedgerTransactionActions,WealthLedgerTransactionsModel,
    WealthLedgerRecurringActions,WealthLedgerImportActions};
  const ledger=family?null:WealthLedgerFeatureController.create({window:localWindow,document,$,html,number,api:ledgerApi,
    toast,loadDashboard,setupAutoAdvancingDateInput(){},getKstYearMonth:()=>({year:2024,month:10}),
    getOwner:()=>owner,getUsername:()=> 'DEMO',getReadEpoch:()=>0,invalidateStartupReads(){},
    getAccounts:()=>({rawBankAccounts:[{id:accountId,owner,bank_name:'합성은행',product_name:'합성통장',balance:500000}]})});
  ledger?.setData(structuredClone(month));
  ledger?.setPeriodRenderer(data=>{ledger.setData(data);trace.push('render');});
  const familyController=family?WealthFamilyFeatureController.create(familyApp):null;
  function fillForm(id,entries){
    const form=byId(id);
    for(const [name,value] of Object.entries(entries))form.elements.namedItem(name).value=value;
    return form;
  }
  function option(select,value,label,data={}){
    const node=new Option(label,value);Object.assign(node.dataset,data);select.replaceChildren(node);
  }
  async function prepare(){
    if(dialog.open)original.nativeClose.call(dialog);
    if(family){
      await familyController.publicActions.openFamilyManager();
      if(testCase==='family_add'){
        byId('newMemberName').value=` ${newName} `;
        return [familyController.actions.addFamilyMember,[{name:newName}]];
      }
      const button=[...dialog.querySelectorAll('.family-rename-btn')].find(node=>node.dataset.name===oldName);
      button.closest('.family-member-row').querySelector('input').value=` ${newName} `;
      return [()=>familyController.actions.renameFamilyMember(button),[{name:newName}]];
    }
    const actions=ledger.actions;
    if(testCase.startsWith('transaction_')){
      const type=editing?'expense':'income', category=editing?'식비/외식':'기타수입';
      option(byId('ledgerTxCategorySelect'),category,category);
      option(byId('ledgerTxAccountSelect'),accountId,accountName,{name:accountName});
      option(byId('ledgerTxCardSelect'),cardId,card.card_name,{name:card.card_name,company:card.card_company});
      const form=fillForm('ledgerTxForm',{...transaction,type,category,pay_method_type:'credit_card'});
      if(editing)form.dataset.txId='synthetic-tx';else delete form.dataset.txId;
      form.dataset.newTxId='synthetic-new-tx';byId('ledgerInterestLink').checked=!editing;
      dialog.showModal();
      const cardLabel='[신한카드] 합성 카드';
      return [actions.saveLedgerTransaction,[{...(editing?{}:{id:'synthetic-new-tx'}),mirror_to_dividend_interest:!editing,
        date,type,amount:12500,category,owner,pay_method:editing?cardLabel:'입금 (합성 통장)',card_id:editing?cardId:'',
        card_name:editing?cardLabel:'',is_card_payment:editing,account_id:editing?'':accountId,
        account_name:editing?'':accountName,merchant:transaction.merchant,memo:transaction.memo}]];
    }
    if(testCase==='card_payment'){
      actions.openLedgerCardPayModal(cardId);byId('ledgerPayDateInput').value=date;byId('ledgerPayAmountInput').value='12000';
      return [actions.executeCardPayment,[{date,amount:12000,account_id:accountId,account_name:accountName}]];
    }
    if(testCase.startsWith('card_')){
      option(byId('ledgerCardLinkedAccountSelect'),accountId,accountName,{name:accountName});
      const {linked_account_name:displayName,...cardFields}=cardBody;
      const form=fillForm('ledgerCardForm',cardFields);
      if(editing)form.dataset.cardId=cardId;else delete form.dataset.cardId;
      dialog.showModal();return [actions.saveLedgerCard,[cardBody]];
    }
    if(testCase.startsWith('recurring_')){
      actions.openLedgerRecurringModal();
      for(const [id,value] of Object.entries({recEditId:editing?recurringId:'',recName:recurring.name,recAmount:35000,
        recDay:9,recCategory:'주거/통신',recOwner:owner,recPayMethod:'자동이체',recAccountSelect:accountId}))byId(id).value=value;
      byId('recAutoDeduct').checked=true;return [actions.saveNewRecurringItem,[recurringBody]];
    }
    byId('ledgerImportOwner').value=owner;
    byId('ledgerImportText').value='20241009 점심 -12500\n2024-10-09 급여입금 +21000\n무효';
    dialog.showModal();
    return [actions.processLedgerTextImport,[{date,type:'expense',amount:12500,category:'식비/외식',owner,merchant:'점심'},
      {date,type:'income',amount:21000,category:'급여/상여',owner,merchant:'급여입금'}]];
  }

  for(failed of importing?[false]:[false,true]){
    const [submit,bodies]=await prepare();
    same(dialog.open,true,'dialog is open');
    const before=controlState();
    trace.length=0;writes.length=0;
    await submit();
    same(writes,bodies.map(body=>({path,method,contentType:'application/json',credentials:'include',body})),
      'exact request and payload');
    const started=bodies.flatMap(()=>[['shared',path,method],'write']);
    if(failed){
      const error=family?['toast','합성 오류',true]:['alert',errorPrefix+'합성 오류'];
      same(trace,[...started,error],'failure skips close and refresh');
      same([dialog.open,controlState()],[true,before],'failure keeps inputs');
    }else{
      same(trace,importing?[...started,'close',['toast',message,false],'ledger','render']:
        [...started,['toast',message,false],...after],'success toast and refresh order');
      same(dialog.open,!(importing||after.includes('close')),'success dialog state');
      if(testCase.startsWith('card_')&&testCase!=='card_payment')same(byId('ledgerCardForm').elements.namedItem('card_name').value,'','card form reset');
      if(testCase.startsWith('recurring_'))same(byId('recName').value,'','recurring form reset');
      if(family)same(members(),[owner,newName],'family list updated');
      if(testCase==='family_add')same(byId('newMemberName').value,'','add input reset');
    }
  }
  same(blocked,[],'no unexpected write or external request');
  return true;
} finally {
  window.fetch=original.fetch;window.alert=original.alert;window.WealthOperationFeedback=original.feedback;
  if(original.close)Object.defineProperty(dialog,'close',original.close);else delete dialog.close;
  if(original.show)Object.defineProperty(dialog,'showModal',original.show);else delete dialog.showModal;
  if(dialog.open)original.nativeClose.call(dialog);
  for(const [node,children,style] of presentation){
    node.replaceChildren(...children);
    if(style===null)node.removeAttribute('style');else node.setAttribute('style',style);
  }
  for(const [node,value,checked,children] of fields){
    if(node instanceof HTMLSelectElement)node.replaceChildren(...children);
    node.value=value;
    if(node instanceof HTMLInputElement)node.checked=checked;
  }
  for(const [form,attrs] of formAttrs){
    for(const key of form.getAttributeNames())form.removeAttribute(key);
    for(const [key,value] of attrs)form.setAttribute(key,value);
  }
  original.focus?.focus({preventScroll:true});
}
'''
    assert evaluate(f'(async(testCase)=>{{{scenario}}})({json.dumps(case)})') is True


@pytest.mark.parametrize('kind', ['pnl', 'dividend'])
def test_income_bulk_clear_boundaries(chrome_preview, kind):
    _, evaluate = start(chrome_preview, 1280, GUARD)
    evaluate(f"location.hash={json.dumps(kind)}")
    panel = 'realizedPnlPanel' if kind == 'pnl' else 'dividendPanel'
    wait_for(evaluate, f"document.querySelector('.wealth-workspace').dataset.incomeTab === {json.dumps(kind)}"
                       f" && WealthStartup.visible({json.dumps(panel)})"
                       " && !loadAssetDataForUser.pending && !setIncomeTab.pendingTarget")
    scenario = r'''
const pnl=kind==='pnl', owner='합성 가족', year='2024', month=4, tradeType='ipo';
const base=pnl?'/api/realized-pnl':'/api/actual-dividends', endpoint=base+'/clear';
const subject=pnl?'매도 실현손익':'실제 배당금';
const confirmation=`정말로 모든 ${subject} 기록을 일괄 삭제하시겠습니까?\n삭제된 내역은 복구할 수 없습니다.`;
const success='합성 일괄 삭제 완료', failure='합성 일괄 삭제 실패';
const button=document.getElementById(pnl?'clearAllPnlBtn':'clearAllDividendBtn');
// The broker filter captures the PnL button separately. Invoke the shared-controller action under test.
const clear=pnl?incomeFeature.actions.clearPnl:()=>button.click();
const other=document.getElementById(pnl?'clearAllDividendBtn':'clearAllPnlBtn');
const toastNode=document.getElementById('toast'), toastState=()=>[toastNode.textContent,toastNode.classList.contains('error')];
const state=incomeFeature.legacyState, yearSelect=document.getElementById('pnlYearSelect');
const selection=()=>[currentOwner,state.selectedPnlYear,state.selectedPnlMonth,state.currentPnlTradeType,
  state.selectedDividendYear,state.selectedDividendMonth];
const original={fetch:window.fetch,confirm:window.confirm,dashboard:window.loadDashboard,
  overview:window.updateOverviewCardsAllTime,clearDetail:WealthUnifiedTimeseries.clearDetail,
  renderPnl:window.renderRealizedPnl,dividend:window.loadActualDividends,pnlData:state.pnlData,
  selection:selection(),yearChildren:[...yearSelect.childNodes],yearValue:yearSelect.value,
  label:button.getAttribute('data-label'),toastText:toastNode.textContent,toastClass:toastNode.className};
const busy=control=>[control.disabled,control.getAttribute('aria-busy'),control.textContent];
const idle=busy(button), otherIdle=busy(other), trace=[],blocked=[];
let approved=false, respond;
const incomeView=()=>trace.push(['event',...busy(button)]);
const same=(actual,expected,label)=>{
  if(JSON.stringify(actual)!==JSON.stringify(expected))throw new Error(label+': '+JSON.stringify(actual));
};
const frame=()=>new Promise(requestAnimationFrame);
const json=(body,status=200)=>({ok:status===200,status,json:async()=>body});
try {
  currentOwner=owner;
  state.selectedPnlYear=year;state.selectedPnlMonth=month;state.currentPnlTradeType=tradeType;
  state.selectedDividendYear=year;state.selectedDividendMonth=month;
  const expectedSelection=[owner,year,month,tradeType,year,month];
  window.confirm=message=>{trace.push(['confirm',message]);return approved;};
  window.fetch=function(input,options={}){
    const url=new URL(input instanceof Request?input.url:input,location.href);
    const method=(options.method||(input instanceof Request?input.method:'GET')).toUpperCase();
    if(url.origin===location.origin&&method==='POST'&&url.pathname===endpoint&&!url.search){
      trace.push([method,url.pathname,options.body??null]);
      return new Promise(resolve=>{respond=resolve;});
    }
    if(url.origin!==location.origin||!['GET','HEAD'].includes(method)){
      blocked.push([method,url.pathname]);
      return Promise.resolve(json({detail:'Read-only synthetic preview'},403));
    }
    // The Unified chart also reads all years independently of the selected-year reload.
    if(pnl&&method==='GET'&&url.pathname===base&&url.searchParams.get('owner')===owner&&
       url.searchParams.get('year')!=='all'){
      trace.push(['reload',url.searchParams.get('owner'),url.searchParams.get('year'),url.searchParams.get('trade_type')]);
      return Promise.resolve(json({records:[],available_years:[year],bulkClearProbe:true}));
    }
    return original.fetch.apply(this,arguments);
  };
  WealthUnifiedTimeseries.clearDetail=(key,options)=>{
    trace.push(['detail',key,options?.render,...toastState()]);
    original.clearDetail(key,options);
  };
  window.renderRealizedPnl=data=>{
    if(!data?.bulkClearProbe)original.renderPnl(data);
  };
  window.loadActualDividends=async (scope, selectedYear,...args)=>{
    if(scope!==owner)return original.dividend(scope,selectedYear,...args);
    trace.push(['reload',scope,selectedYear]);
  };
  window.loadDashboard=async()=>{trace.push(['dashboard']);};
  window.updateOverviewCardsAllTime=async scope=>{trace.push(['overview',scope]);};
  window.addEventListener('wealth:income-view',incomeView);

  const confirmOnly=[['confirm',confirmation]], request=[...confirmOnly,['POST',endpoint,null]];
  const pending=[true,'true','처리 중…'];
  const beforeCancel=toastState();
  clear();
  await frame();
  same(trace,confirmOnly,'cancel');
  same([busy(button),toastState(),selection()],[idle,beforeCancel,expectedSelection],'cancel state');

  approved=true;trace.length=0;
  clear();
  same(trace,request,'approved POST');
  same([busy(button),busy(other)],[pending,otherIdle],'only active button becomes busy');
  respond(json({message:success}));
  await frame();
  const reload=pnl?['reload',owner,year,tradeType]:['reload',owner,year];
  same(trace,[...request,['detail',kind,false,success,false],reload,['dashboard'],['overview',owner],
    ['event',...pending]],'success and refresh order');
  same([busy(button),busy(other),toastState(),selection()],
    [idle,otherIdle,[success,false],expectedSelection],'success restores busy and preserves selection');

  trace.length=0;
  clear();
  same(trace,request,'failure POST');
  same(busy(button),pending,'busy before failure response');
  respond(json({detail:failure},503));
  await frame();
  same(trace,request,'failure skips refresh');
  same([busy(button),busy(other),toastState(),selection()],
    [idle,otherIdle,[failure,true],expectedSelection],'failure restores busy and preserves selection');
  same(blocked,[],'unexpected writes');
  return true;
} finally {
  window.fetch=original.fetch;window.confirm=original.confirm;window.loadDashboard=original.dashboard;
  window.updateOverviewCardsAllTime=original.overview;WealthUnifiedTimeseries.clearDetail=original.clearDetail;
  window.renderRealizedPnl=original.renderPnl;window.loadActualDividends=original.dividend;
  window.removeEventListener('wealth:income-view',incomeView);
  [currentOwner,state.selectedPnlYear,state.selectedPnlMonth,state.currentPnlTradeType,
    state.selectedDividendYear,state.selectedDividendMonth]=original.selection;
  state.pnlData=original.pnlData;
  if(pnl){yearSelect.replaceChildren(...original.yearChildren);yearSelect.value=original.yearValue;}
  if(original.label===null)button.removeAttribute('data-label');else button.setAttribute('data-label',original.label);
  toastNode.textContent=original.toastText;toastNode.className=original.toastClass;
}
'''
    assert evaluate(f'(async(kind)=>{{{scenario}}})({json.dumps(kind)})') is True
