(() => {
  'use strict';
  function create(app) {
    function holdingEligibleAccounts(owner = app.currentOwner) {
      const types = new Set(['general', 'isa', 'pension_savings', 'pension', 'irp']);
      const source = app.rawDashboard?.accounts || app.dashboard?.accounts || [];
      return source.filter(a => a.id && types.has(a.account_type || 'general') &&
        (owner === '모두' || (a.owner || '모두') === owner));
    }
    function fillHoldingAccountOptions(owner, selectedId = '') {
      const accounts = holdingEligibleAccounts(owner);
      const validationMessage = selectedId && !accounts.some(account => account.id === selectedId)
        ? '기존 연결 계좌를 확인한 뒤 등록 계좌를 선택하세요.'
        : '';
      window.WealthHoldingAccountOptionsView.render({ $: app.$, html: app.html, accounts, selectedId, validationMessage });
      return accounts;
    }
    function resolveHoldingDialogAccountSelection(record) {
      const allAccounts = holdingEligibleAccounts('모두');
      const linked = allAccounts.find(a => a.id === record?.account_id);
      const owner = record ? (linked?.owner || record.owner || '모두') : app.currentOwner;
      const legacy = record && !record.account_id ? allAccounts.filter(a =>
        a.broker === record.broker && a.name === record.account_name && (a.owner || '모두') === owner) : [];
      const selectedId = record?.account_id || (legacy.length === 1 ? legacy[0].id : '');
      return { linked, owner, selectedId };
    }
    return {holdingEligibleAccounts,fillHoldingAccountOptions,resolveHoldingDialogAccountSelection};
  }
  window.WealthHoldingAccountModel=Object.freeze({create});
})();
