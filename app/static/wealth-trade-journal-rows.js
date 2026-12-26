(() => {
  'use strict';
  function compareNumbers(a,b) {
    const [wholeA,partA=''] = String(a ?? '').split('.');
    const [wholeB,partB=''] = String(b ?? '').split('.');
    const length = Math.max(partA.length,partB.length);
    return wholeA.localeCompare(wholeB,'en',{numeric:true}) ||
      partA.padEnd(length,'0').localeCompare(partB.padEnd(length,'0'));
  }
  function select(records, {from,to,all,owner,fixture,scope,side,search,sort,direction}) {
    const matches = window.WealthFormat.createTextMatcher(search);
    const rows = records.filter(r => (fixture || owner === '모두' || r.owner === owner) &&
      (all || (from && to && r.order_day >= from && r.order_day <= to)) &&
      window.WealthDashboardOwnerModel.matchesStockScope(r,scope) &&
      (!side || r.side === side) &&
      matches([r.name,r.code,r.memo,r.reason,r.sector,r.account].join(' ')));
    rows.sort((a,b) => {
      const key = r => sort === 'order_day' ? r.order_day + r.order_time : String(r[sort] ?? '');
      const cmp =
        (sort === 'amount' && a.currency.localeCompare(b.currency)) ||
        (['amount','quantity'].includes(sort) ? compareNumbers(key(a),key(b)) : key(a).localeCompare(key(b),'ko',{numeric:true}));
      return direction === 'asc' ? cmp : -cmp;
    });
    return rows;
  }
  function createSelection() {
    const ids = new Set();
    function prune(rows) {
      const visible = new Set(rows.map(row => row.id));
      for (const id of ids) if (!visible.has(id)) ids.delete(id);
    }
    function toggle(rows, id, checked, all = false) {
      for (const row of rows) {
        if (all || row.id === id) {
          if (checked) ids.add(row.id); else ids.delete(row.id);
        }
      }
    }
    return Object.freeze({prune,toggle,has:id => ids.has(id),clear:() => ids.clear(),
      get size(){return ids.size;}});
  }
  window.WealthTradeJournalRows = Object.freeze({select,createSelection});
})();
