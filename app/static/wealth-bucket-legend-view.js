/* Strategy bucket legend rendering. */
(function(root){
  'use strict';
  function create({data,esc,won,bucketColor,getSelectedBucket}){
    function allocationLegend(items, valueField, showAmount=false, chartKey='') {
      const { state } = data;
      return items.map(item=>{
        const editable=state.buckets.some(b=>b.id===item.id)&&!['__cash__','__unclassified__','__unallocated__'].includes(item.id);
        const control=editable?`<button type="button" class="wealth-inline-color-control" data-bucket-color="${esc(item.id)}" data-color-group="planning_bucket_colors" data-color-key="${esc(item.id)}" data-color-label="${esc(item.name)}" aria-label="${esc(item.name)} 색상 변경" aria-haspopup="dialog" style="--chosen-color:${bucketColor(item.id)}"></button>`:'';
        const percent=Math.max(0,Math.min(100,Number(item[valueField])||0));
        const valueText=percent.toFixed(1)+'%';
        const currentButton=`<button type="button" ${window.WealthIncomeTabsController.pressedFilterAttributes('wealth-bucket-legend-filter', getSelectedBucket()===item.id, {activeClass:false})} data-bucket-filter="${esc(item.id)}" title="${esc(won(item.value || 0))}" style="--bucket-color:${bucketColor(item.id)}"><span>${esc(item.name)}</span><strong>${valueText}</strong></button>`;
        const marker=control || '<i class="wealth-bucket-static-dot" aria-hidden="true"></i>';
        const label=chartKey==='current' ? currentButton : editable
          ? `<button type="button" class="wealth-bucket-target-edit" data-bucket-target="${esc(item.id)}" aria-haspopup="dialog"><span>${esc(item.name)}</span><strong>${valueText}</strong></button>`
          : `<span class="wealth-bucket-static-label">${esc(item.name)} <strong>${valueText}</strong></span>`;
        return `<div class="wealth-bucket-legend-row${editable?' has-color-control':''}" tabindex="0" data-bucket-chart="${chartKey}" data-bucket-key="${esc(item.id)}" style="--bucket-color:${bucketColor(item.id)}"><div class="wealth-bucket-legend-line">${marker}${label}</div><div class="wealth-bucket-share-track" aria-hidden="true"><i style="width:${percent}%"></i></div></div>`;
      }).join('');
    }
    function chartPanel(key,title,items,field,hasData){
      const legend=allocationLegend(items,field,false,key);
      const chart=key==='target'&&!hasData ? '<div class="wealth-bucket-chart-empty">목표 비중을 설정하세요.</div>' : `<div class="wealth-bucket-donut" data-bucket-chart="${key}" role="img" aria-label="${title} 비중: ${items.map(item=>`${esc(item.name)} ${Number(item[field]||0).toFixed(1)}%`).join(', ')}"><span>${title} 합계</span><strong>${hasData?'100%':'0%'}</strong></div>`;
      return `<section><div class="wealth-bucket-panel-heading"><h4>${title} 비중</h4>${key==='target'?'<button type="button" class="button secondary" data-bucket-add-toggle aria-expanded="false">추가</button>':''}</div><div class="wealth-bucket-chart-row">${chart}<div class="wealth-bucket-legend">${legend}</div></div>${key==='target'?'<div id="wealthBucketAddSlot"></div>':''}</section>`;
    }
    return Object.freeze({allocationLegend,chartPanel});
  }
  root.WealthBucketLegendView=Object.freeze({create});
})(window);
