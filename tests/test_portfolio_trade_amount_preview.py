from pathlib import Path

def test_portfolio_amounts_remain_visible_during_refresh_and_failure():
    import subprocess
    root = Path(__file__).resolve().parents[1]
    source = (root / 'app/static/wealth-trade-journal-portfolio-today.js').read_text(encoding='utf-8')
    script = r"""
const assert=require('node:assert/strict'),vm=require('node:vm');
const source=require('node:fs').readFileSync(process.argv[1],'utf8');
const storage=new Map();
function boot(user='test',owner='모두') {
  const elements={},listeners={}; let resolve,reject;
  function element(){return {textContent:'',children:[],remove(){},replaceChildren(){this.children=[];this.textContent='';},append(node){this.children.push(node);this.textContent+=node.textContent;}}}
  for(const period of ['Month','Today'])for(const side of ['Buy','Sell']){
    const id='portfolio'+period+side;
    elements[id]=element(); elements[id+'Label']=element();
    if(period==='Today') elements[id+'Row']=element();
  }
  const document={documentElement:{dataset:{wealthInvestTab:'overview'}},querySelector:()=>({hidden:false}),
    getElementById:id=>elements[id],createElement:element};
  const session={username:user};
  const window={WealthAuthSession:{capture:()=>session,isCurrent:s=>s===session},
    WealthDateHelper:{getKstIsoDate:()=> '2026-12-31',formatMonthLabel:m=>String(m).padStart(2,'0')+'월'},addEventListener:(name,fn)=>listeners[name]=fn};
  const ctx={window,document,URLSearchParams,sessionStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},
    fetch:()=>new Promise((a,b)=>{resolve=a;reject=b;})};
  vm.runInNewContext(source,ctx);
  const api=window.WealthTradeJournalPortfolioToday.create({window,document,fixture:false,getRecords:()=>[],
    family:()=>owner,base:'/api/journal/',amountSummary:rows=>({won:rows.reduce((a,r)=>a+r.amount,0)+'원'})});
  return {api,elements,resolve:items=>resolve({ok:true,json:async()=>({items})}),reject:()=>reject(Error('offline'))};
}
(async()=>{
 const a=boot();const first=a.api.loadPortfolioToday();
 assert.equal(a.elements.portfolioMonthBuy.textContent,'—');
 a.resolve([{side:'buy',order_day:'2026-12-31',amount:123}]);await first;
 assert.equal(a.elements.portfolioMonthBuy.textContent,'123원');
 assert.equal(a.elements.portfolioMonthBuyLabel.textContent,'12월');
 assert.equal(a.elements.portfolioTodayBuyRow.hidden,false);
 assert.equal(a.elements.portfolioTodaySellRow.hidden,true);
 assert.equal(a.elements.portfolioTodaySellLabel.hidden,true);
 const b=boot();const refresh=b.api.loadPortfolioToday();
 assert.equal(b.elements.portfolioMonthBuy.textContent,'123원');
 b.reject();await refresh;assert.equal(b.elements.portfolioMonthBuy.textContent,'123원');
 const c=boot('other');const other=c.api.loadPortfolioToday();
 assert.equal(c.elements.portfolioMonthBuy.textContent,'—');c.resolve([]);await other;
 const again=b.api.loadPortfolioToday();b.resolve([{side:'buy',order_day:'2026-12-31',amount:456}]);await again;
 assert.equal(b.elements.portfolioMonthBuy.textContent,'456원');
 const last=b.api.loadPortfolioToday();b.resolve([{side:'sell',order_day:'2026-12-30',amount:20}]);await last;
 assert.equal(b.elements.portfolioTodayBuyRow.hidden,true);
 assert.equal(b.elements.portfolioTodaySellRow.hidden,true);
 assert.equal(b.elements.portfolioMonthSell.textContent,'20원');
})().catch(e=>{console.error(e);process.exitCode=1});
"""
    result = subprocess.run(['node', '-e', script, str(root / 'app/static/wealth-trade-journal-portfolio-today.js')], text=True, capture_output=True, timeout=15)
    assert result.returncode == 0, result.stderr
