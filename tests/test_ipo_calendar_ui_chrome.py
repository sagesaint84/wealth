"""Synthetic actual Chromium layout checks; no financial server or external data."""
import base64
import json
import pytest
from tests.test_account_reorder_runtime import chrome_preview, wait_for, ReorderPreview

BOOT = r"""
const NativeDate=Date;
window.Date=class extends NativeDate {
  constructor(...args){super(...(args.length?args:['2026-10-19T03:00:00Z']));}
  static now(){return NativeDate.parse('2026-10-19T03:00:00Z');}
};
window.__uiErrors=[];window.__uiUnhandled=[];window.addEventListener('error',e=>__uiErrors.push(e.message));
window.addEventListener('unhandledrejection',e=>{__uiUnhandled.push(String(e.reason));__uiErrors.push(String(e.reason));});
const naturalError=console.error;console.error=function(...args){__uiErrors.push(args.map(String).join(' '));return naturalError.apply(this,args);};
window.__uiExcluded=new Set(['excluded']);window.__uiWrites=[];window.__uiApiRequests=[];
const family=['아빠','엄마','자녀'];
const make=(id,name,state,user)=>({ipo_id:id,company_name:name,market:'KOSDAQ',stock_code:'123456',
 subscription_start:'2026-10-19',subscription_end:'2026-10-20',expected_listing_date:'2026-10-29',
 presentation_sort_date:'2026-10-19',presentation_month_keys:['2026-10'],presentation_month_sort_dates:{'2026-10':'2026-10-19'},
 market_state:state,user_state:user,filter_group:'ACTIVE',lead_managers:['가상증권'],final_offer_price:12000,
 updated_at:'2026-10-19T12:00:00+09:00',sources:{metalogos160:{},dart_schedule:{},kind:{},npay:{},naver:{}}});
window.__uiRows=[make('long','가상기업 아주 긴 기업명 및 출처 문자열 레이아웃 검증','SUBSCRIPTION_OPEN','APPLIED'),
 {...make('listing','가상 상장예정 기업','LISTING_UPCOMING','ALLOCATED_UNSOLD'),
  subscription_start:'2026-10-17',subscription_end:'2026-10-18',presentation_sort_date:'2026-10-17'},
 {...make('past','가상 과거 일정 기업','LISTING_UPCOMING','APPLIED'),
  subscription_start:'2026-10-01',subscription_end:'2026-10-02',expected_listing_date:'2026-10-15',presentation_sort_date:'2026-10-01'},
 {...make('listed','가상 상장완료 기업','LISTED','PARTIALLY_SOLD'),actual_listing_date:'2026-09-30',sources:{official_historical_import:{source:'krx'}}},
 make('unknown','가상 일정 확인 기업','DATE_UNKNOWN','NOT_APPLIED'),
 make('excluded','가상 제외 후 일정 변경 기업','UPCOMING','NOT_APPLIED')];
window.__uiApps=Object.fromEntries(__uiRows.map(r=>[r.ipo_id,{target_owners:family,applied_owners:['아빠'],state:'some',all_applied:false}]));
const natural=window.fetch;
window.fetch=function(url,options={}){
 const path=new URL(String(url),location.href).pathname;
 const request={method:String(options.method||'GET').toUpperCase(),path,mocked:true,status:null};
 __uiApiRequests.push(request);
 const reply=value=>Promise.resolve(new Response(JSON.stringify(value),{status:200,headers:{'Content-Type':'application/json'}})).then(response=>{request.status=response.status;return response;});
 if(path==='/api/ipo/market')return reply({ipos:__uiRows.map(r=>({...r,user_excluded:__uiExcluded.has(r.ipo_id),excluded_schedule_changed:r.ipo_id==='excluded'}))});
 if(path==='/api/ipo/applications')return reply({revision:__uiWrites.length,applications:__uiApps,family_members:family});
 if(path.startsWith('/api/ipo/visibility/') && options.method==='PUT'){
  const id=decodeURIComponent(path.split('/').pop()),body=JSON.parse(options.body);__uiWrites.push({id,...body});
  body.excluded?__uiExcluded.add(id):__uiExcluded.delete(id);return reply({revision:__uiWrites.length});
 }
 if(path.startsWith('/api/ipo/applications/') && options.method==='PUT'){
  const id=decodeURIComponent(path.split('/').pop()),body=JSON.parse(options.body);__uiWrites.push({id,...body});
  __uiApps[id].applied_owners=body.applied_owners;return reply({...__uiApps[id],revision:__uiWrites.length});
 }
 if(path==='/api/moneylog/calendar'){
  const events=[{id:'sub',date:'2026-10-19',type:'ipo_subscription',title:__uiRows[0].company_name+' 청약 첫째날',owner:'모두',meta:{ipo_id:'long',offer_price:12000}},
   {id:'listing',date:'2026-10-19',type:'ipo_listing',title:'가상기업 상장예정',owner:'모두',meta:{ipo_id:'listing',listing_status:'expected'}}];
  for(const [i,type,amount] of [[1,'realized_pnl',5000],[2,'realized_pnl',-3000],[3,'dividend',2000],[4,'ledger_income',4000],[5,'ledger_expense',1000]])
   events.push({id:'event'+i,date:i===2?'2026-10-20':'2026-10-19',type,title:'가상 '+type,owner:'아빠',amount_krw:amount,meta:{}});
  return reply({events:events.filter(e=>!__uiExcluded.has(e.meta.ipo_id))});
 }
 request.mocked=false;
 return natural.call(this,url,options).then(response=>{request.status=response.status;return response;});
};
"""


