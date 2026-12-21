(() => {
  'use strict';
  function create(context) {
  async function manageRemoval(manage, rows) {
    if (context.busy || !context.revision || context.refreshNeeded || (context.fixture && !context.demo)) return;
    const expected = context.revision, owner = context.family(), ticket = context.editorTicket;
    if (manage && context.fixture) {
      rows = context.records.slice(0,2).map(r => ({...r,code:'EXAMPLE',excluded_at:'2026-12-17T01:00:00Z'}));
    } else if (manage) {
      const op = context.begin();
      if (!op) return;
      context.notice('제외 거래 조회 중…');
      try {
        const data = await op.request(context.base+'exclusions');
        if (!op.current()) return;
        if (data.revision !== expected) throw new Error(context.label('CONFLICT'));
        rows = data.items.filter(r => (owner === '모두' || owner === r.owner) &&
          (!context.$('tradeAccount').value || context.$('tradeAccount').value === r.account_id));
        context.notice('');
      } catch (error) {
        if (op.current()) context.notice(context.safeMessage(error));
        return;
      } finally { op.finish(); }
    }
    if (!manage && !rows.length) return;
    context.view.removalDialog(rows,manage,async items => {
      if (context.fixture || context.busy) return;
      const shown = new Set(context.visible);
      if (expected !== context.revision || owner !== context.family() || ticket !== context.editorTicket || context.refreshNeeded ||
          (!manage && items.some(r => !shown.has(r)))) return context.notice(context.label('CONFLICT'));
      const op = context.begin();
      if (!op) return;
      const ids = items.map(r => r.id);
      const payload = {editor:ticket,journal_revision:expected};
      context.committing = true;
      context.notice(manage ? '제외 해제 중…' : '삭제 및 제외 등록 중…');
      try {
        const result = ids.length === 1 ?
          await op.request(context.base+(manage ? 'exclusions/' : 'records/')+encodeURIComponent(ids[0]),payload,'DELETE') :
          await op.request(context.base+'records/batch-delete',{...payload,ids});
        if (!op.current()) return;
        if (!result.persisted || result.revision !== expected+1 || JSON.stringify(result.ids) !== JSON.stringify(ids))
          throw new Error(context.label('WRITE_UNVERIFIED'));
        await context.refreshJournal(op);
        if (!op.current()) return;
        context.filters(); context.render();
        if (context.revision !== result.revision || (!manage && context.records.some(r => ids.includes(r.id))))
          throw new Error(context.label('CONFLICT'));
        context.notice(manage ? '제외를 해제했습니다. 다음 동기화부터 다시 가져올 수 있습니다.' :
          ids.length + '건을 삭제하고 가져오기에서 제외했습니다.');
      } catch (error) {
        if (op.current()) {
          context.refreshNeeded = true;
          context.notice(context.safeMessage(error) + ' 새로고침으로 저장 결과를 확인하세요.');
        }
      } finally {
        if (op.current()) context.committing = false;
        op.finish();
      }
    },!!context.fixture);
  }
  async function changeMethod(select) {
    const row = context.records.find(r => r.id === select.dataset.method);
    if (!row) return;
    const method = select.value;
    select.value = row.method;
    if (context.busy || context.refreshNeeded || !context.revision || method === row.method) return;
    if (context.fixture) return context.notice('합성 예시 · 투자 방식 변경은 저장되지 않습니다.');
    const op = context.begin();
    if (!op) return;
    context.committing = true;
    context.buttons();
    context.notice('투자 방식을 저장하고 있습니다.');
    try {
      await context.saveRecord(op,row,{method});
      if (op.current()) context.notice('투자 방식 저장 및 재조회 완료');
    } catch (e) {
      if (op.current()) {
        context.refreshNeeded = true;
        context.notice(context.safeMessage(e) + ' 새로고침을 눌러 저장 상태를 확인하세요.');
        context.render();
      }
    } finally {
      if (op.current()) {
        context.committing = false;
        op.finish();
        const active = Array.from(context.panel.querySelectorAll('[data-method]')).find(el =>
          el.dataset.method === row.id && el.getClientRects().length);
        active?.focus({preventScroll:true});
      }
    }
  }

  function edit(row = {}, {target, linkOnly, chosen, holding, plan = !row.id} = {}) {
    if ((context.fixture && !context.demo) || context.busy || !context.revision) return;
    if (holding && !context.view.compatible(row,holding)) return;
    if (holding && row.id && row.account_id === null) {
      if (window.confirm('이 계획을 선택한 계좌에 연결할까요? 다음 화면에서 저장하면 적용됩니다. 취소하면 기존 계획을 엽니다.'))
        row = {...row,account_id:holding.account_id};
      else holding = null;
    }
    if (!plan && row.plan_id && !context.plans.some(p => p.id === row.plan_id && context.view.compatible(p,row)))
      return context.notice('연결된 계획을 확인할 수 없습니다. 목록을 다시 조회하세요.');
    const expected = context.revision, editor = context.editorTicket;
    const permitted = context.owners.filter(v => context.family() === '모두' || context.family() === v);
    const preselected = context.family() !== '모두' ? context.family() : (permitted.length === 1 ? permitted[0] : '');
    context.view.editor({plan,row,linkOnly,chosen,linked:target ? 'trade' : holding ? 'holding' : null,accounts:context.accounts,owners:permitted,preselected,plans:context.plans,previewOnly:!!context.fixture,async save(data) {
      if (context.busy || context.revision !== expected || context.editorTicket !== editor) throw new Error(context.label('CONFLICT'));
      const op = context.begin();
      if (!op) return false;
      try {
        if (!plan) {
          await context.saveRecord(op,row,data);
          if (!op.current()) return false;
          context.notice('거래 수정 및 재조회 완료');
          return true;
        }
        const result = await op.request(context.base + 'plans' + (row.id ? '/' + row.id : ''),
          {...data,editor,revision:row.revision || 0,journal_revision:expected},row.id ? 'PATCH' : 'POST');
        if (!op.current()) return false;
        if (result.persisted !== true || result.ids?.length !== 1) throw new Error(context.label('WRITE_UNVERIFIED'));
        if (target) {
          // POST has committed. Never return to the create form if linking fails.
          const id = result.ids[0];
          try {
            await context.refreshJournal(op);
            if (!op.current()) return false;
            const current = context.records.find(r => r.id === target.id);
            const created = context.plans.find(p => p.id === id);
            if (context.revision !== result.revision || !current || current.revision !== target.revision ||
                current.plan_id || !created || created.account_id !== current.account_id || !context.view.compatible(created,current))
              throw new Error(context.label('CONFLICT'));
            await context.saveRecord(op,current,{plan_id:id});
            if (!op.current()) return false;
            context.notice('투자계획 저장 및 거래 연결 확인 완료');
          } catch (e) {
            if (!op.current()) return false;
            context.revision = context.editorTicket = null;
            context.filters(); context.render();
            context.notice('투자계획 저장 완료 (' + id.slice(0,6) + '). 연결을 확인하지 못했습니다. ' +
              context.safeMessage(e) + ' 새로고침을 눌러 확인하고, 미연결이면 기존 계획 연결에서 선택하세요.');
          }
          return true;
        }
        try {
          await context.refreshJournal(op);
          if (!op.current()) return false;
          if (context.revision !== result.revision || !context.plans.some(p => p.id === result.ids[0])) throw new Error(context.label('CONFLICT'));
          context.filters(); context.render();
          context.notice('투자계획 저장 및 재조회 완료');
        } catch {
          if (op.current()) {
            context.refreshNeeded = true;
            context.notice('계획은 저장됐지만 재조회하지 못했습니다. 다시 작성하지 말고 새로고침하세요.');
          }
        }
        return true;
      } finally { op.finish(); }
    }});
  }
  async function managePlans(items, report = context.notice) {
    if (context.busy || document.querySelector('#journalEditor[open],#journalPicker[open],#journalRemoval[open],#journalReview[open]')) return;
    const version = context.scopeVersion;
    if (!(await context.load()) || !context.revision) {
      if (context.scopeVersion === version) report('투자계획을 불러오지 못했습니다.');
      return;
    }
    if (version !== context.scopeVersion) return;
    const targets = items ? context.holdingTargets(items) : null;
    if (targets && !targets.length) return report('가족·계좌·종목 정보를 확인할 수 없습니다.');
    const allowed = row => context.family() === '모두' || row.owner === context.family();
    context.view.planPicker(targets,context.plans.filter(allowed),context.records.filter(allowed),(holding,p,r) => {
      if (version !== context.scopeVersion || (holding && p && !context.view.compatible(p,holding))) return;
      if (r) {
        if (p && context.view.compatible(p,r) && (!holding || r.account_id === holding.account_id))
          edit(r,{linkOnly:true,chosen:p.id});
        return;
      }
      edit(p || holding || {},{plan:true,holding});
    });
  }
    return {manageRemoval,changeMethod,edit,managePlans};
  }
  window.WealthTradeJournalEditController=Object.freeze({create});
})();
