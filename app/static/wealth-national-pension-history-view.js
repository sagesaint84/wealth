(() => {
  'use strict';
  function create(app) {
    function nationalPensionHistoryMarkup(ins) {
      const records = Array.isArray(ins.yearly_contributions) ? ins.yearly_contributions : [];
      const malformed = (ins.yearly_contributions != null && !Array.isArray(ins.yearly_contributions)) ||
        records.some(row => !row || !/^\d{4}$/.test(String(row.year)) || Number(row.year) < 1988 || Number(row.year) > new Date().getFullYear() || !Number.isFinite(row.deposit) || row.deposit < 0) ||
        new Set(records.map(row => String(row.year))).size !== records.length;
      if (malformed) return '<p class="np-history">등록 납부 이력 형식을 확인해 주세요. 합계는 산정하지 않았습니다.</p>';
      const byYear = new Map(records.map(row => [String(row.year), row.deposit]));
      const currentYear = new Date().getFullYear();
      const firstYear = Math.min(2013, ...records.map(row => Number(row.year)).filter(year => year >= 1988 && year <= currentYear));
      const total = records.reduce((sum, row) => sum + (Number.isFinite(row.deposit) && row.deposit >= 0 ? row.deposit : 0), 0);
      const paid = Number(ins.total_paid_amount);
      const difference = Number.isFinite(paid) ? total - paid : null;
      const rows = [];
      for (let year = currentYear; year >= firstYear; year--) {
        const amount = byYear.get(String(year));
        const text = !byYear.has(String(year)) ? '미확인' : amount === 0 ? '납부 없음 (0원)' : `₩${app.number(amount, 0)}`;
        rows.push(`<div class="np-history-line"><span>${year}년</span><span>${text}</span></div>`);
      }
      return `<div class="np-card-actions">
    <button type="button" class="button secondary compact" data-national-history-id="${app.html(ins.id)}">납부 이력 편집</button>
    <button type="button" class="button secondary compact" data-national-analysis-id="${app.html(ins.id)}">가입유형·세금·수익 분석</button>
    <button type="button" class="button secondary compact" data-national-import-id="${app.html(ins.id)}">📄 국민연금 자료 가져오기 · PDF·사진</button>
    </div><details class="np-history"><summary>연도별 실제 납부 이력 · ${records.length}건</summary>
    <p>입력 이력 합계 ₩${app.number(total, 0)} · 기존 누적납입액 ₩${app.number(ins.total_paid_amount || 0, 0)}</p>
    <p>${difference === null ? '기존 누적납입액 확인 필요' : difference === 0 ? '기존 누적납입액과 일치' : `입력 이력과 누적납입액 차이 ₩${app.number(difference, 0)} (자동 변경 없음)`}</p>
    <p>미확인은 미입력 연도입니다. 첫해·당해연도 금액은 확인한 부분 납부액 그대로 기록합니다.</p>
    <div class="np-history-list">${rows.join('')}</div></details>`;
    }

    function addRow(record, id) {
      const list = document.getElementById('nationalPensionYearlyList');
      const row = document.createElement('div'); row.className = 'np-history-edit-row';
      row.innerHTML = `<label for="npYear${id}">연도<input id="npYear${id}" data-np-year type="number" min="1988" max="${new Date().getFullYear()}" step="1" placeholder="2013"></label>
    <label for="npAmount${id}" class="np-amount-label">실제 납부액<span class="np-amount-inline"><input id="npAmount${id}" data-np-amount type="text" inputmode="decimal" data-money-preview-off placeholder="미확인: 비워 두기" aria-describedby="npAmountHint${id}"><span id="npAmountHint${id}" class="np-amount-hint"></span></span></label>
    <button type="button" class="button secondary compact" aria-label="납부 이력 행 삭제">삭제</button>`;
      row.querySelector('[data-np-year]').value = record.year ?? '';
      const amount=row.querySelector('[data-np-amount]');
      amount.value = record.deposit ?? '';
      const hint=row.querySelector('.np-amount-hint');
      const update=()=>{
        const raw=amount.value.replace(/,/g,'');
        if(!/^\d*(?:\.\d*)?$/.test(raw)){
          amount.setCustomValidity('0원 이상의 숫자를 입력하세요.');hint.textContent='';return;
        }
        amount.setCustomValidity('');
        const caret=amount.selectionStart??amount.value.length;
        const before=amount.value.slice(0,caret).replace(/,/g,'').length;
        const [whole,fraction]=raw.split('.');
        const formatted=whole.replace(/\B(?=(\d{3})+(?!\d))/g,',')+(fraction===undefined?'':'.'+fraction);
        amount.value=formatted;
        let position=0,count=0;
        while(position<formatted.length&&count<before){if(formatted[position]!==',')count++;position++;}
        if(document.activeElement===amount)amount.setSelectionRange(position,position);
        hint.textContent=raw?window.WealthMoneyInput.formatKoreanAmount(raw):'';
      };
      amount.addEventListener('input',update);
      update();
      row.querySelector('button').onclick = () => { if (confirm('이 연도의 납부 이력을 삭제할까요? 저장 전까지 실제 기록은 유지됩니다.')) row.remove(); };
      list.append(row);
      app.refreshDialogKoreanHints(document.getElementById('nationalPensionHistoryDialog'));
    }
    return { nationalPensionHistoryMarkup, addRow };
  }
  window.WealthNationalPensionHistoryView = Object.freeze({ create });

})();
