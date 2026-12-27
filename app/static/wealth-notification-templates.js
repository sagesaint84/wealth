(() => {
  'use strict';
  function create(container) {
    let catalog = {};
    const rows = new Map();
    function render(nextCatalog, saved = {}) {
      catalog = nextCatalog || {};
      rows.clear();
      if (!container) return;
      container.replaceChildren();
      for (const [key, entry] of Object.entries(catalog)) {
        const section = document.createElement('details');
        section.className = 'settings-management';
        const summary = document.createElement('summary');
        summary.textContent = entry.label;
        const state = document.createElement('span');
        state.className = 'notification-template-state';
        summary.append(' · ', state);
        const savedValue = saved[key] || entry.template;
        const label = document.createElement('label');
        label.textContent = '발송 문구';
        const input = document.createElement('textarea');
        input.rows = 5;
        input.maxLength = 2000;
        input.value = saved[key] || entry.template;
        label.append(input);
        const fields = document.createElement('p');
        fields.className = 'settings-help';
        fields.textContent = '자동 치환 항목 · ' + Object.keys(entry.samples).map(name => '{' + name + '}').join('  ');
        const previewLabel = document.createElement('strong');
        previewLabel.textContent = '예시 미리보기';
        const preview = document.createElement('pre');
        preview.className = 'notification-template-preview';
        const reset = document.createElement('button');
        reset.type = 'button';
        reset.className = 'button secondary compact';
        reset.textContent = '기본 문구 복원';
        const update = () => {
          state.textContent = input.value !== savedValue ? '변경 중' : saved[key] ? '사용자 문구 저장됨' : '기본 문구';
          const values = entry.samples;
          preview.textContent = input.value.replace(/\{([a-z_]+)\}/g, (match, name) => values[name] ?? match);
        };
        input.addEventListener('input', update);
        reset.addEventListener('click', () => { input.value = entry.template; update(); });
        section.append(summary, label, fields, previewLabel, preview, reset);
        container.append(section);
        rows.set(key, input);
        update();
      }
    }
    function values() {
      return Object.fromEntries([...rows].map(([key, input]) => [
        key, input.value === catalog[key].template ? '' : input.value
      ]));
    }
    return {render, values, reset: () => render({}, {})};
  }
  window.WealthNotificationTemplates = {create};
})();
