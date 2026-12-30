(() => {
  'use strict';

  function create({ home, data, request, publish, session, esc, won }) {
    let range = '1Y';
    let detailDateRange = null;
    const historyPanel = document.createElement('article');
    historyPanel.className = 'wealth-history wealth-composition';
    historyPanel.innerHTML = `<div class="wealth-section-heading wealth-history-heading wealth-ui-section-header" data-ui="section-header"><div><h3>순자산 추이</h3></div></div>
      <div class="wealth-periods compact-record-tabs" aria-label="순자산 조회 기간"><button type="button" class="heatmap-tab" data-period="1D">일간</button><button type="button" class="heatmap-tab" data-period="1W">주간</button><button type="button" class="heatmap-tab" data-period="1M">월간</button><button type="button" class="heatmap-tab active" data-period="1Y">연간</button><button type="button" class="heatmap-tab" data-period="ALL">전체</button></div>
      <p id="wealthHistoryStatus" class="wealth-help" role="status">기록을 불러오는 중입니다.</p><div class="wealth-history-main"><div id="wealthHistoryPlot"></div><details id="wealthHistoryDetails" class="wealth-history-details" open></details></div>`;
    home.querySelector('#wealthHistorySlot').append(historyPanel);
    const historyManager = document.createElement('div');
    historyManager.className='wealth-history-selection';
    historyManager.innerHTML='<p id="wealthHistoryEditStatus" class="wealth-help" role="status"></p>';
    historyManager.hidden = true;
    historyPanel.querySelector('.wealth-periods').after(historyManager);
    const historyDialog=window.WealthDialogShell.create({className:'dialog wealth-history-dialog',labelledBy:'wealthHistoryDialogTitle'});
    historyDialog.innerHTML='<form id="wealthHistoryEditForm"><div class="dialog-head"><h2 id="wealthHistoryDialogTitle">과거 기록 추가</h2><button type="button" class="close" id="wealthCloseHistory" aria-label="기록 입력 닫기">×</button></div><p class="dialog-description" id="wealthHistoryScope"></p><div class="form-grid"><label>날짜<input name="date" type="date" required></label><label>총자산 (원)<input name="assets" type="number" min="0" step="0.01" required></label><label>총부채 (원)<input name="debt" type="number" min="0" step="0.01" required></label><label>순자산 (원)<input name="net_worth" type="number" step="0.01" readonly aria-readonly="true"></label><label class="wealth-history-memo">메모 (선택)<textarea name="memo" maxlength="1000" rows="3"></textarea></label></div><p id="wealthHistoryFormStatus" class="wealth-help" role="status"></p><button type="button" class="button secondary" id="wealthOpenExistingHistory" hidden>기존 기록 수정</button><div class="dialog-actions"><button type="button" id="wealthCancelHistory" class="button secondary">취소</button><button type="submit" class="button primary">저장</button></div></form>';
    document.body.append(historyDialog);
    let editingRecord=null, historyBusy=false;
    const editForm=document.getElementById('wealthHistoryEditForm');
    const fillOption=document.createElement('label');
    fillOption.innerHTML='<input type="checkbox" name="fill_until_next"> 다음 기록 전날까지 매일 같은 금액으로 채우기';
    editForm.querySelector('.dialog-actions').before(fillOption);
    const restoreButton=document.createElement('button');
    restoreButton.type='button';restoreButton.className='button secondary';
    restoreButton.textContent='주식기록에서 구성 복원';
    historyManager.after(restoreButton);
    restoreButton.addEventListener('click',async()=>{
      const owner=session.capture(),state=data.state;
      if(!owner||!state||historyBusy||!window.confirm('같은 날짜와 소유자의 주식기록으로 미기록 구성을 복원할까요? 나머지 자산은 구성 미기록으로 남습니다.'))return;
      historyBusy=true;restoreButton.disabled=true;
      try{
        const next=await request('/snapshot-restore-stocks',{revision:state.revision,confirm:true},owner);
        if(publish(next,owner))window.WealthOperationFeedback.renderMessage(editStatus, '구성 '+(next.restored_count||0)+'건을 복원했습니다.');
      }catch(error){if(session.isCurrent(owner))window.WealthOperationFeedback.renderMessage(editStatus,error.message);}
      finally{historyBusy=false;restoreButton.disabled=false;}
    });

    const componentFields=[['real_estate','부동산'],['tenant_deposit','임차보증금'],['domestic_stock','국내주식'],['overseas_stock','해외주식'],['cash','현금·예수금'],['savings','예·적금'],['insurance','보험'],['unknown','미기록']];
    const breakdown=document.createElement('fieldset');
    breakdown.className='wealth-history-breakdown';
    breakdown.innerHTML='<legend>자산 구성</legend><div class="form-grid">'+componentFields.map(([key,label])=>'<label>'+label+' (원)<input type="number" min="0" step="0.01" name="component_'+key+'"></label>').join('')+'</div><p class="wealth-help">항목별 금액을 입력하면 총자산이 자동 계산됩니다.</p>';
    editForm.querySelector('.form-grid').after(breakdown);
    const roundMoney=value=>Math.round(value*100)/100;
    editForm.elements.assets.readOnly=true;
    editForm.elements.net_worth.readOnly=false;
    editForm.elements.net_worth.removeAttribute('aria-readonly');
    editForm.elements.net_worth.required=true;
    ['domestic_stock','overseas_stock','unknown'].forEach(key=>{
      editForm.elements['component_'+key].readOnly=true;
    });
    function updateBreakdown(){
      const net=editForm.elements.net_worth.value,debt=editForm.elements.debt.value;
      const assets=net!=='' && debt!=='' ? roundMoney(Number(net)+Number(debt)) : null;
      editForm.elements.assets.value=assets ?? '';
      const known=componentFields.filter(([key])=>key!=='unknown')
        .reduce((sum,[key])=>sum+Number(editForm.elements['component_'+key].value||0),0);
      const remaining=assets==null ? null : roundMoney(assets-known);
      editForm.elements.component_unknown.value=remaining ?? '';
      breakdown.querySelector('.wealth-help').textContent=remaining!=null && remaining<0
        ? '입력한 자산 합계가 총자산을 초과합니다. 항목별 금액을 확인하세요.'
        : '총자산은 순자산과 부채의 합계입니다. 주식기록과 입력한 금액을 제외한 나머지는 미기록에 반영됩니다.';
    }
    breakdown.addEventListener('input',updateBreakdown);

    const editStatus=document.getElementById('wealthHistoryEditStatus');
    const formStatus=document.getElementById('wealthHistoryFormStatus');

    function openHistory(record=null) {
      const { state, summary } = data;
      if(!state || !summary || historyBusy || !session.capture())return;
      editingRecord=record?{...record,revision:state.revision}:{adding:true,source:'manual',owner:summary.owner,revision:state.revision};
      editForm.reset();
      fillOption.hidden=!!record;
      document.getElementById('wealthHistoryDialogTitle').textContent=record?'기록 수정':'기록 추가';
      document.getElementById('wealthHistoryScope').textContent=editingRecord.owner+' · 자산 구성과 총부채를 입력하면 총자산과 순자산이 자동 계산됩니다. 실제 계좌 잔고는 바뀌지 않습니다.';
      editForm.elements.date.max=window.WealthDateHelper.getKstIsoDate();editForm.elements.date.value=record?.date || window.WealthDateHelper.getKstIsoDate();
      editForm.elements.assets.value=record?.assets ?? '';
      editForm.elements.debt.value=record?.debt ?? '';
      editForm.elements.net_worth.value=record?.net_worth == null ? '' : roundMoney(Number(record.net_worth));
      editForm.elements.memo.value=record?.memo || '';
      componentFields.forEach(([key])=>{
        const hasComponents=Object.keys(record?.components || {}).length>0;
        const value=hasComponents ? record.components[key] : null;
        editForm.elements['component_'+key].value=value==null ? '' : Math.round(Number(value)*100)/100;
      });
      updateBreakdown();
      const updateNetWorth=updateBreakdown;
      editForm.elements.debt.oninput=updateNetWorth;
      editForm.elements.net_worth.oninput=updateNetWorth;
      window.WealthOperationFeedback.renderMessage(formStatus, '');document.getElementById('wealthOpenExistingHistory').hidden=true;
      if(!historyDialog.open)historyDialog.showModal();
    }
    function closeHistory(){if(historyBusy)return;historyDialog.close();editingRecord=null;}
    historyDialog.addEventListener('cancel',e=>{if(historyBusy)e.preventDefault();});
    historyDialog.addEventListener('close',()=>{if(!historyDialog.open)editingRecord=null;});
    document.getElementById('wealthCancelHistory').addEventListener('click',closeHistory);
    document.getElementById('wealthCloseHistory').addEventListener('click',closeHistory);
    document.getElementById('wealthOpenExistingHistory').addEventListener('click',()=>{
      const record=data.state?.history.find(r=>r.owner===editingRecord?.owner && r.date===editForm.elements.date.value);
      if(record){showHistoryDate(record.date);openHistory(record);}
    });
    editForm.addEventListener('submit',async e=>{
      e.preventDefault();
      const owner = session.capture(), { state } = data;
      if(!owner || !state || !editingRecord || historyBusy)return;
      const record=editingRecord,date=editForm.elements.date.value;
      const duplicate=state.history.find(r=>r.owner===record.owner && r.date===date && (record.adding || r.date!==record.date));
      if(duplicate){window.WealthOperationFeedback.renderMessage(formStatus, '해당 날짜의 기록이 이미 있습니다. 기존 기록을 수정하시겠습니까?');document.getElementById('wealthOpenExistingHistory').hidden=false;return;}
      const assets=Number(editForm.elements.assets.value),debt=Number(editForm.elements.debt.value);
      if(editForm.elements.net_worth.value===''||editForm.elements.assets.value===''||editForm.elements.debt.value===''||!Number.isFinite(assets)||assets<0||!Number.isFinite(debt)||debt<0||Number(editForm.elements.component_unknown.value)<0){window.WealthOperationFeedback.renderMessage(formStatus, '순자산·부채와 자산 구성 금액을 확인하세요.');return;}
      const net=Number(editForm.elements.net_worth.value);
      const payload={revision:record.revision,owner:record.owner,date:record.adding?date:record.date,new_date:date,memo:editForm.elements.memo.value,confirm:true,net_worth:net,assets,debt,total_assets_krw:assets,total_debt_krw:debt,net_worth_krw:net};
      if(record.adding) payload.fill_until_next=editForm.elements.fill_until_next.checked;
      payload.components=Object.fromEntries(componentFields.map(([key])=>[key,Number(editForm.elements['component_'+key].value||0)]));
      historyBusy=true;editForm.inert=true;
      try {
        const next = await request(record.adding?'/snapshot-manual':'/snapshot-edit', payload, owner);
        if (!publish(next, owner)) return;
        historyBusy=false;closeHistory();showHistoryDate(date);window.WealthOperationFeedback.renderMessage(editStatus, record.adding?'과거 기록을 추가했습니다.':'기록을 수정했습니다.');
      } catch(error) {
        if (session.isCurrent(owner)) window.WealthOperationFeedback.renderMessage(formStatus, error.message);
      } finally {
        if (session.isCurrent(owner)) { historyBusy=false;editForm.inert=false; }
      }
    });
    historyPanel.addEventListener('click', async e => {
      const actionButton = e.target.closest('[data-history-action]');
      if (actionButton) {
        if (actionButton.dataset.historyAction === 'wealthSaveSnapshot') saveSnapshot(actionButton);
        if (actionButton.dataset.historyAction === 'wealthAddHistory') openHistory();
        return;
      }
      const edit = e.target.closest('[data-history-edit]');
      const del = e.target.closest('[data-history-delete]');
      const { state, summary } = data;
      if (edit) { const record = state?.history.find(r => r.date === edit.dataset.historyEdit && r.owner === summary?.owner); if (record) openHistory(record); }
      if (del) {
        const owner = session.capture();
        const record = state?.history.find(r => r.date === del.dataset.historyDelete && r.owner === summary?.owner);
        if (!owner || !record || !confirm(`${record.date} 순자산 기록을 삭제할까요?`)) return;
        if (!session.isCurrent(owner)) return;
        historyBusy=true;
        try {
          const next = await request('/snapshot-delete',{revision:data.state.revision,date:record.date,owner:record.owner,confirm:true}, owner);
          if (publish(next, owner)) renderHistory();
        } catch (error) {
          if (session.isCurrent(owner)) throw error;
        } finally {
          if (session.isCurrent(owner)) historyBusy=false;
        }
      }
    });

    historyPanel.querySelector('.wealth-periods').addEventListener('click', e => {
      if(!e.target.dataset.period) return;
      range = e.target.dataset.period;
      detailDateRange = null;
      syncPeriodButtons();
      renderHistory();
    });
    window.addEventListener('wealth:chart-range', event => {
      if (event.detail?.kind !== 'networth') return;
      detailDateRange = event.detail.range;
      renderHistory();
    });
    function syncPeriodButtons() {
      window.WealthIncomeTabsController.applyTabSelection(historyPanel.querySelectorAll('[data-period]'), 'period', range, false);
    }

    let lastPlotKey = null;
    let lastDetailKey = null;
    function renderHistory() {
      const { state, summary } = data;
      if(home.hidden || home.querySelector('#wealthHistorySlot').hidden) return;
      const preview = !state;
      const source = state || data.preview;
      const owner = summary?.owner || data.historyOwner;
      const plot = document.getElementById('wealthHistoryPlot');
      const details = document.getElementById('wealthHistoryDetails');
      if (!source || !owner) {
        plot.replaceChildren();
        details.replaceChildren();
        lastPlotKey = lastDetailKey = null;
        showError('기록을 불러오는 중입니다.');
        return;
      }
      const allRecords=source.history.filter(r=>r.owner===owner).sort((a,b)=>String(a.date||'').localeCompare(String(b.date||'')));
      const records=filterHistoryPeriod(allRecords,range);
      const message = preview ? '이전 기록 · 최신 정보 확인 중' : records.length ? '' : '아직 기록이 없습니다. 자산 정보를 확인한 뒤 ‘기록’을 누르세요. 과거 값을 추정하지 않습니다.';
      showError(message);
      const detailRecords = detailDateRange ? allRecords.filter(r => r.date >= detailDateRange.from && r.date <= detailDateRange.to) : allRecords;
      const detailKey = JSON.stringify([owner, range, detailDateRange, preview, !summary, data.syncBlocked, allRecords]);
      if (detailKey !== lastDetailKey) {
        renderHistoryDetails(details, detailRecords, allRecords);
        lastDetailKey = detailKey;
      }
      const unified = window.WealthUnifiedTimeseries?.showNetWorthRecords;
      const plotKey = JSON.stringify([owner, range, plot.clientWidth, Boolean(unified),
        (unified ? allRecords : records).map(r=>[r.date,r.net_worth,r.assets,r.debt,r.components])]);
      if (plotKey === lastPlotKey && plot.firstElementChild) return;
      if (unified && unified(allRecords, owner)) {
        lastPlotKey = plotKey;
        return;
      }
      if(!records.length) { plot.replaceChildren(); lastPlotKey = plotKey; return; }
      if (!plot.clientWidth) return;
      lastPlotKey = plotKey;
      const values=records.map(r=>Number(r.net_worth)||0);
      const lo=Math.min(...values), hi=Math.max(...values), span=hi-lo || Math.max(Math.abs(hi)*0.05,1);
      const first=Date.parse(records[0].date), duration=Date.parse(records.at(-1).date)-first || 1;
      const containerWidth = plot.clientWidth;
      if (!containerWidth) return;
      const width = containerWidth;
      const pad = Math.max(48, Math.min(64, Math.round(width * 0.06)));
      const left = pad, right = width - pad, lineTop = 48, lineBottom = 137, barBaseline = 202;
      const points=records.map(r=>[records.length === 1 ? width/2 : left+(Date.parse(r.date)-first)/duration*(right-left), lineBottom-(r.net_worth-lo)/span*(lineBottom-lineTop)]);
      const deltas=records.map((r,i)=>i ? (Number(r.net_worth)||0)-(Number(records[i-1].net_worth)||0) : 0), maxDelta=Math.max(...deltas.map(v=>Math.abs(v)),1);
      const barWidth=Math.max(3,Math.min(24,(right-left)/Math.max(records.length*2,1)));
      const bars=records.map((r,i)=>{if(!i || !deltas[i])return '';const height=Math.abs(deltas[i])/maxDelta*42, y=deltas[i]>0?barBaseline-height:barBaseline;return `<rect class="wealth-history-bar ${deltas[i]>0?'is-positive':'is-negative'}" data-history-date="${esc(r.date)}" x="${points[i][0]-barWidth/2}" y="${y}" width="${barWidth}" height="${height}" rx="2"><title>${esc(r.date)} · 전 기록 대비 변화 ${deltas[i]>0?'+':''}${won(deltas[i])}</title></rect>`;}).join('');
      const showLabels = new Array(records.length).fill(false);
      if (records.length === 1) {
        showLabels[0] = true;
      } else if (records.length > 1) {
        showLabels[0] = true;
        showLabels[records.length - 1] = true;
        const minSpacing = 64;
        let lastX = points[0][0];
        const lastIdx = records.length - 1;
        const endX = points[lastIdx][0];
        for (let i = 1; i < lastIdx; i++) {
          if (points[i][0] - lastX >= minSpacing && endX - points[i][0] >= minSpacing) {
            showLabels[i] = true;
            lastX = points[i][0];
          }
        }
      }
      const pointLabels=points.map((p,i)=>`<g class="wealth-history-point" data-history-date="${esc(records[i].date)}"><circle cx="${p[0]}" cy="${p[1]}" r="4" fill="#9b8afb" stroke="#0e162b" stroke-width="2"><title>${esc(records[i].date)} · 순자산 ${won(records[i].net_worth)}${i?' · 전 기록 대비 '+(deltas[i]>0?'+':'')+won(deltas[i]):' · 비교할 이전 기록 없음'}</title></circle>${showLabels[i] ? `<text x="${p[0]}" y="${Math.max(16,p[1]-10)}" fill="#f3f5ff" font-size="10" font-weight="700" text-anchor="middle">${won(records[i].net_worth)}</text><text x="${p[0]}" y="232" fill="currentColor" font-size="10" text-anchor="middle">${esc(records[i].date)}</text>` : ''}</g>`).join('');
      plot.innerHTML = `<div class="wealth-history-chart-card"><div class="wealth-history-legend" aria-label="그래프 범례"><span><i class="legend-line"></i>순자산</span><span><i class="legend-positive"></i>순자산 증가</span><span><i class="legend-negative"></i>순자산 감소</span></div><svg class="wealth-history-chart" viewBox="0 0 ${width} 250" style="width:100%;height:250px;display:block" role="img" aria-label="날짜별 순자산과 전 기록 대비 변화 추이"><path d="M${left} ${barBaseline}H${right}" stroke="currentColor" opacity=".2"/><path d="M${left} ${lineBottom}H${right}" stroke="currentColor" opacity=".12" stroke-dasharray="2 4"/>${bars}<polyline points="${points.map(p=>p.join(',')).join(' ')}" fill="none" stroke="#9b8afb" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>${pointLabels}</svg></div>`;

      plot.querySelectorAll('[data-history-date]').forEach(node=>{node.addEventListener('pointerenter',()=>setHistoryActive(node.dataset.historyDate));node.addEventListener('pointerleave',()=>setHistoryActive(null));});

    }
    const setHistoryActive=date=>{const root=historyPanel;root.classList.toggle('has-history-hover',Boolean(date));root.querySelectorAll('[data-history-date]').forEach(node=>node.classList.toggle('is-history-active',node.dataset.historyDate===date));};
    function renderHistoryDetails(details, records, allRecords) {
      const { state, summary, syncBlocked } = data;
      const disabled = !state || !summary || syncBlocked ? ' disabled' : '';
      const previousByRecord = buildHistoryPreviousRecordMap(allRecords);
      const recordCards=[...records].reverse().map(r=>{const previous=previousByRecord.get(r), change=previous?(Number(r.net_worth)||0)-(Number(previous.net_worth)||0):null, changeClass=change==null||change===0?'is-neutral':change>0?'is-positive':'is-negative', changeText=change==null?'직전 기록 없음':`${change>0?'+':''}${won(change)}`;return `<article class="wealth-history-record wealth-compact-record" data-history-date="${esc(r.date)}" tabindex="0" title="${esc(r.memo || '')}"><div class="wealth-history-record-head"><time datetime="${esc(r.date)}">${esc(r.date)}</time><strong>${won(r.net_worth)}</strong></div><div class="wealth-compact-record-footer"><strong class="wealth-history-delta ${changeClass}" title="직전 기록 대비">${changeText}</strong><div class="wealth-history-record-actions"><button type="button" class="button secondary tiny" data-history-edit="${esc(r.date)}"${disabled}>수정</button><button type="button" class="button text danger tiny" data-history-delete="${esc(r.date)}"${disabled}>삭제</button></div></div></article>`;}).join('');
      details.innerHTML = `<summary><span>기록 상세 보기</span><span>${records.length}개 <button type="button" class="button primary tiny" data-history-action="wealthSaveSnapshot"${disabled}>기록</button><button type="button" class="button secondary tiny" data-history-action="wealthAddHistory"${disabled}>추가</button></span></summary>${records.length ? `<div class="wealth-history-record-list">${recordCards}</div>` : ''}`;
      details.querySelectorAll('[data-history-date]').forEach(node=>{node.addEventListener('pointerenter',()=>setHistoryActive(node.dataset.historyDate));node.addEventListener('pointerleave',()=>setHistoryActive(null));node.addEventListener('focusin',()=>setHistoryActive(node.dataset.historyDate));node.addEventListener('focusout',()=>setHistoryActive(null));});
    }
    function buildHistoryPreviousRecordMap(records) {
      const previousByRecord = new Map(), latestByOwner = new Map();
      records.forEach(record => { const owner=record.owner||'모두'; previousByRecord.set(record,latestByOwner.get(owner)||null); latestByOwner.set(owner,record); });
      return previousByRecord;
    }
    function filterHistoryPeriod(records, period) {
      if (!records.length || period === 'ALL') return records;
      if (period === '1D') return records.slice(-2);
      if (period === '1W') {
        const valid = records.filter(r => /^\d{4}-\d{2}-\d{2}$/.test(String(r.date || '')));
        if (!valid.length) return [];
        const anchor = String(valid.at(-1).date);
        const anchorMs = Date.UTC(Number(anchor.slice(0, 4)), Number(anchor.slice(5, 7)) - 1, Number(anchor.slice(8, 10)));
        return records.filter(r => {
          const value = String(r.date || '');
          if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
          const ms = Date.UTC(Number(value.slice(0, 4)), Number(value.slice(5, 7)) - 1, Number(value.slice(8, 10)));
          const diffDays = (anchorMs - ms) / 86400000;
          return diffDays >= 0 && diffDays <= 7;
        });
      }
      const days = period === '1M' ? 30 : 365;
      const cutoff = Date.now() - days * 86400000;
      const filtered = records.filter(r => Date.parse(`${r.date}T23:59:59+09:00`) >= cutoff);
      return filtered.length >= 2 ? filtered : records.slice(-days);
    }
    function showHistoryDate(date) {
      // A newly added old date must be visible even outside the active period.
      range='ALL';syncPeriodButtons();
      renderHistory();
    }
    async function saveSnapshot(snapshotButton) {
      const owner = session.capture(), { state, summary, syncBlocked } = data;
      if(!owner || !state || !summary || syncBlocked) return;
      if(!confirm(`모두 · 아빠 · 엄마 · 자녀 등 모든 가족 범위의 현재 순자산을 기록할까요?\n오늘 같은 범위의 기록이 있으면 최신 값으로 교체합니다.\n등록 자산과 최근 동기화 결과를 확인하세요.`)) return;
      if (!session.isCurrent(owner)) return;
      snapshotButton.disabled=true;
      try {
        const next = await request('/snapshot-all',{source:'user_confirmed'}, owner);
        if (publish(next, owner)) renderHistory();
      }
      catch(error) { if (session.isCurrent(owner)) showError(error.message); }
      finally { if (session.isCurrent(owner)) snapshotButton.disabled=data.syncBlocked; }
    }

    function showError(message) {
      window.WealthOperationFeedback.renderMessage(document.getElementById('wealthHistoryStatus'), message);
    }

    function reset() {
      detailDateRange = null;
      lastPlotKey = lastDetailKey = null;
      range = '1Y';
      historyPanel.classList.remove('has-history-hover');
      syncPeriodButtons();
      document.getElementById('wealthHistoryPlot').replaceChildren();
      document.getElementById('wealthHistoryDetails').replaceChildren();
      showError('기록을 불러오는 중입니다.');
      historyBusy = false;
      editingRecord = null;
      editForm.inert = false;
      closeHistory();
      editForm.reset();
      fillOption.hidden=false;
      window.WealthOperationFeedback.renderMessage(formStatus, '');
      window.WealthOperationFeedback.renderMessage(editStatus, '');
      document.getElementById('wealthHistoryScope').textContent = '';
    }

    window.addEventListener("wealth:unified-ready", renderHistory);
    return Object.freeze({ render: renderHistory, showError, reset, hasDraft: () => Boolean(editingRecord) });
  }

  window.WealthPlanningHistory = Object.freeze({ create });
})();
