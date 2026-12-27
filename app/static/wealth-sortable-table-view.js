(() => {
  'use strict';

  function nextSortOrder(nextField, currentField, order) {
    return nextField !== currentField || order === 'asc' ? 'desc' : 'asc';
  }

  // Columns are declared by the view with static field names, labels and styles.
  function createHeadingRenderer(sortAttribute, selectedField, order) {
    return (field, label, { center = false, style = '' } = {}) => {
      const direction = field === selectedField ? (order === 'asc' ? 'sort-asc' : 'sort-desc') : '';
      return `<th class="${center ? 'center ' : ''}sortable-th ${direction}" ${sortAttribute}="${field}"${style ? ` style="${style}"` : ''}>${label} <span class="sort-icon"></span></th>`;
    };
  }

  // The title is existing view markup and the clear ID is a static event hook.
  function detailHeader(title, { clearId, month, hasBucketDetail = false } = {}) {
    const clearLabel = month ? (hasBucketDetail ? '선택 해제' : '전체 보기') : '';
    const button = clearLabel ? `<button type="button" class="button text compact" id="${clearId}" style="font-size:calc(11px * var(--wealth-font-scale,1));margin-left:auto;">✕ ${clearLabel}</button>` : '';
    return `<div class="div-detail-header">${title}${button}</div>`;
  }

  function renderEmptyDetail(container, header, { message = '', trustedHtml } = {}) {
    const empty = window.WealthOperationFeedback.emptyHtml(container.ownerDocument, message, {
      padding: '16px',
      markState: false,
      trustedHtml,
    });
    container.innerHTML = header + empty;
  }

  window.WealthSortableTableView = Object.freeze({ nextSortOrder, createHeadingRenderer, detailHeader, renderEmptyDetail });
})();