def ipo_ui_diagnostic(evaluate):
    snapshot = json.loads(evaluate("""JSON.stringify({
      cards:[...document.querySelectorAll('#ipoListWrapper .ipo-card')].map(card=>card.dataset.ipoId),
      tabs:[...document.querySelectorAll('#ipoListWrapper .ipo-filter')].map(button=>({
        label:button.childNodes[0]?.textContent?.trim(),count:button.querySelector('span')?.textContent?.trim(),
        selected:button.getAttribute('aria-pressed'),active:button.classList.contains('active')})),
      api:window.__uiApiRequests,filterGroup:window.WealthIpoState?.getFilterGroup?.(),
      errors:window.__uiErrors,unhandled:window.__uiUnhandled
    })"""))
    snapshot['browserErrors'] = getattr(evaluate, 'load_errors', [])
    return json.dumps(snapshot, ensure_ascii=False)


def open_list(call, evaluate, port, width, expected_today="2026-10-19"):
    call('Emulation.setDeviceMetricsOverride', {'width':width,'height':900,'deviceScaleFactor':1,'mobile':False})
    call('Page.addScriptToEvaluateOnNewDocument', {'source':BOOT})
    call('Page.navigate', {'url':f'http://127.0.0.1:{port}/#ipo'})
    wait_for(evaluate,"!!window.WealthIpoState && !!window.WealthCalendar && typeof window.loadIpoSchedule==='function'")
    evaluate("(async()=>{await loadIpoSchedule();WealthIpoState.setFilterGroup('ACTIVE');WealthIpoState.setHistoryYear(2026);WealthIpoState.setHistoryMonth(10);WealthIpoState.setMonthExplicitlySelected(true);WealthIpoState.renderIpoList();return true;})()")
    try:
        wait_for(evaluate,"document.querySelectorAll('#ipoListWrapper .ipo-filter').length===2 && __uiApiRequests.some(r=>r.path==='/api/ipo/market'&&r.status===200)")
    except pytest.fail.Exception as error:
        pytest.fail(f'{error}; IPO render diagnostic={ipo_ui_diagnostic(evaluate)}')
    # The fixture has a current subscription window and a future listing
    # estimate, so DATE_UNKNOWN changes the badge without moving the card.
    assert evaluate("""(()=>{
      const ipo=WealthIpoState.getCanonicalMarketIpos().find(row=>row.ipo_id==='unknown');
      const today=window.WealthIpoDate.todayKst();
      const rules=window.WealthIpoDateRules;
      return {today, confirmed:rules.hasConfirmedListing(ipo,today), ...rules.classifySchedule(ipo,today)};
    })()""") == {'today': expected_today, 'confirmed': False, 'group': 'ACTIVE', 'status': 'DATE_UNKNOWN'}

    counts, cards, review = evaluate("""(()=>{
      const wrapper=document.querySelector('#ipoListWrapper');
      const readCards=selector=>[...wrapper.querySelectorAll(selector)].map(card=>({
        id:card.dataset.ipoId,status:card.querySelector('.ipo-subscription-status').textContent
      }));
      const details=wrapper.querySelector('#ipoNeedsReview');
      const card=details.querySelector('.ipo-card');
      // A closed details slot can retain layout boxes while skipping rendering.
      const readReviewState=()=>({
        open:details.open,
        cardVisible:card.checkVisibility({visibilityProperty:true,opacityProperty:true})
      });
      const summary=details.querySelector('summary');
      const count=Number(summary.querySelector('span').textContent);
      const initial=readReviewState();
      summary.click();
      const expanded=readReviewState();
      const reviewCards=readCards('#ipoNeedsReview .ipo-card');
      summary.click();
      const collapsed=readReviewState();
      const tabs=[...wrapper.querySelectorAll('.ipo-filter')].map(button=>button.dataset.filterGroup);
      const cards={};
      for (const tab of tabs) {
        wrapper.querySelector('.ipo-filter[data-filter-group="'+tab+'"]').click();
        cards[tab]=readCards('#ipoScheduleCards .ipo-card');
      }
      const counts=Object.fromEntries([...wrapper.querySelectorAll('.ipo-filter')].map(
        button=>[button.dataset.filterGroup,Number(button.querySelector('span').textContent)]));
      return [counts,cards,{initial,expanded,collapsed,count,cards:reviewCards}];
    })()""")
    ids = {tab: [card['id'] for card in rows] for tab, rows in cards.items()}
    assert ids == {'ACTIVE': ['listing', 'long', 'unknown'], 'LISTED': []}, ipo_ui_diagnostic(evaluate)
    assert review['initial'] == {'open': False, 'cardVisible': False}
    assert review['expanded'] == {'open': True, 'cardVisible': True}
    assert review['collapsed'] == {'open': False, 'cardVisible': False}
    assert review['count'] == 1
    assert review['cards'] == [{'id': 'past', 'status': '상장 미확인'}]
    assert counts == {tab: len(rows) for tab, rows in cards.items()}
    all_ids = [ipo_id for tab_ids in ids.values() for ipo_id in tab_ids] + [card['id'] for card in review['cards']]
    assert len(all_ids) == len(set(all_ids))
    assert cards['ACTIVE'][-1]['status'] == '일정 확인 필요'
    assert evaluate("!document.querySelector('#ipoListWrapper .ipo-fallback-heading') && !!document.querySelector('#ipoMonthPicker')")
    evaluate("""document.querySelector('[data-filter-group="ACTIVE"]').click()""")
    assert evaluate("!document.querySelector('#ipoListWrapper .ipo-fallback-heading')")



