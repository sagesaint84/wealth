/* DOM presentation only. Callers own eligible values and selection policy. */
(() => {
  'use strict';

  function replace(select, entries, placeholder, { selectedValue, reuse = false } = {}) {
    const rows = placeholder === undefined ? entries : [{ value: '', label: placeholder }, ...entries];
    if (!reuse || rows.length !== select.options.length || !rows.every(({ value, label, data }, index) => {
      const option = select.options[index];
      return !data && option.attributes.length === 1 && option.hasAttribute('value')
        && option.value === String(value) && option.textContent === label;
    })) {
      replaceNodes(select, rows);
    }
    if (selectedValue !== undefined && select.value !== String(selectedValue)) select.value = selectedValue;
  }

  function replaceNodes(select, rows) {
    const document = select.ownerDocument;
    const fragment = document.createDocumentFragment();
    for (const { value, label, data } of rows) {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = label;
      if (data) {
        for (const [key, value] of Object.entries(data)) {
          option.dataset[key] = value ?? '';
        }
      }
      fragment.append(option);
    }
    select.replaceChildren(fragment);
  }

  function renderYears(select, years, { includeAll = false, ...options } = {}) {
    const entries = years.map(year => ({ value: year, label: `${year}년` }));
    if (includeAll) entries.push({ value: 'all', label: '전체 기간' });
    replace(select, entries, undefined, options);
  }

  function renderRecordAccounts(select, accounts) {
    const entries = accounts.map(({ id, broker, name, owner }) => ({
      value: id ?? '',
      label: `
          [${broker ?? ''}] ${name ?? ''} (${owner || '모두'})
        `,
      data: { broker, name, owner: owner || '모두' },
    }));
    replace(select, entries, '-- 직접 입력 또는 등록된 계좌 선택 --');
  }

  function renderAccountNames(datalist, accounts) {
    const names = [...new Set(accounts.map(account => account.name).filter(Boolean))];
    replace(datalist, names.map(value => ({ value, label: '' })));
  }

  window.WealthSelectOptionsView = Object.freeze({ replace, renderYears, renderRecordAccounts, renderAccountNames });
})();
