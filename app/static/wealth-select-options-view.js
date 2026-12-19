/* DOM presentation only. Callers own eligible values and selection policy. */
(() => {
  'use strict';

  function replace(select, entries, placeholder, { selectedValue, reuse = false } = {}) {
    const rows = placeholder === undefined ? entries : [{ value: '', label: placeholder }, ...entries];
    if (!reuse || rows.length !== select.options.length || !rows.every(({ value, label, data, options, disabled, defaultSelected }, index) => {
      const option = select.options[index];
      return !options && !data && !disabled && !defaultSelected && option.parentNode === select
        && option.attributes.length === 1 && option.hasAttribute('value')
        && option.value === String(value) && option.textContent === label;
    })) {
      replaceNodes(select, rows);
    }
    if (selectedValue !== undefined && select.value !== String(selectedValue)) select.value = selectedValue;
  }

  function restoreExistingValue(select, value) {
    if (!Array.from(select.options).some(option => option.value === value)) return false;
    select.value = value;
    return true;
  }

  function replaceNodes(select, rows) {
    const document = select.ownerDocument;
    const fragment = document.createDocumentFragment();
    for (const entry of rows) {
      if (entry.options) {
        const group = document.createElement('optgroup');
        group.label = entry.label;
        for (const child of entry.options) group.append(createOption(document, child));
        fragment.append(group);
      } else {
        fragment.append(createOption(document, entry));
      }
    }
    select.replaceChildren(fragment);
  }

  function createOption(document, { value, label, data, disabled, defaultSelected }) {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = label;
    if (disabled) option.disabled = true;
    if (defaultSelected) option.defaultSelected = true;
    if (data) {
      for (const [key, value] of Object.entries(data)) {
        option.dataset[key] = value ?? '';
      }
    }
    return option;
  }

  function insertBefore(select, entry, before) {
    select.insertBefore(createOption(select.ownerDocument, entry), before);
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

  function renderStockScope(accountSelect, marketSelect, accounts) {
    const account = accountSelect.value, market = marketSelect.value;
    replace(accountSelect, accounts.map(a => ({value:a.id, label:a.label || a.name})), '전체 계좌', {reuse:true});
    restoreExistingValue(accountSelect, account);
    replace(marketSelect, [{value:'kr',label:'국내'},{value:'us',label:'해외'}], '국내·해외', {reuse:true});
    restoreExistingValue(marketSelect, market);
  }

  window.WealthSelectOptionsView = Object.freeze({ replace, restoreExistingValue, insertBefore, renderYears, renderRecordAccounts, renderAccountNames,
    renderStockScope });
})();
