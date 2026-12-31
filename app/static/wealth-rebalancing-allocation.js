(() => {
  'use strict';
  const esc = s => window.WealthFormat.escapeHtml(String(s));
  const pct = n => Math.max(0, Math.min(100, Number(n) || 0));
  function render(data) {
    const rows = data.rows.map(r => ({name:r.name, before:r.before_weight, after:r.after_weight, target:r.target_weight}));
    if (data.cash_before_weight != null) rows.push({name:'현금', before:data.cash_before_weight, after:data.cash_after_weight, target:data.cash_target_weight});
    const track = (value, target, after) => '<div class="wealth-rb-allocation-track' + (after ? ' after' : '') + '"><i style="width:' + pct(value) + '%"></i><b style="left:' + pct(target) + '%"></b></div>';
    return '<section class="wealth-rb-allocation"><h3>종목별 비중 변화</h3><p>현재 · 계산 후 · 목표선 비교</p>' +
      rows.map(r => '<div class="wealth-rb-allocation-row" data-delta="' + Math.abs(Number(r.after)-Number(r.before)) + '"><header><strong>' + esc(r.name) + '</strong><span>' + pct(r.before).toFixed(2) + '% → ' + pct(r.after).toFixed(2) + '%</span></header>' +
      track(r.before,r.target,false) + track(r.after,r.target,true) + '<small>목표 ' + pct(r.target).toFixed(2) + '% · 변화 ' + (Number(r.after)-Number(r.before) >= 0 ? '+' : '') + (Number(r.after)-Number(r.before)).toFixed(2) + '%p</small></div>').join('') +
      '<label><input type="checkbox" data-rb-changed> 비중이 변한 종목만 보기</label><small>보라색은 현재, 초록색은 계산 후입니다. 납입예정액과 추정 비용은 계산 후 비중에 반영됩니다.</small></section>';
  }
  function bind(node) {
    const toggle = node.querySelector('[data-rb-changed]');
    if (toggle) toggle.addEventListener('change', () => node.querySelectorAll('[data-delta]').forEach(row => {
      row.hidden = toggle.checked && Number(row.dataset.delta) < 0.005;
    }));
  }
  window.WealthRebalancingAllocation = Object.freeze({render, bind});
})();
