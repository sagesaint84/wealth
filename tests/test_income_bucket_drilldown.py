"""Exact filtered bucket detail behavior in the real application DOM."""
from pathlib import Path
import subprocess
import base64

import pytest

from tests.test_account_reorder_runtime import chrome_preview, wait_for


SETUP = r"""
const check=(yes,message)=>{if(!yes)throw Error(message);};
const eq=(a,b,message)=>check(JSON.stringify(a)===JSON.stringify(b),message+JSON.stringify(a));
const u=WealthUnifiedTimeseries, modes=WealthTimeseriesPeriodCore.MODES;
window.__chartErrors=[];console.error=(...args)=>__chartErrors.push(args.map(v=>String(v)).join(' '));
const waitUntil=async(predicate,label)=>{
 const start=performance.now();
 for(let i=0;i<600&&performance.now()-start<10000;i++){
  if(predicate())return;
  await new Promise(requestAnimationFrame);
 }
 throw Error(label+' not ready: '+JSON.stringify({hash:location.hash,tab:currentIncomeTab,owner:currentOwner,
  pnlVisible:WealthStartup.visible('pnlBarChartWrap'),dividendVisible:WealthStartup.visible('dividendBarChartWrap'),
  pnlUnified:!!document.querySelector('#pnlBarChartWrap .wealth-unified-chart-shell'),
  dividendUnified:!!document.querySelector('#dividendBarChartWrap .wealth-unified-chart-shell'),
  route:document.querySelector('.wealth-workspace')?.dataset.activeView,
  activeTab:document.querySelector('#incomeTabs .income-tab.active')?.dataset.income,
  pnlPanelDisplay:getComputedStyle(document.getElementById('realizedPnlPanel')).display,
  pnlChartDisplay:getComputedStyle(document.getElementById('pnlBarChartWrap')).display,
  canRead:WealthStartup.canRead(),calls:window.__incomeCalls?.slice(-8),errors:__chartErrors}));
};
await waitUntil(()=>WealthStartup.canRead()&&!loadAssetDataForUser.pending
 && !window.setIncomeTab.pendingTarget&&document.getElementById('pnlBrokerFilter')
 && document.getElementById('dividendBrokerFilter'),'startup and filter modules');
const record=(id,date,value,extra={})=>({id,date,owner:'감사',broker:'가상증권',name:id,code:id,currency:'KRW',pnl:value,pnl_krw:value,amount:value,amount_krw:value,...extra});
window.__pnl=[record('P2025','2025-10-05',100),record('P2026','2026-10-05',200),record('P9','2026-09-05',90),record('P9Broker','2026-09-06',9,{broker:'다른증권'}),record('P11','2026-11-05',110),record('P7a','2026-10-07',30,{is_ipo:true}),record('P7b','2026-10-07',40),record('P8','2026-10-08',80),record('OTHER','2026-10-07',999,{broker:'다른증권',owner:'다른사람'})];
window.__div=[record('D2025','2025-10-05',100),record('D2026','2026-10-05',200),record('D9','2026-09-05',90),record('D9Broker','2026-09-06',9,{broker:'다른증권'}),record('D11','2026-11-05',110),record('D7a','2026-10-07',30),record('D7b','2026-10-07',40),record('D8','2026-10-08',80),record('OTHER-D','2026-10-07',999,{broker:'다른증권',owner:'다른사람'})];
window.__interest=[record('I7','2026-10-07',50,{income_type:'account_interest'}),record('I8','2026-10-08',60,{income_type:'account_interest'})];
window.__incomeCalls=[];let incomePending=0;const nativeFetch=window.fetch;
const chartReads=new Map();
window.fetch=async function(input,options){
 const url=new URL(input instanceof Request ? input.url : input, location.origin);
 if(url.origin!==location.origin||options?.method&&options.method!=='GET'){
  return nativeFetch.call(this,input,options);
 }
 const chartRead=chartReads.get(url.pathname);
 if(chartRead)return Response.json(chartRead(url.searchParams));
 if(!['/api/realized-pnl','/api/actual-dividends'].includes(url.pathname)){
  return nativeFetch.call(this,input,options);
 }
 __incomeCalls.push(url.pathname+url.search);incomePending++;
 try{
  const params=url.searchParams;
  const owner=params.get('owner');
  const filtered=rows=>rows.filter(r=>owner==='모두'||r.owner===owner);
  const result=url.pathname==='/api/realized-pnl'
   ?{records:filtered(__pnl).filter(r=>(params.get('year')==='all'||r.date.startsWith(params.get('year')+'-'))&&(params.get('trade_type')!=='ipo'||r.is_ipo)),available_years:[2025,2026]}
   :{records:filtered(__div),interest_records:filtered(__interest),available_years:[2025,2026]};
  return Response.json(result);
 }finally{incomePending--;}
};
window.setSelectedPnlPeriod(2026,10);
window.setSelectedDividendPeriod(2026,10);
selectOwner('감사');
for(const id of ['pnlBrokerFilter','dividendBrokerFilter'])document.getElementById(id).innerHTML='<option value="all">전체</option><option value="가상증권">가상증권</option><option value="다른증권">다른증권</option>';
document.querySelectorAll('#pnlTradeTypeTabs [data-trade-type]').forEach(n=>n.classList.toggle('active',n.dataset.tradeType==='all'));
document.querySelectorAll('#dividendModeTabs [data-div-mode]').forEach(n=>n.classList.toggle('active',n.dataset.divMode==='actual'));
const host=kind=>document.getElementById(kind==='pnl'?'pnlBarChartWrap':'dividendBarChartWrap');
const detail=kind=>document.getElementById(kind==='pnl'?'pnlMonthlyDetail':'dividendMonthlyDetail');
const target=(kind,key)=>host(kind).querySelector(`.wealth-unified-bucket-target[data-bucket-key="${key}"]`);
const names=kind=>[...detail(kind).querySelectorAll('.td-stock-name')].map(n=>n.textContent).sort();
const navigationReads=new Set();
const markNavigationReads=start=>{for(let i=start;i<__incomeCalls.length;i++)navigationReads.add(i);};
const detailReadCount=()=>__incomeCalls.length-navigationReads.size;
const activate=async kind=>{
 const panelId={pnl:'realizedPnlPanel',dividend:'dividendPanel',ledger:'ledgerSectionPanel'}[kind];
 const ready=()=>location.hash==='#'+kind&&currentIncomeTab===kind
  && document.querySelector('.wealth-workspace').dataset.activeView==='income'
  && document.querySelector('.wealth-workspace').dataset.incomeTab===kind
  && document.querySelector('#incomeTabs .income-tab.active')?.dataset.income===kind
  && !!document.getElementById(panelId).getClientRects().length&&!window.setIncomeTab.pendingTarget;
 if(ready())return;
 const start=__incomeCalls.length;
 document.querySelector('#incomeTabs [data-income='+kind+']').click();
 // Let the activation's queued renderer run, then use actual route/data state
 // rather than a fixed delay as the completion condition.
 await new Promise(requestAnimationFrame);
 await waitUntil(()=>ready()&&incomePending===0,kind+' navigation');
 markNavigationReads(start);
};
const render=async(kind,mode)=>{
 u.modes[kind]=mode;await activate(kind);
 const start=__incomeCalls.length;
 await (kind==='pnl'?u.renderPnl():u.renderDividend());
 await waitUntil(()=>WealthStartup.visible(kind==='pnl'?'pnlBarChartWrap':'dividendBarChartWrap')
  && host(kind).querySelector('.wealth-unified-chart-shell')&&u.getDetailMode(kind)!==null&&incomePending===0,kind+' chart');
 markNavigationReads(start);
};
const select=async(kind,key)=>{
 await activate(kind);
 await waitUntil(()=>!!target(kind,key)&&WealthStartup.visible(kind==='pnl'?'pnlBarChartWrap':'dividendBarChartWrap')
  &&incomePending===0,kind+' bucket '+key);
 const calls=__incomeCalls.length;
 target(kind,key).dispatchEvent(new MouseEvent('click',{bubbles:true}));
 check(u.getDetail(kind)?.key===key,kind+' selected bucket '+key);
 check(target(kind,key)?.getAttribute('aria-pressed')==='true',kind+' selected bucket announced');
 check(__incomeCalls.length===calls,kind+' detail click has no refetch');
};
await loadRealizedPnl(currentOwner,selectedPnlYear,currentPnlTradeType);
syncPnlMonthNavUI();syncDividendMonthNavUI();
await render('pnl',modes.MONTH);
check(target('pnl','2025-10'), 'target missing: '+JSON.stringify(__chartErrors)+' '+host('pnl').innerHTML.slice(0,300));
"""

