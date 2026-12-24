(() => {
  'use strict';
  function create(context) {
  function showSchedule(state) {
    context.autoState = state;
    const {enabled,kr,us,pre_sync=true} = state?.schedule || {enabled:true,kr:'20:50',us:'10:00'};
    context.$('tradeAutoEnabled').checked = enabled;
    context.$('tradeKrTime').textContent = '국내 · ' + kr + (pre_sync ? ' 계좌 동기화 완료 후' : ' 거래 조회');
    context.$('tradeUsTime').value = us;
    context.$('tradeSync').hidden = false;
    const summary = [state || context.fixture ? enabled ? '자동 기록 켜짐' : '자동 기록 꺼짐' : '자동 기록 설정'];
    const warnings = [];
    const reviewCounts = [];
    for (const [market,title] of [['kr','국내'],['us','해외']]) {
      const automatic = state?.markets?.[market];
      if (automatic?.last_success) summary.push(title + ' ' + automatic.last_success.slice(0,16).replace('T',' '));
      for (const run of [automatic,state?.manual_markets?.[market]]) {
        if (!run) continue;
        const requested = run.range;
        const heading = title + (requested ? ' ' + context.periodText(requested) : '');
        if (run.status === 'FAILED') {
          const saved = (run.counts?.new || 0) + (run.counts?.update || 0);
          warnings.push(heading + ' ' + (saved ? saved + '건 반영 후 중단 · ' : '') +
            context.label(run.error || 'JOURNAL_REVIEW_REQUIRED'));
          if (run.counts?.review) reviewCounts.push([market,heading,run.counts.review,requested]);
        }
        if (run.status === 'RUNNING') warnings.push(heading + ' 동기화 중');
      }
    }
    const financial = state?.markets?.us?.financial_collection;
    if (financial) summary.push((financial.status === 'skipped' ? '금융 자동 저장 미연결' :
      '실현 ' + (financial.realized_imported || 0) + '건 · 배당·이자 ' + (financial.income_imported || 0) + '건') +
      (financial.financial_review ? ' · 확인 필요 ' + financial.financial_review + '건' : ''));
    if (summary.length > 1) summary.splice(1,0,'마지막 성공(KST)');
    context.$('tradeAutoStatus').textContent = summary.join(' · ');
    context.$('tradeAutoResult').textContent = warnings.join(' ');
    const links = context.$('tradeReviewLinks');
    links.replaceChildren();
    for (const [market,title,count,requested] of reviewCounts) {
      const button = document.createElement('button');
      button.type = 'button'; button.className = 'button text compact wealth-ui-button';
      button.dataset.reviewMarket = market; button.textContent = title + ' 확인 필요 ' + count + '건';
      button.onclick = () => context.openReview(market,title,requested);
      links.append(button);
    }
    context.$('tradeRebind').hidden = !state?.rebind_required;
    context.$('tradeRebindHint').textContent = enabled ? '자동 기록을 끄고 설정을 저장한 뒤 진행하세요.' : '계좌와 가족 귀속이 정확한지 확인한 뒤 진행하세요.';
  }

  async function fetchSchedule(op) {
    try {
      const result = await op.request(context.base+'sync');
      if (op.current()) showSchedule(result);
    } catch {
      if (op.current()) {
        showSchedule(null);
        context.$('tradeAutoResult').textContent = '자동 기록 설정을 불러오지 못했습니다.';
      }
    }
  }

  async function syncJournal(configure,requested) {
    if (context.fixture || context.busy || !context.autoState || !context.editorTicket || context.refreshNeeded || context.family() !== '모두') return;
    const enabled = context.$('tradeAutoEnabled').checked;
    const us = context.$('tradeUsTime').value;
    if (configure && !us) return context.notice('해외 실행 시각을 입력하세요.');
    if (requested && (!requested.from_date || !requested.to_date || requested.from_date > requested.to_date ||
        requested.to_date > window.WealthDateHelper.getKstIsoDate())) return context.notice('조회 기간은 오늘까지의 주문일로 선택하세요.');
    if (configure && enabled && !context.autoState.schedule.enabled &&
        !window.confirm('예약 실행과 계좌 동기화 시 모든 연결 가족의 최근 7일과 저장된 기준일로 확인되는 미동기화 기간의 토스 주문을 자동으로 저장할까요? 매매일지에서 삭제한 주문은 제외를 해제하기 전까지 다시 가져오지 않습니다.')) return;
    const op = context.begin();
    if (!op) return;
    context.committing = true;
    context.buttons();
    let outcome = '';
    context.notice(configure ? '설정 저장 중…' : (requested ? context.periodText(requested) + ' · ' : '') + '국내·해외 주문 확인 중…');
    try {
      const result = await op.request(context.base+'sync',configure ? {editor:context.editorTicket,enabled,us} :
        {editor:context.editorTicket,...requested},configure ? 'PATCH' : 'POST');
      if (!op.current()) return;
      showSchedule(result);
      context.$('tradeAuto').querySelector('details').open = false;
      outcome = configure ? '자동 기록 설정 저장 완료' : (requested ? context.periodText(requested) + ' · ' : '') + ['kr','us'].map((market,i) => {
        const run = result.sync_result?.[market] || (requested ? result.manual_markets?.[market] : result.markets?.[market]);
        return (i ? '해외 ' : '국내 ') + (run?.status === 'SUCCESS' ?
          '신규 ' + run.counts.new + '건 · 갱신 ' + run.counts.update + '건 · 기존 ' + (run.counts.saved || 0) + '건 · 제외 ' + (run.counts.excluded || 0) + '건' : '확인 필요');
      }).join(' / ');
      const financial = result.sync_result?.us?.financial_collection;
      if (financial) outcome += financial.status === 'skipped' ? ' · 금융 자동 저장 미연결' :
        ' · 실현 ' + (financial.realized_imported || 0) + '건 · 배당·이자 ' + (financial.income_imported || 0) + '건' +
        (financial.financial_review ? ' · 확인 필요 ' + financial.financial_review + '건' : '');
      context.notice(outcome);
    } catch (e) {
      if (op.current()) {
        outcome = context.safeMessage(e); context.notice(outcome);
        await fetchSchedule(op);
      }
    } finally {
      if (!configure && op.current()) {
        try { await context.refreshJournal(op); context.filters(); context.render(); }
        catch { if (op.current()) { context.refreshNeeded = true; outcome = '동기화 후 목록 재조회 실패 · 다시 조회하세요.'; context.notice(outcome); } }
      }
      if (op.current()) context.committing = false;
      op.finish();
    }
    return op.current() ? outcome : '';
  }
  async function afterAccounts(brokers, version) {
    if (context.fixture || context.scopeVersion !== version || context.family() !== '모두') return '전체 가족 범위에서 동기화하세요.';
    if (context.busy || document.querySelector('#journalEditor[open],#journalPicker[open],#journalRemoval[open],#journalReview[open]')) return '작업 중이라 건너뛰었습니다.';
    const toss = brokers?.filter(b => b.broker === '토스증권') || [];
    const op = context.begin();
    if (!op) return '';
    try {
      const state = await op.request(context.base+'sync');
      if (!op.current()) return '';
      showSchedule(state);
      if (!state.schedule.enabled) return '자동 기록 꺼짐';
      const t = toss[0];
      if (toss.length !== 1 || !['SUCCESS','CONFIRMED_EMPTY'].includes(t.status) ||
          t.holdings_valid !== true || t.cash_valid !== true || t.data_preserved !== false ||
          t.failure_reason) return '토스 계좌 동기화 미확인 · 자동 기록 보류';
      await context.refreshJournal(op);
      if (!op.current()) return '';
    } finally { op.finish(); }
    if (!op.current() || context.scopeVersion !== version) return '';
    return syncJournal(false);
  }
    return {showSchedule,fetchSchedule,syncJournal,afterAccounts};
  }
  window.WealthTradeJournalSyncController=Object.freeze({create});
})();
