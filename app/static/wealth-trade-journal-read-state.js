(() => {
  'use strict';
  function create({family,isCurrent}) {
    let serial = 0, pending = null;
    function invalidate() {
      serial++;
      pending?.abort();
      pending = null;
    }
    function begin(session) {
      invalidate();
      const id = serial, owner = family();
      pending = new AbortController();
      return {signal:pending.signal, current:() => id === serial && family() === owner && isCurrent(session)};
    }
    return Object.freeze({begin,invalidate});
  }
  async function readSnapshot(op, {base, query, label}) {
    const [plans, records] = await Promise.all([
      op.request(base + 'plans'), op.request(base + 'records' + query)
    ]);
    if (!op.current()) throw new Error(label('DENIED'));
    if (plans.revision !== records.revision ||
        JSON.stringify(plans.accounts) !== JSON.stringify(records.accounts) ||
        JSON.stringify(plans.owners) !== JSON.stringify(records.owners)) {
      throw new Error(label('CONFLICT'));
    }
    return {plans:plans.items, records:records.items, accounts:plans.accounts,
      owners:plans.owners, revision:plans.revision, editor:plans.editor};
  }
  window.WealthTradeJournalReadState = Object.freeze({create,readSnapshot});
})();
