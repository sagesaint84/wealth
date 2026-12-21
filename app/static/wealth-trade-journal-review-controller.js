(() => {
  'use strict';
  function create(context) {
  function openReview(market,title,requested) {
    if (context.busy || context.family() !== '모두' || (!context.fixture && (!context.editorTicket || context.refreshNeeded))) return;
    context.view.reviewDialog(title,{preview:!!context.fixture, async load() {
      if (context.fixture) return context.demo.review[market];
      const op = context.begin();
      if (!op) return;
      try {
        return await op.request(context.base+'review',{editor:context.editorTicket,market,...requested});
      } catch (error) {
        if (op.current()) throw new Error(context.safeMessage(error));
      } finally { op.finish(); }
    }, async saveValues(tickets) {
      if (context.fixture || context.busy || context.family() !== '모두' || context.refreshNeeded) return false;
      const op = context.begin();
      if (!op) return false;
      context.committing = true;
      context.buttons();
      try {
        const result = await op.request(context.base+'review/confirm',{tickets});
        if (!op.current()) return false;
        if (!result.persisted || result.ids?.length !== tickets.length) throw new Error(context.label('WRITE_UNVERIFIED'));
        context.refreshNeeded = true;
        await context.refreshJournal(op);
        if (!op.current()) return false;
        if (!result.ids.every(id => context.records.some(row => row.id === id))) throw new Error(context.label('WRITE_UNVERIFIED'));
        context.filters(); context.render();
        context.notice('확인한 거래 ' + result.ids.length + '건 저장 완료 · 확인 필요 건수는 다음 동기화 후 갱신됩니다.');
        return true;
      } catch (error) {
        if (op.current()) {
          // A write may have succeeded before the response was interrupted.
          try { await context.refreshJournal(op); context.filters(); context.render(); }
          catch { context.refreshNeeded = true; }
          if (op.current()) throw new Error(context.safeMessage(error));
        }
        return false;
      } finally {
        if (op.current()) context.committing = false;
        op.finish();
      }
    }, retry:() => context.syncJournal(false,requested)});
  }

    return {openReview};
  }
  window.WealthTradeJournalReviewController=Object.freeze({create});
})();
