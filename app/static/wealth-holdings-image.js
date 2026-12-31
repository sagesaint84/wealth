(() => {
  "use strict";
  let accountId = null, generation = 0;
  function reset(id) {
    accountId = id; generation++;
    const file = document.getElementById('accountHoldingsImage');
    const review = document.getElementById('accountHoldingsImageReview');
    if (file) file.value = '';
    if (review) review.replaceChildren();
    const button = document.getElementById('accountHoldingsAnalyze');
    if (button) button.disabled = false;
  }
  async function analyze() {
    const file = document.getElementById('accountHoldingsImage')?.files[0];
    const review = document.getElementById('accountHoldingsImageReview');
    const button = document.getElementById('accountHoldingsAnalyze');
    if (!file || !accountId || !review) return;
    review.replaceChildren();
    if (!['image/png','image/jpeg'].includes(file.type) || file.size > 10*1024*1024) {
      review.textContent = '10MiB 이하 PNG·JPG 사진을 선택해 주세요.'; return;
    }
    const token = ++generation;
    button.disabled = true; review.textContent = '사진 분석 중…';
    try {
      const response = await fetch('/api/accounts/' + encodeURIComponent(accountId) + '/holdings-image-preview',
        {method:'POST', headers:{'Content-Type':file.type}, body:file, credentials:'same-origin'});
      const data = await response.json();
      if (token !== generation) return;
      if (!response.ok) throw new Error(typeof data.detail === 'string' ? data.detail : '사진 분석에 실패했습니다.');
      review.replaceChildren();
      const note = document.createElement('p');
      note.textContent = (data.warnings || []).join(' ');
      review.append(note);
      for (const item of data.rows || []) {
        const line = document.createElement('label');
        const check = document.createElement('input'); check.type = 'checkbox'; check.checked = true;
        line.append(check, document.createTextNode(' ' + item.name + ' · ' + item.quantity.toLocaleString() +
          '주 · 평균 ' + item.avg_price.toLocaleString() + '원' +
          (Number.isFinite(item.purchase_amount) ? ' · 매입금액 ' + item.purchase_amount.toLocaleString() + '원' : ' · 매입금액 미확인')));
        line.style.display = 'block'; review.append(line);
        check.dataset.id = item.id;
      }
      if (Number.isFinite(data.cash_krw)) {
        const label = document.createElement('label');
        const check = document.createElement('input'); check.type = 'checkbox';
        label.append(check, document.createTextNode(' 원화 예수금 ' + data.cash_krw.toLocaleString() + '원'));
        review.append(label);
      }
      if (data.rows?.length || Number.isFinite(data.cash_krw)) {
        const apply = document.createElement('button'); apply.type = 'button';
        apply.className = 'button secondary compact'; apply.textContent = '선택 항목 입력란에 반영';
        apply.addEventListener('click', () => {
          const cashCheck = [...review.querySelectorAll('input[type=checkbox]')].find(c => !c.dataset.id);
          if (cashCheck?.checked && Number.isFinite(data.cash_krw)) {
            const cash = document.querySelector('#accountEditForm [name="cash_krw"]');
            if (cash) { cash.value = String(data.cash_krw); cash.dispatchEvent(new Event('input', {bubbles:true})); }
          }
          for (const item of data.rows || []) {
            if (![...review.querySelectorAll('input[type=checkbox]')].some(c => c.dataset.id === item.id && c.checked)) continue;
            const row = [...document.querySelectorAll('#accountEditHoldings [data-holding-id]')].find(r => r.dataset.holdingId === item.id);
            if (!row) continue;
            for (const key of ['quantity','avg_price']) {
              const input = row.querySelector('[data-holding-field="' + key + '"]');
              if (input && Number(input.value) !== item[key]) {
                input.value = String(item[key]);
                input.dispatchEvent(new Event('input', {bubbles:true}));
              }
            }
            const amount = row.querySelector('[data-holding-field="purchase_amount"]');
            if (amount && Number.isFinite(item.purchase_amount)) amount.value = String(item.purchase_amount);
          }
          review.textContent = '입력란에 반영했습니다. 확인 후 계좌 저장을 눌러 주세요.';
        });
        review.append(apply);
      }
    } catch (error) {
      if (token === generation) review.textContent = error.message || '사진 분석에 실패했습니다.';
    } finally { if (token === generation) button.disabled = false; }
  }
  document.addEventListener('DOMContentLoaded', () => {
    document.getElementById('accountHoldingsAnalyze')?.addEventListener('click', analyze);
    document.getElementById('accountHoldingsImage')?.addEventListener('change', () => resetFileReview());
  });
  function resetFileReview() {
    generation++;
    const review = document.getElementById('accountHoldingsImageReview');
    if (review) review.replaceChildren();
    const button = document.getElementById('accountHoldingsAnalyze');
    if (button) button.disabled = false;
  }
  window.WealthHoldingsImage = Object.freeze({reset});
})();
