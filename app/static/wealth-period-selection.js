/* Shared period names and screen adapters. */
(function(root){
  'use strict';
  const modes=Object.freeze([['1D','일간'],['1W','주간'],['1M','월간'],['1Y','연간'],['ALL','전체'],['RANGE','기간 선택']]);
  function sourceMode(source,mode){return source?.id==='heatmapPeriodTabs'&&mode==='ALL'?'TOTAL':mode;}
  function sharedMode(mode){return mode==='TOTAL'?'ALL':mode;}
  root.WealthPeriodSelection=Object.freeze({modes,sourceMode,sharedMode});
})(window);
