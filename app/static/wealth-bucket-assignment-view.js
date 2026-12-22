/* Account default bucket selectors. */
(function(root){
  'use strict';
  function render({state,accounts,buckets,esc}){
    const holder=document.getElementById('wealthAccountAssignments');
    const previous=new Map([...holder.querySelectorAll('select')].map(s=>[s.dataset.id,s.value]));
    holder.innerHTML=accounts.map(item=>`<label class="wealth-assignment"><span>${esc(item.broker || '')} · ${esc(item.name)}</span><select data-field="accounts" data-id="${esc(item.id)}"></select></label>`).join('') || root.WealthOperationFeedback.emptyHtml(document, '선택한 가족 범위에 분류할 증권 내역이 없습니다.', {tagName:'p',className:'wealth-help',markState:false});
    const options=root.WealthBucketEditorModel.assignmentOptions(buckets);
    holder.querySelectorAll('select').forEach(select=>{
      root.WealthSelectOptionsView.replace(select,options,'미분류');
      const id=select.dataset.id;
      root.WealthSelectOptionsView.restoreExistingValue(select,previous.has(id)?previous.get(id):state.accounts[id]);
    });
  }
  root.WealthBucketAssignmentView=Object.freeze({render});
})(window);
