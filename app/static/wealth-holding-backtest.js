(() => {
  'use strict';
  function create({ $, api, html, number, labels, getOwner }) {
    const select = $('#signalBacktestSymbol'), button = $('#signalBacktestRun'), output = $('#signalBacktestResult');
    let generation = 0;
    function clear() {
      generation++;
      if (button) button.disabled = !select?.value;
      if (output) output.textContent = '';
    }
    function update(rows) {
      if (!select) return;
      const previous = select.value;
      const entries = rows.map(row => ({value: row.currency + ':' + row.code, label: row.name + ' · ' + row.code}))
        .sort((a,b) => a.label.localeCompare(b.label, 'ko'));
      const signature = JSON.stringify(entries);
      if (select.dataset.signature === signature) return;
      select.dataset.signature = signature;
      select.replaceChildren(new Option('종목 선택', ''), ...entries.map(item => new Option(item.label, item.value)));
      select.value = entries.some(item => item.value === previous) ? previous : '';
      clear();
    }
    select?.addEventListener('change', clear);
    window.addEventListener('wealth:owner-selected', clear);
    window.addEventListener('wealth:auth-session', clear);
    button?.addEventListener('click', async () => {
      if (!select.value) return;
      const [currency, code] = select.value.split(':');
      const owner = getOwner(), version = ++generation;
      button.disabled = true;
      output.textContent = '백테스트 계산 중…';
      try {
        const result = await api('/api/holdings/signal-backtest?' + new URLSearchParams({owner, code, currency}));
        if (version !== generation || owner !== getOwner()) return;
        if (result.status !== 'ok') {
          const reasons = {source_error:'가격 자료 조회 실패', stale:'최신 확정 종가 미확인',
            insufficient_data:'가격 이력 부족', missing_sessions:'거래일 자료 누락',
            adjustment_unverified:'조정종가 확인 불가'};
          output.textContent = '백테스트를 표시할 수 없습니다. ' + (reasons[result.status] || '가격 자료 확인 필요');
          return;
        }
        const rows = result.rows || [];
        output.innerHTML = `<p>기준일 ${html(result.as_of)} · 최근 최대 ${number(result.signal_sessions,0)}거래일 신호 · 매수 왕복비용 ${number(result.cost_pct,2)}%</p>
          <p>신호 다음 거래일 종가부터 측정합니다. 매도 방향 적중은 이후 가격 하락 비율입니다. 표본은 서로 겹칠 수 있습니다.</p>
          ${rows.length ? `<div class="table-wrap" tabindex="0" aria-label="백테스트 결과 표"><table><thead><tr><th>신호</th><th>기간</th><th>표본</th><th>평균 등락</th><th>방향 적중</th><th>매수 비용 차감</th></tr></thead><tbody>
          ${rows.map(row => `<tr><td>${html(labels[row.event] || row.event)}</td><td>${number(row.sessions,0)}일</td><td>${number(row.count,0)}</td>
          <td>${number(row.mean_return_pct,3)}%</td><td>${number(row.direction_hit_pct,1)}%</td>
          <td>${row.buy_net_pct == null ? '—' : number(row.buy_net_pct,3) + '%'}</td></tr>`).join('')}</tbody></table></div>` : '<p>측정 가능한 신호가 없습니다.</p>'}`;
      } catch (_) {
        if (version === generation) output.textContent = '백테스트 조회에 실패했습니다.';
      } finally {
        if (version === generation) button.disabled = !select.value;
      }
    });
    return Object.freeze({update});
  }
  window.WealthHoldingBacktest = Object.freeze({create});
})();
