/* Bucket draft validation and mutation payloads. */
(function(root){
  'use strict';
  function validateTargets(buckets){
    const values=buckets.map(b=>String(b.target).trim()===''?NaN:Number(b.target));
    if(values.some(v=>!Number.isFinite(v)||v<0||v>100))return {valid:false,total:NaN,message:'각 목표 비중은 0% 이상 100% 이하로 입력하세요.'};
    const total=values.reduce((a,b)=>a+b,0);
    if(total>100.000001)return {valid:false,total,message:`목표 비중 합계가 ${total.toFixed(1)}%입니다. 100% 이하로 조정해주세요.`};
    return {valid:true,total,message:total===100?'목표 비중 합계 100.0%입니다.':`목표 비중 합계 ${total.toFixed(1)}% · 미배정 ${(100-total).toFixed(1)}%`};
  }
  function validateEdit(state,id,name,target){
    if(!name||state.buckets.some(b=>b.id!==id&&b.name.trim()===name))return '고유한 이름을 입력하세요.';
    if(!Number.isFinite(target)||target<0||target>100||Math.abs(target*10-Math.round(target*10))>1e-7)return '0~100%를 0.1% 단위로 입력하세요.';
    if(!validateTargets(state.buckets.map(b=>b.id===id?{...b,target}:b)).valid)return '목표 합계는 100% 이하여야 합니다.';
    return '';
  }
  function payload(state,buckets,revision=state.revision){
    const ids=new Set(buckets.map(b=>b.id));
    const result={revision,buckets,accounts:{...state.accounts},holdings:{...state.holdings}};
    for(const field of ['accounts','holdings'])for(const key of Object.keys(result[field]))if(result[field][key]&&!ids.has(result[field][key]))delete result[field][key];
    return result;
  }
  function assignmentOptions(buckets){return buckets.map(b=>({value:b.id,label:b.name||'이름 미입력'}));}
  function holdingAssignment(revision,id,value){
    const result={revision,assignment_type:'holding',target_id:id,mode:value==='__inherit__'?'inherit':value===''?'unclassified':'bucket'};
    if(result.mode==='bucket')result.bucket_id=value;
    return result;
  }
  root.WealthBucketEditorModel=Object.freeze({validateTargets,validateEdit,payload,assignmentOptions,holdingAssignment});
})(window);
