(() => {
  'use strict';

  function create({ invest, syncStatus, data, request, publish, session, load, esc, won }) {
    const { renderMessage } = window.WealthOperationFeedback;
    const BUCKET_PRESETS = [
      ['코어','장기 핵심 자산'], ['성장','성장 중심 자산'], ['배당','배당과 현금흐름 자산'],
      ['섹터','산업군 중심 자산'], ['테마','테마 중심 자산'], ['전술','전술적 운용 자산'],
      ['방어','변동성 방어 자산'], ['현금','투자 대기 자금'],
    ];
    const BUCKET_PRESET_COLORS = {
      '코어': '#A78BFA',
      '성장': '#FB7185',
      '배당': '#7DD3FC',
      '섹터': '#E11D48',
      '테마': '#BE123C',
      '전술': '#8B5CF6',
      '방어': '#60A5FA',
      '현금': '#1D4ED8',
      'core': '#A78BFA',
      'growth': '#FB7185',
      'dividend': '#7DD3FC',
      'sector': '#E11D48',
      'theme': '#BE123C',
      'tactical': '#8B5CF6',
      'defensive': '#60A5FA',
      'cash': '#1D4ED8',
    };
    const BUCKET_COLORS = window.WealthDonutChart.palette;
    let selectedBucket = null;
    let inlineBucketColor = null, inlineBucketSaving = false;
    let editorView = null, editorRevision = null, dirty = false;
    const draftNotice=document.createElement('p');draftNotice.className='wealth-help';draftNotice.setAttribute('role','status');syncStatus.after(draftNotice);
    function markDirty() { dirty=true;renderMessage(draftNotice, `전략 버킷에 미저장 변경이 있습니다 · 편집 범위: ${editorView?.owner || '모두'}. 투자 → 전략 버킷에서 저장하거나 다시 불러오세요.`); }
    const bucketPanel = document.createElement('article');
    bucketPanel.id = 'bucketPanel';
    bucketPanel.className = 'wealth-bucket-panel wealth-composition';
    bucketPanel.innerHTML = `<h3>전략 버킷</h3><div id="wealthBucketSummary"></div>
      <form id="wealthBucketForm" hidden><div class="wealth-bucket-presets"><strong>추천 버킷</strong><p class="wealth-help">필요한 항목만 선택하세요. 저장 전에는 실제 분류가 변경되지 않습니다.</p><div id="wealthBucketPresetButtons" class="wealth-bucket-preset-buttons"></div></div><div id="wealthBucketRows"></div><button id="wealthAddBucket" type="button" class="button secondary">+ 사용자 정의 버킷</button><p id="wealthBucketTargetStatus" class="wealth-bucket-target-status" role="status"></p><div class="wealth-editor-actions"><button type="submit" class="button primary">분류 저장</button><button type="button" id="wealthReloadPlanning" class="button secondary">다시 불러오기</button></div></form><div class="wealth-bucket-account-section"><h4>계좌별 종목 기본 버킷</h4><p class="wealth-help">보유종목의 기본 분류입니다. 예수금은 항상 현금으로 분류됩니다.</p><div id="wealthAccountAssignments"></div></div><p id="wealthBucketStatus" class="wealth-help" role="status"></p>`;
    invest.append(bucketPanel);

    function bucketColor(id) {
      const { state } = data;
      if(id === '__unclassified__') return '#697386';
      if(id === '__unallocated__') return '#35415b';
      if(id === '__cash__') return '#1D4ED8';
      if(inlineBucketColor?.id===id)return inlineBucketColor.color;
      if(id && typeof id === 'object') {
        if(window.WealthColorPicker.valid(id.color)) return id.color.toUpperCase();
        if(id.id === '__unclassified__') return '#697386';
        if(id.id === '__unallocated__') return '#35415b';
        if(id.name && BUCKET_PRESET_COLORS[String(id.name).trim()]) return BUCKET_PRESET_COLORS[String(id.name).trim()];
        id = id.id || id.name || '';
      }
      const key = String(id || '').trim();
      const item = state?.buckets?.find(b => String(b.id) === key);
      const selectedColor=[...document.querySelectorAll('.wealth-bucket-edit-row')].find(row=>row.dataset.id===key)?.querySelector('.wealth-color-picker')?.dataset.color;
      if(window.WealthColorPicker.valid(selectedColor)) return selectedColor;
      if(window.WealthColorPicker.valid(item?.color)) return window.WealthColorPicker.normalizeHexColor(item.color);
      if(BUCKET_PRESET_COLORS[key]) return BUCKET_PRESET_COLORS[key];
      if(item && BUCKET_PRESET_COLORS[String(item.name || '').trim()]) {
        return BUCKET_PRESET_COLORS[String(item.name || '').trim()];
      }
      const draftRow = typeof document !== 'undefined' && document.querySelector ? [...document.querySelectorAll('.wealth-bucket-edit-row')].find(row=>row.dataset.id===key)?.querySelector('[name="bucketName"]') : null;
      if(draftRow && BUCKET_PRESET_COLORS[String(draftRow.value || '').trim()]) {
        return BUCKET_PRESET_COLORS[String(draftRow.value || '').trim()];
      }
      let hash=0;
      for(const char of String(id)) hash=((hash*31)+char.codePointAt(0))>>>0;
      return BUCKET_COLORS[hash%BUCKET_COLORS.length];
    }
    function bucketSegments(items, field) {
      return window.WealthDonutChart.segments(items.filter(item=>Number(item[field])>0)
        .map(item=>({key:item.id,color:bucketColor(item.id),value:Number(item[field])})),item=>item.value);
    }
    const targetDialog=window.WealthDialogShell.create({id:'wealthBucketTargetDialog',labelledBy:'wealthBucketTargetTitle'});
    targetDialog.innerHTML='<form><h3 id="wealthBucketTargetTitle">버킷 편집</h3><label>이름<input name="bucketName" maxlength="50" required></label><label>목표 %<input name="weight" type="number" min="0" max="100" step="0.1" required></label><p role="status"></p><div class="dialog-actions"><button type="button" class="button secondary">취소</button><button type="submit" class="button primary">저장</button></div></form>';
    let targetDraft=null,targetSaving=false;
    targetDialog.querySelector('[type=button]').onclick=()=>targetDialog.close();
    targetDialog.addEventListener('cancel',e=>{if(targetSaving)e.preventDefault();});
    targetDialog.addEventListener('close',()=>{if(targetDialog.open)return;const id=targetDraft?.id;targetDraft=null;[...document.querySelectorAll('[data-bucket-target]')].find(n=>n.dataset.bucketTarget===id)?.focus();});
    function openBucketTarget(id){
      const { state } = data;
      const owner = session.capture();
      const status=document.getElementById('wealthBucketStatus'),bucket=state?.buckets.find(b=>b.id===id);
      if (!owner) return;
      if(dirty||inlineBucketSaving){renderMessage(status, '저장하지 않은 버킷 설정 또는 저장 중인 작업이 있습니다. 먼저 완료해 주세요.');return;}
      if(!bucket)return;
      targetDraft={id,revision:state.revision,owner};
      targetDialog.querySelector('h3').textContent=`${bucket.name} 편집`;
      targetDialog.querySelector('[name="bucketName"]').value=bucket.name;
      targetDialog.querySelector('[name="weight"]').value=bucket.target;renderMessage(targetDialog.querySelector('[role=status]'), '');
      targetDialog.showModal();
    }
    targetDialog.querySelector('form').addEventListener('submit',async e=>{
      e.preventDefault();
      const { state } = data;
      const owner = targetDraft?.owner;
      if(!owner || !session.isCurrent(owner) || !state || targetSaving)return;
      const notice=targetDialog.querySelector('[role=status]'),input=targetDialog.querySelector('[name="weight"]'),value=Number(input.value);
      const name=targetDialog.querySelector('[name="bucketName"]').value.trim();
      if(!name||state.buckets.some(b=>b.id!==targetDraft.id&&b.name.trim()===name)){renderMessage(notice, '비어 있지 않은 고유한 버킷 이름을 입력하세요.');return;}
      if(!input.value.trim()||!Number.isFinite(value)||value<0||value>100||Math.abs(value*10-Math.round(value*10))>1e-7){renderMessage(notice, '0~100%를 0.1% 단위로 입력하세요.');return;}
      if(dirty||inlineBucketSaving||state.revision!==targetDraft.revision){renderMessage(notice, '설정이 변경되었습니다. 취소 후 최신 설정을 다시 확인해 주세요.');return;}
      const buckets=state.buckets.map(b=>({...b,...(b.id===targetDraft.id?{name,target:value}:{})}));
      if(buckets.reduce((sum,b)=>sum+Number(b.target),0)>100.000001){renderMessage(notice, '목표 비중 합계는 100% 이하여야 합니다.');return;}
      targetSaving=true;inlineBucketSaving=true;targetDialog.querySelector('form').inert=true;
      try{
        const next = await request('/buckets',{revision:targetDraft.revision,buckets,accounts:{...state.accounts},holdings:{...state.holdings}}, owner);
        if (!publish(next, owner)) return;
        renderEditor();renderBucketSummary();targetDialog.close();
      }catch(error){
        if (!session.isCurrent(owner)) return;
        renderMessage(notice, error.message+' 입력값은 보존했습니다. 최신 설정을 확인한 뒤 다시 시도하세요.');
        try {
          const next = await request('', undefined, owner);
          if (publish(next, owner)) { if(!dirty)renderEditor();renderBucketSummary(); }
        } catch(_) {}
      } finally {
        if (session.isCurrent(owner)) { targetSaving=false;inlineBucketSaving=false;targetDialog.querySelector('form').inert=false; }
      }
    });
    function allocationLegend(items, valueField, showAmount=false, chartKey='') {
      const { state } = data;
      return items.map(item=>{
        const editable=state.buckets.some(b=>b.id===item.id)&&!['__cash__','__unclassified__','__unallocated__'].includes(item.id);
        const control=editable?`<button type="button" class="wealth-inline-color-control" data-bucket-color="${esc(item.id)}" data-color-group="planning_bucket_colors" data-color-key="${esc(item.id)}" data-color-label="${esc(item.name)}" aria-label="${esc(item.name)} 색상 변경" aria-haspopup="dialog" style="--chosen-color:${bucketColor(item.id)}"></button>`:'';
        const percent=Math.max(0,Math.min(100,Number(item[valueField])||0));
        const valueText=percent.toFixed(1)+'%';
        const currentButton=`<button type="button" ${window.WealthIncomeTabsController.pressedFilterAttributes('wealth-bucket-legend-filter', selectedBucket===item.id, {activeClass:false})} data-bucket-filter="${esc(item.id)}" title="${esc(won(item.value || 0))}" style="--bucket-color:${bucketColor(item.id)}"><span>${esc(item.name)}</span><strong>${valueText}</strong></button>`;
        const marker=control || '<i class="wealth-bucket-static-dot" aria-hidden="true"></i>';
        const label=chartKey==='current' ? currentButton : editable
          ? `<button type="button" class="wealth-bucket-target-edit" data-bucket-target="${esc(item.id)}" aria-haspopup="dialog"><span>${esc(item.name)}</span><strong>${valueText}</strong></button>`
          : `<span class="wealth-bucket-static-label">${esc(item.name)} <strong>${valueText}</strong></span>`;
        return `<div class="wealth-bucket-legend-row${editable?' has-color-control':''}" tabindex="0" data-bucket-chart="${chartKey}" data-bucket-key="${esc(item.id)}" style="--bucket-color:${bucketColor(item.id)}"><div class="wealth-bucket-legend-line">${marker}${label}</div><div class="wealth-bucket-share-track" aria-hidden="true"><i style="width:${percent}%"></i></div></div>`;
      }).join('');
    }
    function openBucketColor(button) {
      const { state } = data;
      const status=document.getElementById('wealthBucketStatus'),id=button.dataset.bucketColor;
      const owner = session.capture();
      if (!owner) return;
      const blocked='저장하지 않은 버킷 설정이 있습니다. 먼저 저장하거나 다시 불러와 주세요.';
      if(dirty){renderMessage(status, blocked);return;}
      if(inlineBucketSaving||!state?.buckets.some(b=>b.id===id))return;
      let persistedColor=bucketColor(id);
      const clearPreview=()=>{if(session.isCurrent(owner)){inlineBucketColor=null;renderBucketSummary();}};
      window.WealthColorPreferences.openInlineEditor(button,{
        signal: owner.signal,
        getValue:()=>persistedColor,
        onPreview:color=>{if(session.isCurrent(owner)){inlineBucketColor={id,color};renderBucketSummary();}},
        onCancel:clearPreview,
        onSave:async color=>{
          if (!session.isCurrent(owner)) return;
          const { state } = data;
          if(dirty)throw new Error(blocked);
          if(!state.buckets.some(b=>b.id===id))throw new Error('이 버킷은 더 이상 존재하지 않습니다. 다시 불러와 주세요.');
          if(!window.WealthColorPicker.valid(color))throw new Error('색상이 유효하지 않습니다.');
          const payload={revision:state.revision,buckets:state.buckets.map(b=>b.id===id?{...b,color:window.WealthColorPicker.normalizeHexColor(color)}:{...b}),accounts:{...state.accounts},holdings:{...state.holdings}};
          inlineBucketSaving=true;
          const form=document.getElementById('wealthBucketForm'),summaryEl=document.getElementById('wealthBucketSummary');
          form.inert=true;summaryEl.inert=true;
          try {
            const next = await request('/buckets',payload,owner);
            if (!publish(next, owner)) return;
            inlineBucketColor=null;renderEditor();renderBucketSummary();persistedColor=bucketColor(id);
            renderMessage(status, '버킷 색상을 저장했습니다. 분류와 실제 잔고는 변경하지 않았습니다.');
          } catch(error) {
            if (!session.isCurrent(owner)) return;
            inlineBucketColor=null;
            try {
              const next = await request('', undefined, owner);
              if (!publish(next, owner)) return;
              if(!dirty)renderEditor();renderBucketSummary();persistedColor=bucketColor(id);
            } catch(refreshError) {
              if (!session.isCurrent(owner)) return;
              renderMessage(status, error.message+' 최신 설정을 불러오지 못했습니다: '+refreshError.message);throw new Error(status.textContent);
            }
            renderMessage(status, error.message);throw error;
          } finally {
            if (session.isCurrent(owner)) { inlineBucketSaving=false;form.inert=false;summaryEl.inert=false; }
          }
        }
      });
    }
    function renderBucketSummary() {
      const { state, portfolioView } = data;
      if(!state || !portfolioView) return;
      let result;
      const summaryEl=document.getElementById('wealthBucketSummary');
      window.WealthDonutChart.dispose(summaryEl);
      try { result=window.WealthPlanningModel.bucketAllocationComparison(state,portfolioView); }
      catch(error) { renderMessage(document.getElementById('wealthBucketSummary'), error.message); return; }
      const {buckets,current,target,total,targetTotal,targetConfigured}=result;
      // Both legends use the same keys and row heights, including system buckets.
      const keys=[...new Set([...buckets,...target,...current].map(item=>item.id))];
      const alignedTarget=keys.map(id=>target.find(item=>item.id===id) || {id,name:current.find(item=>item.id===id)?.name || '',value:0});
      const alignedCurrent=keys.map(id=>current.find(item=>item.id===id) || {id,name:alignedTarget.find(item=>item.id===id)?.name || '',percent:0});
      function chartPanel(key,title,items,field,hasData) {
        const legend=allocationLegend(items,field,false,key);
        const chart=`<div class="wealth-bucket-donut" data-bucket-chart="${key}" role="img" aria-label="${title} 비중: ${items.map(item=>`${esc(item.name)} ${Number(item[field]||0).toFixed(1)}%`).join(', ')}"><span>${title} 합계</span><strong>${hasData?'100%':'0%'}</strong></div>`;
        return `<section><div class="wealth-bucket-panel-heading"><h4>${title} 비중</h4>${key==='target'?'<button type="button" class="button secondary" data-bucket-add-toggle aria-expanded="false">추가</button>':''}</div><div class="wealth-bucket-chart-row">${chart}<div class="wealth-bucket-legend">${legend}</div></div>${key==='target'?'<div id="wealthBucketAddSlot"></div>':''}</section>`;
      }
      const panels=chartPanel('target','목표',alignedTarget,'value',targetConfigured)+chartPanel('current','현재',alignedCurrent,'percent',total>0);
      const cards=[...buckets,...current.filter(b=>b.id==='__cash__').map(b=>({...b,purpose:'증권계좌 예수금 · 읽기 전용 분류',target:null})),{id:'__unclassified__',name:'미분류',purpose:'버킷이 지정되지 않은 보유종목',target:null,value:current.find(item=>item.id==='__unclassified__')?.value||0}];
      if (selectedBucket !== null && !cards.some(b => b.id === selectedBucket)) selectedBucket = null;
      const addForm=document.getElementById('wealthBucketForm');
      const addOpen=!addForm.hidden;
      addForm.remove();
      summaryEl.innerHTML = `<div class="wealth-bucket-comparison">${panels}</div>` + (!targetConfigured ? `<p class="wealth-help">목표 비중을 설정하세요.</p>` : "") + (total<=0 ? `<p class="wealth-help">표시할 현재 증권 자산이 없습니다.</p>` : "");
      summaryEl.querySelector('#wealthBucketAddSlot').append(addForm);
      summaryEl.querySelector('[data-bucket-add-toggle]').setAttribute('aria-expanded',String(addOpen));
      const constituents = window.WealthPlanningModel.bucketConstituents(state, portfolioView);
      const visible = constituents.filter(row => selectedBucket === null || (row.bucket_id || '__unclassified__') === selectedBucket);
      const selectedName = cards.find(b => b.id === selectedBucket)?.name || '전체';
      summaryEl.insertAdjacentHTML('beforeend', `<section class="wealth-bucket-contents" aria-label="버킷 구성 내역" style="--bucket-color:${selectedBucket ? bucketColor(selectedBucket) : '#697386'}"><h4>버킷 구성 내역 · ${esc(selectedName)}</h4><p role="status">${visible.length}건 · 합계 ${won(visible.reduce((sum,row)=>sum+row.value,0))}</p><div class="wealth-bucket-contents-list">${visible.map(row=>`<div class="wealth-bucket-constituent" data-bucket-id="${esc(row.bucket_id)}" style="--bucket-color:${bucketColor(row.bucket_id || '__unclassified__')}"><span class="wealth-bucket-account">${esc(row.broker)} / ${esc(row.account_name)}</span><strong class="wealth-bucket-holding">${esc(row.name)}</strong><span class="wealth-bucket-value">${won(row.value)}</span>${row.kind==='holding'?`<button type="button" class="wealth-bucket-badge" data-assign-holding="${esc(row.holding_id)}" aria-label="${esc(row.name)} 버킷 변경" style="--bucket-color:${bucketColor(row.bucket_id || '__unclassified__')}">${esc(row.bucket_name)} ▾</button>`:`<small class="wealth-bucket-badge" aria-label="예수금은 현금 버킷으로 고정됩니다" style="--bucket-color:${bucketColor(row.bucket_id)}">${esc(row.bucket_name)}</small>`}</div>`).join('') || window.WealthOperationFeedback.emptyHtml(document, '표시할 구성내역이 없습니다.', { tagName: 'p', className: '', markState: false })}</div></section>`);
      summaryEl.querySelectorAll('[data-assign-holding]').forEach(button=>button.addEventListener('click',()=>openAssignment(button)));
      summaryEl.querySelector('[data-bucket-add-toggle]').addEventListener('click',event=>{
        addForm.hidden=!addForm.hidden;
        event.currentTarget.setAttribute('aria-expanded',String(!addForm.hidden));
      });
      summaryEl.querySelectorAll('[data-bucket-color]').forEach(button=>{
        button.addEventListener('click',event=>{event.preventDefault();event.stopPropagation();openBucketColor(button);});
        button.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();event.stopPropagation();openBucketColor(button);}});
      });
      summaryEl.querySelectorAll('[data-bucket-target]').forEach(button=>{
        button.addEventListener('click',()=>{
          const bucket=data.state?.buckets.find(item=>item.id===button.dataset.bucketTarget);
          if(!bucket||dirty||inlineBucketSaving)return;
          const row=button.closest('.wealth-bucket-legend-row');
          const form=document.createElement('form');
          form.className='wealth-bucket-inline-form';
          form.innerHTML=`<input class="wealth-ui-input" data-ui="input" data-input-variant="compact" name="bucketName" aria-label="버킷 이름" maxlength="50" required value="${esc(bucket.name)}"><input class="wealth-ui-input" data-ui="input" data-input-variant="compact" name="weight" aria-label="목표 비중 (%)" type="number" min="0" max="100" step="0.1" required value="${bucket.target}"><button class="button primary" type="submit">저장</button><span role="status"></span>`;
          const restore=()=>{form.replaceWith(button);button.focus();};
          form.addEventListener('submit',event=>{
            if(form.elements.bucketName.value.trim()===bucket.name && Number(form.elements.weight.value)===Number(bucket.target)){event.preventDefault();event.stopImmediatePropagation();restore();}
          },true);
          form.addEventListener('submit',async event=>{
            event.preventDefault();
            const owner=session.capture(),state=data.state;
            const name=form.elements.bucketName.value.trim(),weight=Number(form.elements.weight.value);
            const status=form.querySelector('[role="status"]');
            if(!owner||!state||inlineBucketSaving)return;
            if(!name||state.buckets.some(item=>item.id!==bucket.id&&item.name.trim()===name)){status.textContent='고유한 이름을 입력하세요.';return;}
            if(!Number.isFinite(weight)||weight<0||weight>100||Math.abs(weight*10-Math.round(weight*10))>1e-7){status.textContent='0~100%를 0.1% 단위로 입력하세요.';return;}
            const buckets=state.buckets.map(item=>item.id===bucket.id?{...item,name,target:weight}:{...item});
            if(buckets.reduce((sum,item)=>sum+Number(item.target),0)>100.000001){status.textContent='목표 합계는 100% 이하여야 합니다.';return;}
            inlineBucketSaving=true;form.inert=true;
            try {const next=await request('/buckets',{revision:state.revision,buckets,accounts:{...state.accounts},holdings:{...state.holdings}},owner);if(publish(next,owner)){renderEditor();renderBucketSummary();}}
            catch(error){if(session.isCurrent(owner))status.textContent=error.message;}
            finally{if(session.isCurrent(owner)){inlineBucketSaving=false;form.inert=false;}}
          });
          button.replaceWith(form);form.elements.bucketName.focus();
        });
        button.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();event.stopPropagation();openBucketTarget(button.dataset.bucketTarget);}});
      });
      window.WealthIncomeTabsController.bindFilterButtons(summaryEl, '[data-bucket-filter]', {
        key: 'bucketFilter',
        onSelect(key) {
          selectedBucket = selectedBucket === key ? null : key;
          renderBucketSummary();
        },
        focusTarget: key => [...summaryEl.querySelectorAll('[data-bucket-filter]')].find(button => button.dataset.bucketFilter === key),
      });
      summaryEl.querySelectorAll('.wealth-bucket-donut').forEach(donut=>{
        const isTarget=donut.dataset.bucketChart==='target';
        const legend=donut.nextElementSibling;
        legend.querySelectorAll('.wealth-bucket-legend-row').forEach(row=>{row.dataset.donutKey=row.dataset.bucketKey;});
        window.WealthDonutChart.bind(donut,isTarget ? bucketSegments(target,'value') : bucketSegments(current,'percent'),
          {legend,bucket:true,onSelect:isTarget ? item=>openBucketTarget(item.key) : item=>{
            selectedBucket = selectedBucket === item.key ? null : item.key;
            renderBucketSummary();
          }});
      });
    }
    function bucketRow(bucket) {
      const row=document.createElement('div'); row.className='wealth-bucket-edit-row'; row.dataset.id=bucket.id;
      row.dataset.purpose=bucket.purpose || '';
      row.innerHTML=`<label>이름<input name="bucketName" maxlength="50" required value="${esc(bucket.name)}"></label><label>목표 %<input name="target" type="number" min="0" max="100" step="0.1" value="${bucket.target}" required></label><button type="button" class="button secondary" data-remove-bucket>제거</button>`;
      const colorLabel=document.createElement('span'); colorLabel.className='wealth-color-field'; colorLabel.textContent='색상';
      colorLabel.append(window.WealthColorPicker.create({value:bucketColor(bucket),label:`${bucket.name || '버킷'} 색상 선택`,onChange:()=>{markDirty();renderBucketSummary();}}));
      row.insertBefore(colorLabel,row.querySelector('[name="target"]').parentElement);
      return row;
    }
    function renderPresetButtons() {
      const names=new Set(draftBuckets().map(bucket=>bucket.name.trim()).filter(Boolean));
      document.getElementById('wealthBucketPresetButtons').innerHTML=BUCKET_PRESETS.map(([name])=>`<button type="button" ${window.WealthIncomeTabsController.pressedFilterAttributes('wealth-bucket-preset', names.has(name))} data-bucket-preset="${esc(name)}" style="--bucket-color:${bucketColor(name)}"><i class="wealth-bucket-preset-dot"></i>${esc(name)}</button>`).join('');
    }
    function draftTargetValidation() {
      const inputs=[...document.querySelectorAll('.wealth-bucket-edit-row [name="target"]')];
      const values=inputs.map(input=>input.value.trim()===''?NaN:Number(input.value));
      if(values.some(value=>!Number.isFinite(value)||value<0||value>100)) return {valid:false,total:NaN,message:'각 목표 비중은 0% 이상 100% 이하로 입력하세요.'};
      const total=values.reduce((sum,value)=>sum+value,0);
      if(total>100.000001) return {valid:false,total,message:`목표 비중 합계가 ${total.toFixed(1)}%입니다. 100% 이하로 조정해주세요.`};
      return {valid:true,total,message:total===100?'목표 비중 합계 100.0%입니다.':`목표 비중 합계 ${total.toFixed(1)}% · 미배정 ${(100-total).toFixed(1)}%`};
    }
    function renderDraftTargetStatus() {
      const validation=draftTargetValidation(),status=document.getElementById('wealthBucketTargetStatus');
      renderMessage(status, validation.message);
      status.classList.toggle('invalid',!validation.valid);
      return validation;
    }
    function addDraftBucket(name='',purpose='') {
      if (!data.state || !editorView) return;
      const buckets=draftBuckets();
      if(buckets.length>=30) return;
      if(name && buckets.some(bucket=>bucket.name.trim()===name)) {
        renderMessage(document.getElementById('wealthBucketStatus'), `‘${name}’ 버킷이 이미 있습니다.`);
        return;
      }
      markDirty();
      document.getElementById('wealthBucketRows').append(bucketRow({id:crypto.randomUUID(),name,purpose,target:0}));
      renderPresetButtons();renderDraftTargetStatus();renderAssignments();
    }
    function renderEditor() {
      const { state, portfolioView } = data;
      if(!state || !portfolioView) return;
      editorView = portfolioView; editorRevision = state.revision;
      renderMessage(draftNotice, '');
      renderMessage(document.getElementById('wealthBucketStatus'), '');
      document.getElementById('wealthAccountAssignments').replaceChildren();
      const rows=document.getElementById('wealthBucketRows'); rows.replaceChildren(...state.buckets.map(bucketRow));
      renderPresetButtons();renderDraftTargetStatus();renderAssignments();
    }
    function draftBuckets() { return [...document.querySelectorAll('.wealth-bucket-edit-row')].map(row=>({id:row.dataset.id,name:row.querySelector('[name="bucketName"]').value,purpose:row.dataset.purpose || '',color:row.querySelector('.wealth-color-picker').dataset.color,target:Number(row.querySelector('[name="target"]').value)})); }
    function renderAssignments() {
      const { state } = data;
      const buckets=draftBuckets(), holder=document.getElementById('wealthAccountAssignments');
      const previous=new Map([...holder.querySelectorAll('select')].map(s=>[s.dataset.id,s.value]));
      holder.innerHTML=editorView.accounts.map(item=>`<label class="wealth-assignment"><span>${esc(item.broker || '')} · ${esc(item.name)}</span><select data-field="accounts" data-id="${esc(item.id)}"></select></label>`).join('') || window.WealthOperationFeedback.emptyHtml(document, '선택한 가족 범위에 분류할 증권 내역이 없습니다.', { tagName: 'p', className: 'wealth-help', markState: false });
      const options = buckets.map(b => ({ value: b.id ?? '', label: b.name || '이름 미입력' }));
      holder.querySelectorAll('select').forEach(select => {
        window.WealthSelectOptionsView.replace(select, options, '미분류');
        const id = select.dataset.id;
        const value = previous.has(id) ? previous.get(id) : state.accounts[id];
        window.WealthSelectOptionsView.restoreExistingValue(select, value);
      });
    }
    function openAssignment(button) {
      const { state } = data;
      const status=document.getElementById('wealthBucketStatus');
      if(dirty){renderMessage(status, '저장하지 않은 버킷 설정이 있습니다. 먼저 저장하거나 다시 불러와 주세요.');return;}
      const owner = session.capture();
      if (!owner || !state) return;
      const key=button.dataset.assignHolding;
      const select=document.createElement('select'); select.className='wealth-holding-picker';
      select.setAttribute('aria-label',button.getAttribute('aria-label'));
      window.WealthSelectOptionsView.replace(select, [
        { value: '__inherit__', label: '계좌 기본값 사용' },
        { value: '', label: '명시적 미분류' },
        ...state.buckets.map(b => ({ value: b.id ?? '', label: b.name ?? '' })),
      ]);
      select.value=Object.hasOwn(state.holdings,key)?state.holdings[key]:'__inherit__';
      button.replaceWith(select); select.focus();
      select.addEventListener('keydown',e=>{if(e.key==='Escape')renderBucketSummary();});
      select.addEventListener('change',async()=>{
        if (!session.isCurrent(owner) || !data.state) return;
        const { state } = data;
        if(dirty){renderMessage(status, '저장하지 않은 버킷 설정이 있습니다. 먼저 저장하거나 다시 불러와 주세요.');renderBucketSummary();return;}
        select.disabled=true;
        const value=select.value, payload={revision:state.revision,assignment_type:'holding',target_id:key,mode:value==='__inherit__'?'inherit':value===''?'unclassified':'bucket'};
        if(payload.mode==='bucket')payload.bucket_id=value;
        try {
          const next = await request('/bucket-assignment',payload,owner);
          if (!publish(next, owner)) return;
          renderBucketSummary();if(!dirty)renderEditor();renderMessage(status, '종목 분류를 저장했습니다.');
        } catch(error) {
          if (session.isCurrent(owner)) { renderMessage(status, error.message);renderBucketSummary(); }
        }
      });
    }
    document.getElementById('wealthBucketForm').addEventListener('input',e=>{if(!editorView)return;markDirty();renderDraftTargetStatus();if(e.target.name==='bucketName'){renderPresetButtons();renderAssignments();}});
    document.getElementById('wealthBucketForm').addEventListener('change',e=>{if(!editorView)return;markDirty();renderDraftTargetStatus();if(e.target.name==='bucketName'){renderPresetButtons();renderAssignments();}});
    document.getElementById('wealthBucketPresetButtons').addEventListener('click',e=>{const button=e.target.closest('[data-bucket-preset]');if(!button)return;const preset=BUCKET_PRESETS.find(([name])=>name===button.dataset.bucketPreset);if(preset)addDraftBucket(...preset);});
    document.getElementById('wealthAddBucket').addEventListener('click',()=>addDraftBucket());
    document.getElementById('wealthBucketRows').addEventListener('click',e=>{if(e.target.hasAttribute('data-remove-bucket')){e.target.closest('.wealth-bucket-edit-row').remove();markDirty();renderPresetButtons();renderDraftTargetStatus();renderAssignments();}});
    document.getElementById('wealthReloadPlanning').addEventListener('click',()=>{if(!dirty || confirm('저장하지 않은 분류 변경을 버리고 다시 불러올까요?'))load(true);});
    document.getElementById('wealthBucketForm').addEventListener('submit',async e=>{
      e.preventDefault();
      const owner = session.capture(), { state } = data;
      if(!owner || !state || !editorView || inlineBucketSaving)return;
      const form=document.getElementById('wealthBucketForm');
      if(!dirty){form.hidden=true;renderBucketSummary();return;}
      const button=e.submitter; button.disabled=true;
      const targetValidation=renderDraftTargetStatus();
      if(!targetValidation.valid){renderMessage(document.getElementById('wealthBucketStatus'), targetValidation.message);button.disabled=false;return;}
      const buckets=draftBuckets(), ids=new Set(buckets.map(b=>b.id));
      const payload={revision:editorRevision,buckets,accounts:{...state.accounts},holdings:{...state.holdings}};
      for(const field of ['accounts','holdings']) for(const key of Object.keys(payload[field])) if(payload[field][key] && !ids.has(payload[field][key])) delete payload[field][key];
      document.querySelectorAll('.wealth-assignment select').forEach(s=>{if(s.value==='__inherit__')delete payload[s.dataset.field][s.dataset.id];else payload[s.dataset.field][s.dataset.id]=s.value;});
      try {
        const next = await request('/buckets',payload,owner);
        if (!publish(next, owner)) return;
        dirty=false;form.hidden=true;renderBucketSummary();renderEditor();renderMessage(document.getElementById('wealthBucketStatus'), '분류를 저장했습니다. 실제 잔고와 거래는 변경하지 않았습니다.');
      } catch(error) {
        if (session.isCurrent(owner)) showError(error.message);
      } finally {
        if (session.isCurrent(owner)) button.disabled=false;
      }
    });

    function showError(message) {
      renderMessage(document.getElementById('wealthBucketStatus'), message);
    }

    function onPortfolio(previousOwner) {
      if (previousOwner !== data.portfolioView.owner) selectedBucket = null;
      renderBucketSummary();
      if(!dirty) renderEditor();
      else showError(`미저장 변경 있음 · 편집 범위: ${editorView.owner}. 현재 조회 범위와 다를 수 있습니다. 저장하거나 ‘다시 불러오기’를 선택하세요.`);
    }

    function renderAfterLoad(discardDraft) {
      if (discardDraft) dirty = false;
      renderBucketSummary();
      if (!dirty) renderEditor();
    }

    function reset() {
      selectedBucket = inlineBucketColor = editorView = editorRevision = targetDraft = null;
      dirty = inlineBucketSaving = targetSaving = false;
      if (targetDialog.open) targetDialog.close();
      targetDialog.querySelector('form').reset();
      targetDialog.querySelector('form').inert = false;
      targetDialog.querySelector('h3').textContent = '버킷 편집';
      renderMessage(targetDialog.querySelector('[role=status]'), '');
      const form = document.getElementById('wealthBucketForm');
      form.inert = false;
      form.querySelector('[type=submit]').disabled = false;
      window.WealthDonutChart.dispose(document.getElementById('wealthBucketSummary'));
      for (const id of ['wealthBucketSummary','wealthBucketRows','wealthAccountAssignments','wealthBucketPresetButtons','wealthBucketTargetStatus']) {
        document.getElementById(id).replaceChildren();
      }
      document.getElementById('wealthBucketSummary').inert = false;
      renderMessage(draftNotice, '');
      showError('');
    }

    return Object.freeze({
      panel: bucketPanel, onPortfolio, renderAfterLoad, showError, reset,
      mountTargetDialog: () => document.body.append(targetDialog),
      closeTarget: () => { if(targetDialog.open)targetDialog.close(); },
      hasDraft: () => dirty,
    });
  }

  window.WealthPlanningBuckets = Object.freeze({ create });
})();
