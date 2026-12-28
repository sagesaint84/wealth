(() => {
  'use strict';
  function describeFilter(filter, accountCount, account) {
    switch (filter) {
      case 'isa':
        return {
          filterTitle: '🔄 중개형 ISA 보유종목',
          filterSubtitle: `중개형 ISA 계좌 (${accountCount}개 계좌)`,
          filterBadgeName: 'ISA',
          cashAccountLabel: `ISA (${accountCount}개 계좌)`,
        };
      case 'irp':
        return {
          filterTitle: '🛡️ 개인형 IRP 보유종목',
          filterSubtitle: `개인형 IRP 계좌 (${accountCount}개 계좌)`,
          filterBadgeName: 'IRP',
          cashAccountLabel: `IRP (${accountCount}개 계좌)`,
        };
      case 'pension_savings':
        return {
          filterTitle: '💎 연금저축 보유종목',
          filterSubtitle: `연금저축 계좌 (${accountCount}개 계좌)`,
          filterBadgeName: '연금저축',
          cashAccountLabel: `연금저축 (${accountCount}개 계좌)`,
        };
      default:
        if (account) {
          return {
            filterTitle: `📁 ${account.name} 보유종목`,
            filterSubtitle: `${account.broker || ''} [${account.owner || '모두'}]`,
            filterBadgeName: account.name,
            cashAccountLabel: `${account.broker || ''} ${account.name}`,
          };
        }
        return {
          filterTitle: '🌿 절세계좌 전체 보유종목',
          filterSubtitle: 'IRP · 연금저축 · 중개형 ISA 전체 합산',
          filterBadgeName: '전체',
          cashAccountLabel: '절세계좌 합산',
        };
    }
  }

  function describeHoldingAccount(detail, account, owner) {
    const accountOwner = detail.owner || account.owner || '';
    return {
      broker: account.broker || detail.broker || '',
      accountName: account.name || detail.account_name || '절세계좌',
      ownerLabel: (owner === '모두' && accountOwner) ? ` [${accountOwner}]` : '',
      quantity: detail.quantity,
      id: detail.id,
    };
  }
  window.WealthTaxAccountDescriptions = Object.freeze({describeFilter, describeHoldingAccount});
})();