def navigate_calendar_month(evaluate, year, month):
    """Use real month controls; do not confuse selected date with visible month."""
    assert 1 <= month <= 12
    target = year * 12 + month
    current = evaluate("WealthCalendar.getCurrentYear()*12+WealthCalendar.getCurrentMonth()")
    assert isinstance(current, int)
    steps = abs(target - current)
    assert steps <= 240, "Calendar month navigation exceeds 20-year test guard"
    for _ in range(steps):
        previous = current
        button = 'calendarPrevMonthBtn' if current > target else 'calendarNextMonthBtn'
        evaluate(f"document.getElementById({json.dumps(button)}).click()")
        evaluate("(async()=>{await WealthCalendar.loadCalendar();return true;})()")
        current = evaluate("WealthCalendar.getCurrentYear()*12+WealthCalendar.getCurrentMonth()")
        assert current == previous + (-1 if previous > target else 1)
    assert current == target
    evaluate("(async()=>{await WealthCalendar.loadCalendar();return true;})()")


def open_calendar(evaluate):
    evaluate("setIncomeTab('calendar')")
    navigate_calendar_month(evaluate, 2026, 10)
    evaluate("(async()=>{WealthCalendar.setSelectedDate('2026-10-19');await WealthCalendar.loadCalendar();return true;})()")
    wait_for(evaluate,"document.querySelector('#calendarDetailPanel .cal-ipo-exclude')?.getClientRects().length>0")


def screenshot(call, path):
    path.write_bytes(base64.b64decode(call('Page.captureScreenshot', {'format':'png','captureBeyondViewport':False})['data']))


@pytest.fixture
def ui_chrome_preview(monkeypatch):
    # Serve the real worker at its actual root URL, rather than suppressing the
    # preview harness's otherwise expected registration-404 console error.
    original = ReorderPreview.do_GET
    def serve(self):
        if self.path == '/sw.js':
            self.send(self.server.assets['sw.js'], 'application/javascript; charset=utf-8')
            return
        return original(self)
    monkeypatch.setattr(ReorderPreview, 'do_GET', serve)
    session = chrome_preview.__wrapped__()
    try:
        yield next(session)
    finally:
        session.close()


