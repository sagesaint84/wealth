/* Ledger-specific labels and metadata; shared select renderer owns DOM options. */
(() => {
  'use strict';
  function create({document,number}) {
    function populateLedgerAccountOptions(selectedAccountId = '', filterOwner = '모두', { rawDashboard, dashboard, rawBankAccounts, rawSavingsAccounts }) {
      const accSelect = document.getElementById("ledgerTxAccountSelect");
      const cardLinkedSelect = document.getElementById("ledgerCardLinkedAccountSelect");

      const src = rawDashboard || dashboard || {};
      const banks = src.bank_accounts || rawBankAccounts || [];
      const savings = src.savings_accounts || rawSavingsAccounts || [];
      const securities = src.accounts || [];

      const filterFn = arr => window.WealthDashboardAccountScope.selectOwnedAccounts(arr, filterOwner || '모두', {includeUnassigned:true});

      const filteredBanks = filterFn(banks);
      const filteredSavings = filterFn(savings);
      const filteredSecurities = filterFn(securities);

      const groups = [];

      if (filteredBanks.length > 0) {
        const balance = b => Number(b.balance) || 0;
        const options = window.WealthBankAccountOptions.entries(filteredBanks, {
          nameFor: b => `${b.bank_name || '은행'} ${b.account_name || b.alias || '자유통장'}`.trim(),
          ownerFor: b => b.owner && b.owner !== '모두' ? ` (${b.owner})` : '',
          suffixFor: b => ` (잔액 ₩${number(balance(b), 0)})`,
          dataFor: (b,name) => ({balance:balance(b),name}),
          selectedValue:selectedAccountId
        });
        groups.push({ label: '🏦 은행 자유입출금 통장', options });
      }

      if (filteredSavings.length > 0) {
        const balance = s => Number(s.balance) || Number(s.current_paid_amount) || 0;
        const options = window.WealthBankAccountOptions.entries(filteredSavings, {
          nameFor: s => `${s.bank_name || '은행'} ${s.product_name || '예적금'}`.trim(),
          ownerFor: s => s.owner && s.owner !== '모두' ? ` (${s.owner})` : '',
          suffixFor: s => ` (불입액 ₩${number(balance(s), 0)})`,
          dataFor: (s,name) => ({balance:balance(s),name}),
          selectedValue:selectedAccountId
        });
        groups.push({ label: '💰 예·적금 계좌', options });
      }

      if (filteredSecurities.length > 0) {
        const balance = a => Number(a.cash_krw || a.cash || 0);
        const options = window.WealthBankAccountOptions.entries(filteredSecurities, {
          nameFor: a => `${a.broker || a.name || '증권사'} (${a.account_type || '위탁'})`.trim(),
          ownerFor: a => a.owner && a.owner !== '모두' ? ` (${a.owner})` : '',
          suffixFor: a => ` (예수금 ₩${number(balance(a), 0)})`,
          dataFor: (a,name) => ({balance:balance(a),name}),
          selectedValue:selectedAccountId
        });
        groups.push({ label: '📈 증권사 예수금 계좌', options });
      }

      if (accSelect) {
        window.WealthSelectOptionsView.replace(accSelect, groups, '-- 계좌 연동 안 함 (단순 기록) --');
        if (selectedAccountId) accSelect.value = selectedAccountId;
      }

      // 신용카드 모달 내 출금통장 드롭다운에는 은행 통장 우선 주입
      if (cardLinkedSelect) {
        const options = window.WealthBankAccountOptions.entries(banks, {
          nameFor: b => `${b.bank_name || '은행'} ${b.account_name || b.alias || '통장'}`.trim(),
          ownerFor: b => b.owner && b.owner !== '모두' ? ` (${b.owner})` : '',
          suffixFor: b => ` (잔액 ₩${number(b.balance || 0, 0)})`,
          dataFor: (b,name) => ({name})
        });
        window.WealthSelectOptionsView.replace(cardLinkedSelect, options, '-- 출금 결제계좌 선택 --');
      }
    }

    function populateLedgerCardOptions(selectedCardId = '', filterOwner = '모두', cards) {
      const cardSelect = document.getElementById("ledgerTxCardSelect");
      if (!cardSelect) return;

      const filterCards = window.WealthDashboardAccountScope.selectOwnedAccounts(cards, filterOwner || '모두', {includeUnassigned:true});

      const options = window.WealthLedgerCardsView.selectionEntries(filterCards,selectedCardId,number);
      if (!options.length) {
        options.push({ value: '', label: '(등록된 카드가 없습니다. 카드 관리에서 등록해주세요)', disabled: true });
      }
      window.WealthSelectOptionsView.replace(cardSelect, options, '-- 등록된 신용카드 선택 --');
      if (selectedCardId) cardSelect.value = selectedCardId;
    }

    function populateRecurringAccounts({ rawBankAccounts, dashboard }) {
      const sel = document.getElementById("recAccountSelect");
      if (!sel) return;

      const banks = rawBankAccounts || [];
      const secAccounts = dashboard?.accounts || [];
      const groups = [];

      if (banks.length > 0) {
        const options = window.WealthBankAccountOptions.entries(banks, {
          emptyMissingId:true,
          nameFor: b => `[${b.bank_name || b.name || '은행'}] ${b.product_name || '입출금통장'}`,
          suffixFor: b => ` - 잔액 ₩${number(Number(b.balance) || 0, 0)}`
        });
        groups.push({ label: '🏦 일반 은행 통장', options });
      }

      if (secAccounts.length > 0) {
        const options = window.WealthBankAccountOptions.entries(secAccounts, {
          emptyMissingId:true,
          nameFor: a => `[${a.broker || '증권사'}] ${a.name || '계좌'}`,
          suffixFor: a => ` - 예수금 ₩${number(Number(a.cash_krw || a.cash || 0), 0)}`
        });
        groups.push({ label: '📈 증권사 계좌 (예수금)', options });
      }

      window.WealthSelectOptionsView.replace(sel, groups, '-- 출금 통장 선택 (은행/증권 계좌) --');
    }

    return Object.freeze({populateLedgerAccountOptions,populateLedgerCardOptions,populateRecurringAccounts});
  }
  window.WealthLedgerAccountOptionsView = Object.freeze({create});
})();
