(() => {
  'use strict';

  // Columns are declared by the view with static field names, labels and styles.
  function createHeadingRenderer(sortAttribute, selectedField, order) {
    return (field, label, { center = false, style = '' } = {}) => {
      const direction = field === selectedField ? (order === 'asc' ? 'sort-asc' : 'sort-desc') : '';
      return `<th class="${center ? 'center ' : ''}sortable-th ${direction}" ${sortAttribute}="${field}"${style ? ` style="${style}"` : ''}>${label} <span class="sort-icon"></span></th>`;
    };
  }

  window.WealthSortableTableView = Object.freeze({ createHeadingRenderer });
})();