SCENARIOS = {
    'day_selection_non_painted_geometry': r"""
      for(const kind of ['pnl','dividend']) {
        WealthDateScope.setMode(kind,'1D');
        await render(kind,modes.DAY);
        const frames=async()=>{for(let i=0;i<4;i++)await new Promise(requestAnimationFrame);};
        await frames();
        const geometry=()=>[...host(kind).querySelectorAll('.wealth-unified-flow-bar')].map(b=>
          [b.dataset.bucketKey,b.dataset.seriesKey,...['x','y','width','height'].map(a=>b.getAttribute(a))]);
        const before=geometry();
        check(before.length>0,kind+' has painted bars');
        target(kind,'2026-10-07').dispatchEvent(new MouseEvent('click',{bubbles:true}));
        await frames();
        check(WealthDateScope.get(kind).mode==='1D' && WealthDateScope.get(kind).anchor==='2026-10-07',kind+' day scope selected');
        eq(geometry(),before,kind+' selecting a day preserves painted geometry');
      }
    """,
    'shared_month_scope': r"""
      for(const kind of ['pnl','dividend']) {
        await activate(kind);
        WealthDateScope.setMode(kind,'1M');
        check(WealthDateScope.selectBucket(kind,'2025-10',modes.MONTH),'select month');
        const scope=WealthDateScope.get(kind);
        eq([scope.from,scope.to],['2025-10-01','2025-10-31'],'month bounds');
        check(WealthDateScope.contains(scope,'2025-10-05'),'included');
        check(!WealthDateScope.contains(scope,'2026-10-05'),'excluded');
      }
    """,
    'stacked_zero_single_and_negative': r"""
      currentOwner='stack-special';
      __div=[record('DIV','2026-10-01',100,{owner:currentOwner}),record('NEG-D','2026-10-04',-30,{owner:currentOwner}),record('MIX-D','2026-10-05',30,{owner:currentOwner})];
      __interest=[record('INT','2026-10-02',70,{owner:currentOwner,income_type:'account_interest'}),record('NEG-I','2026-10-04',-20,{owner:currentOwner,income_type:'account_interest'}),record('MIX-I','2026-10-05',-20,{owner:currentOwner,income_type:'account_interest'})];
      await render('dividend',modes.DAY);for(let i=0;i<4;i++)await new Promise(requestAnimationFrame);
      const bars=key=>[...host('dividend').querySelectorAll(`.wealth-unified-flow-bar[data-bucket-key="${key}"]`)];
      const heights=key=>bars(key).map(b=>+b.getAttribute('height'));
      check(heights('2026-10-01')[0]>0&&heights('2026-10-01')[1]===0,'dividend only');
      check(heights('2026-10-02')[0]===0&&heights('2026-10-02')[1]>0,'interest only');
      eq(heights('2026-10-03'),[1,0],'zero single minimal mark');
      
      const neg=bars('2026-10-04'),mixed=bars('2026-10-05');
      eq(neg.map(b=>[b.dataset.stackStart,b.dataset.stackEnd]),[['0','-30'],['-30','-50']],'negative extent accumulates');
      check(Math.abs(+neg[0].getAttribute('y')+(+neg[0].getAttribute('height'))-(+neg[1].getAttribute('y')))<1e-8,'negative stack contiguous');
      eq(mixed.map(b=>[b.dataset.stackStart,b.dataset.stackEnd]),[['0','30'],['0','-20']],'positive and negative independent');
      check([...neg,...mixed].every(b=>+b.getAttribute('y')>=18&&+b.getAttribute('y')+(+b.getAttribute('height'))<=244),'both extents fit');
    """,
    'stacked_initial_and_visible_total_scale': r"""
      currentOwner='stack-scale';
      const dates=Array.from({length:60},(_,i)=>`2026-${i<31?'08':'09'}-${String(i<31?i+1:i-30).padStart(2,'0')}`);
      __div=dates.map((date,i)=>record('D'+i,date,i===0?300000:300,{owner:currentOwner}));
      __interest=dates.map((date,i)=>record('I'+i,date,i===0?200000:200,{owner:currentOwner,income_type:'account_interest'}));
      await render('dividend',modes.DAY);
      const shell=host('dividend').querySelector('.wealth-unified-chart-shell'),vp=shell.querySelector('.wealth-unified-viewport');
      const first=[...shell.querySelectorAll('.wealth-unified-flow-bar[data-bucket-key="2026-08-01"]')];
      const fit=()=>{const [d,i]=first;check(+i.getAttribute('y')>=18&&+d.getAttribute('y')+(+d.getAttribute('height'))<=244,'500000 fully in plot '+JSON.stringify(first.map(b=>[b.getAttribute('y'),b.getAttribute('height'),b.dataset.stackStart,b.dataset.stackEnd])));check(Math.abs(+d.getAttribute('height')/(+i.getAttribute('height'))-1.5)<1e-8,'true 300000/200000 stack, not clipped max');check(Math.abs(+i.getAttribute('y')+(+i.getAttribute('height'))-(+d.getAttribute('y')))<1e-8,'total top exact');};
      // The initial viewport may be aligned to the latest days. Check the
      // first bucket after moving it into view and allowing the scale to settle.
      const frames=async()=>{for(let i=0;i<4;i++)await new Promise(requestAnimationFrame);};
      vp.dispatchEvent(new Event('pointerdown')); // User interaction cancels initial latest alignment.
      vp.scrollLeft=0;vp.dispatchEvent(new Event('scroll'));await frames();
      check(shell.isConnected,'chart shell replaced');
      check(+first[0].getAttribute('y')>=18,'viewport '+JSON.stringify({left:vp.scrollLeft,client:vp.clientWidth,width:vp.scrollWidth,axis:shell.querySelector('.wealth-unified-axis').textContent}));
      fit();
      const largeAxis=shell.querySelector('.wealth-unified-axis').textContent;
      vp.scrollLeft=vp.scrollWidth;vp.dispatchEvent(new Event('scroll'));await frames();
      check(shell.querySelector('.wealth-unified-axis').textContent!==largeAxis,'visible stack totals rescale '+JSON.stringify({largeAxis,smallAxis:shell.querySelector('.wealth-unified-axis').textContent,scroll:vp.scrollLeft,client:vp.clientWidth,width:vp.scrollWidth,connected:shell.isConnected}));
      const last=[...shell.querySelectorAll('.wealth-unified-flow-bar[data-bucket-key="2026-09-29"]')];
      check(+last[1].getAttribute('y')>=18&&+last[0].getAttribute('y')+(+last[0].getAttribute('height'))<=244,'small stack fits');
      check(+last[0].getAttribute('height')>50,'small visible stacks use viewport scale');
      check([...shell.querySelectorAll('svg text')].some(n=>n.style.visibility==='hidden'),'daily thinning preserved');
    """,

}