@pytest.mark.parametrize('width',[320,390,768,1280])
def test_ipo_calendar_dark_ui_and_actions(ui_chrome_preview, width, tmp_path):
    call,evaluate,port=ui_chrome_preview
    open_list(call,evaluate,port,width)
    assert evaluate("document.documentElement.scrollWidth<=innerWidth"), width
    assert evaluate("parseFloat(getComputedStyle(document.querySelector('.ipo-schedule-notice')).fontSize)<=12"), width
    assert evaluate("parseFloat(getComputedStyle(document.querySelector('#ipoScheduleCards .ipo-source-meta')).fontSize)<=11.5"), width
    assert evaluate("[...document.querySelectorAll('#ipoScheduleCards .ipo-card-actions .button')].every(b=>{const s=getComputedStyle(b);return parseFloat(s.fontSize)<=12&&b.offsetHeight>=30&&b.offsetHeight<=36})"), width
    assert evaluate("[...document.querySelectorAll('#ipoScheduleCards .ipo-card')].every(c=>{const a=c.querySelector('.ipo-card-actions').getBoundingClientRect(),t=c.querySelector('.ipo-card-title-group').getBoundingClientRect();return a.left>=t.right-1||a.top>=t.bottom-1})"), width
    assert evaluate("[...document.querySelectorAll('#ipoScheduleCards .ipo-source-meta')].every(n=>n.clientWidth>0&&getComputedStyle(n).overflowWrap==='anywhere')"), width
    screenshot(call,tmp_path/'list.png')
    evaluate("document.querySelector('[data-ipo-id=long] .ipo-card-detail-toggle').click();true")
    assert evaluate("document.querySelector('[data-ipo-id=long] .ipo-card-body').getClientRects().length>0 && document.querySelector('[data-ipo-id=long] .ipo-member-chk').getClientRects().length>0")
    assert evaluate("document.documentElement.scrollWidth<=innerWidth"), width
    screenshot(call,tmp_path/'detail.png')
    evaluate("document.querySelector('#ipoExcludedToggle').click();true")
    assert evaluate("document.querySelectorAll('#ipoListWrapper .ipo-card').length===1 && document.querySelector('#ipoListWrapper').textContent.includes('제외 후 일정 변경')")
    evaluate("document.querySelector('.ipo-visibility-toggle').click();true")
    wait_for(evaluate,"__uiWrites.length===1 && document.querySelectorAll('#ipoListWrapper .ipo-card').length===0")
    assert evaluate("__uiWrites[0].excluded===false && __uiApps.long.applied_owners[0]==='아빠'")
    evaluate("document.querySelector('#ipoExcludedToggle').click();true")
    open_calendar(evaluate)
    assert evaluate("document.documentElement.scrollWidth<=innerWidth"), width
    assert evaluate("[...document.querySelectorAll('#calendarDetailPanel .calendar-event-item')].every(n=>n.scrollWidth<=n.clientWidth+1)"), width
    assert evaluate("parseFloat(getComputedStyle(document.querySelector('.cal-ipo-restore-link')).fontSize)<=12 && getComputedStyle(document.querySelector('.cal-ipo-restore-link')).color===getComputedStyle(document.querySelector('.cal-ipo-exclude')).color"), width
    assert evaluate("[...document.querySelectorAll('.cal-ipo-member-chk')].every(n=>n.getClientRects().length>0)"), width
    assert evaluate("document.querySelector('.cal-day-cell.is-selected') && getComputedStyle(document.querySelector('.cal-day-cell.is-selected')).outlineStyle==='solid'")
    assert evaluate("['tone-ipo-subscription','tone-ipo-listing','tone-profit','tone-loss','tone-dividend','tone-income','tone-expense'].every(c=>document.querySelector('.cal-badge.'+c))"), width
    screenshot(call,tmp_path/'calendar.png')
    evaluate("document.querySelector('.cal-ipo-member-chk[data-member=엄마]').click();true")
    wait_for(evaluate,"__uiWrites.length===2")
    assert evaluate("__uiApps.long.applied_owners.includes('엄마') && __uiApps.long.applied_owners.includes('아빠')")
    evaluate("document.querySelector('.cal-ipo-exclude[data-ipo=long]').click();true")
    wait_for(evaluate,"__uiWrites.length===3 && !document.querySelector('.cal-ipo-exclude[data-ipo=long]')")
    assert evaluate("__uiWrites[2].excluded===true")
    assert evaluate("__uiErrors.length===0"), evaluate("__uiErrors")
    assert not [e for e in evaluate.load_errors if e.get('method')=='Runtime.exceptionThrown'], evaluate.load_errors
