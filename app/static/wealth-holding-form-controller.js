(() => {
  'use strict';

  function buildPayload(fields, sectorChanged) {
    const payload = {...fields};
    if (sectorChanged !== 'true') delete payload.sector;
    if (!payload.owner) payload.owner = '모두';
    ['quantity', 'avg_price', 'current_price'].forEach(key => { payload[key] = Number(payload[key] || 0); });
    return payload;
  }

  function create({app, fillHoldingAccountOptions}) {
    const boundAccountSelects = new WeakSet();
    function bindAccountFields() {
      // 보유종목 추가/수정 팝업 내 등록된 계좌 선택 시 자동 채움
      const select = app.$("#holdingAccountSelect");
      if (!select || boundAccountSelects.has(select)) return;
      boundAccountSelects.add(select);
      select.addEventListener("change", (e) => {
        const sel = e.target;
        const form = app.$("#holdingForm");
        if (!form || !sel) return;
        sel.setCustomValidity('');
        window.WealthAccountSelection.applyAccountSelection(sel, form);
      });

      // Editing a linked identity explicitly switches to manual mode. The server
      // also checks the selected ID against broker/name/owner before any write.
      ['broker', 'account_name'].forEach(name => {
        document.querySelector(`#holdingForm [name="${name}"]`)?.addEventListener('input', () => {
          const select = app.$('#holdingAccountSelect');
          if (select) { select.value = ''; select.setCustomValidity(''); }
        });
      });
      document.querySelector('#holdingForm [name="owner"]')?.addEventListener('change', (event) => {
        const selectedId = app.$('#holdingAccountSelect')?.value;
        fillHoldingAccountOptions(event.target.value || '모두');
        if (selectedId) app.$('#holdingAccountSelect')?.setCustomValidity('소유자에 맞는 등록 계좌를 다시 선택하거나 증권사·계좌명을 직접 입력하세요.');
      });
    }

    const {bindForms} = window.WealthHoldingRecordActions.create(app, buildPayload);

    return Object.freeze({bindAccountFields, bindForms});
  }

  window.WealthHoldingFormController = Object.freeze({create, buildPayload});
})();
