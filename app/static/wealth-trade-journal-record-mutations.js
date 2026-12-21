(() => {
  'use strict';
  function create(context) {
  async function saveRecord(op, row, changes) {
    const data = {method:row.method,memo:row.memo,plan_id:row.plan_id,...changes};
    const result = await op.request(context.base+'records/'+row.id,{
      ...data,editor:context.editorTicket,revision:row.revision,journal_revision:context.revision
    },'PATCH');
    if (!op.current()) return;
    if (result.persisted !== true || result.ids?.length !== 1 || result.ids[0] !== row.id)
      throw new Error(context.label('WRITE_UNVERIFIED'));
    await context.refreshJournal(op);
    if (!op.current()) return;
    const saved = context.records.find(r => r.id === row.id);
    if (!saved || saved.revision !== row.revision + 1 || Object.keys(data).some(k => saved[k] !== data[k]))
      throw new Error(context.label('WRITE_UNVERIFIED'));
    context.filters(); context.render();
  }

    return {saveRecord};
  }
  window.WealthTradeJournalRecordMutations=Object.freeze({create});
})();
