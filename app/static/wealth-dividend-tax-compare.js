(() => {
  'use strict';
  const button = document.getElementById('dividendTaxCompareBtn');
  const panel = document.getElementById('dividendPanel');
  if (!button || !panel) return;
  const box = document.createElement('section');
  box.id = 'dividendTaxComparePanel';
  box.className = 'panel';
  box.hidden = true;
  box.style.marginBlock = '12px';
  button.closest('.dividend-head')?.after(box);
  const escape = value => String(value ?? '').replace(/[&<>"']/g, char =>
    ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const money = value => Number.isFinite(Number(value)) ? Math.round(Number(value)).toLocaleString('ko-KR') + '원' : '확인 필요';
  async function show() {
    const owner = document.querySelector('#dividendFamilyTabs .family-tab.active')?.dataset.owner || '모두';
    const year = document.getElementById('dividendYearSelect')?.value || new Date().getFullYear();
    box.innerHTML = '<h3>공시·세금 비교</h3><p role="status">배당 기록을 조회하고 있습니다.</p>';
    const response = await fetch('/api/actual-dividends?owner=' + encodeURIComponent(owner)
      + '&year=' + encodeURIComponent(year || '2026'), {credentials:'same-origin'});
    if (!response.ok) throw new Error('배당 기록 조회 실패');
    const data = await response.json();
    const records = (data.records || []).filter(row => (row.income_type || 'dividend') === 'dividend');
    box.innerHTML = '<h3>공시·세금 비교</h3>'
      + '<p class="wealth-help">공식 근거와 지급 건별 설정을 비교합니다. 수정은 해당 입금 내역에 저장됩니다.</p>'
      + '<p><a href="https://etfshopping.com/kr-high-dividend-tax" target="_blank" rel="noopener noreferrer">고배당기업 목록 ↗</a> · '
      + '<a href="https://etfshopping.com/kr-taxfree-dividends" target="_blank" rel="noopener noreferrer">비과세 배당 목록 ↗</a></p>'
      + '<div style="overflow-x:auto"><table><thead><tr><th>입금일</th><th>종목</th><th>공시 판정</th><th>적용 설정</th><th>비과세 금액</th><th>고배당 금액</th><th>수정</th></tr></thead><tbody>'
      + (records.map((row, index) => {
        const tax = row.tax_estimate || {};
        const chosen = row.capital_dividend_mode === 'MANUAL_ON' ? '감액배당 · 사용자 지정'
          : row.high_dividend_mode === 'MANUAL_ON' ? '고배당 · 사용자 지정'
          : row.capital_dividend_mode === 'MANUAL_OFF' || row.high_dividend_mode === 'MANUAL_OFF'
            ? '일반 배당 · 사용자 지정' : '자동 판정';
        return '<tr><td>' + escape(row.date) + '</td><td>' + escape(row.name || row.code)
          + ' <small>' + escape(row.code) + '</small></td><td>' + escape(row.high_dividend_status || '확인 대기')
          + '</td><td>' + escape(chosen) + '</td><td>' + money(tax.capital_exempt_amount_krw)
          + '</td><td>' + money(tax.high_dividend_applied_amount_krw)
          + '</td><td><button type="button" class="button secondary compact" data-tax-compare-edit="' + index + '">분류 수정</button></td></tr>';
      }).join('') || '<tr><td colspan="7">표시할 실제 배당이 없습니다.</td></tr>')
      + '</tbody></table></div>';
    box.querySelectorAll('[data-tax-compare-edit]').forEach(edit => edit.addEventListener('click', () => {
      const record = records[Number(edit.dataset.taxCompareEdit)];
      if (record && typeof window.openDividendRecordDialog === 'function') window.openDividendRecordDialog(record);
    }));
  }
  button.addEventListener('click', async () => {
    box.hidden = !box.hidden;
    button.setAttribute('aria-expanded', String(!box.hidden));
    if (box.hidden) return;
    try { await show(); }
    catch (error) { box.innerHTML = '<p role="alert">' + escape(error.message) + '</p>'; }
  });
})();