@pytest.mark.parametrize('scenario', SCENARIOS)
def test_income_bucket_runtime(chrome_preview, scenario):
    call, evaluate, port = chrome_preview
    call('Emulation.setDeviceMetricsOverride', {'width': 390, 'height': 844, 'deviceScaleFactor': 1, 'mobile': True})
    call('Page.navigate', {'url': f'http://127.0.0.1:{port}/#pnl'})
    wait_for(evaluate, "document.readyState==='complete' && !!window.WealthUnifiedTimeseries && !!window.WealthTimeseriesVisibleRange")
    result = evaluate(
        '(async()=>{try{' + SETUP + SCENARIOS[scenario] +
        ';return true;}catch(error){return error.stack || String(error);}})()'
    )
    assert result is True, result
    assert evaluate('document.documentElement.scrollWidth<=innerWidth')



def test_bucket_membership_and_ledger_writer():
    root = Path(__file__).resolve().parents[1]
    module = (root / 'app/static/wealth-timeseries-presentation.js').read_text(encoding='utf-8')
    helper = module.split('    function bucketContains(', 1)[1].split('    function bucketHeading', 1)[0]
    script = "const assert=require('node:assert/strict');const core=require('./app/static/wealth-timeseries-period-core.js');const {MODES}=core;const supportsDetail=mode=>[MODES.DAY,MODES.WEEK,MODES.MONTH,MODES.YEAR].includes(mode);function bucketContains(" + helper + r"""
assert(bucketContains('2025-10-05','2025-10',MODES.MONTH));
assert(!bucketContains('2026-10-05','2025-10',MODES.MONTH));
assert(bucketContains('2026-10-07T00:00:00+09:00','2026-10-07',MODES.DAY));
assert(!bucketContains('2026-10-08','2026-10-07',MODES.DAY));
assert(!bucketContains('2026-02-30','2026-02',MODES.MONTH));
assert(!bucketContains('bad','2026-10',MODES.MONTH));
assert(!bucketContains('2026-10-07','2026-10-07',MODES.WEEK));
assert(bucketContains('2026-10-04','2026-09-28',MODES.WEEK));
assert(!bucketContains('2026-10-05','2026-09-28',MODES.WEEK));
assert(bucketContains('2026-12-31','2026',MODES.YEAR));
assert(!bucketContains('2025-12-31','2026',MODES.YEAR));
"""
    subprocess.run(['node', '-e', script], cwd=root, check=True)
    for path in (root / 'app/static').glob('*.js'):
        assert 'MONTH CASHFLOW TREND' not in path.read_text(encoding='utf-8'), path

