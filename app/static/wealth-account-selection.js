(() => {
  'use strict';
  function applyAccountSelection(select, form) {
    const option = select?.selectedOptions?.[0];
    if (!form || !option?.value) return;
    for (const [name, key] of [['broker','broker'], ['account_name','name'], ['owner','owner']]) {
      const input = form.querySelector(`[name='${name}']`);
      if (input && option.dataset[key]) input.value = option.dataset[key];
    }
  }
  window.WealthAccountSelection = Object.freeze({applyAccountSelection});
})();
