/* DOM presentation only. Callers own eligible values and selection policy. */
(() => {
  'use strict';

  function replace(select, entries, placeholder) {
    const document = select.ownerDocument;
    const fragment = document.createDocumentFragment();
    for (const { value, label, data } of [{ value: '', label: placeholder }, ...entries]) {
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

  window.WealthSelectOptionsView = Object.freeze({ replace });
})();
