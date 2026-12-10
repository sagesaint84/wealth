(() => {
  'use strict';

  function render({ $, html, accounts, selectedId, validationMessage }) {
    const types = {general:'일반',isa:'ISA',pension_savings:'연금저축',pension:'연금저축',irp:'IRP'};
    const select = $('#holdingAccountSelect');
    if (select) {
      const options = accounts.map(account => {
        const { id, broker, name, owner = '모두', account_type: type } = account;
        const displayedOwner = owner || '모두';
        return {
          value: id ?? '',
          label: `${displayedOwner} · ${broker ?? ''} · ${name ?? ''} · ${types[type || 'general'] ?? ''}`,
          data: { broker, name, owner: displayedOwner },
        };
      });
      if (validationMessage) {
        // Never turn a missing edit link into an implicit new manual account.
        const label = '기존 연결 계좌 확인 필요';
        options.push({ label, value: selectedId === undefined ? label : selectedId });
      }
      window.WealthSelectOptionsView.replace(select, options, '직접 입력 또는 등록 계좌 선택');
      select.setCustomValidity(validationMessage || '');
      select.value = selectedId;
    }
    const names = $('#holdingAccountDatalist');
    if (names) names.innerHTML = [...new Set(accounts.map(a => a.name).filter(Boolean))].map(name => `<option value="${html(name)}"></option>`).join('');
  }

  window.WealthHoldingAccountOptionsView = Object.freeze({ render });
})();
