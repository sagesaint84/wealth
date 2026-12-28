/* One native dialog per id; consumers own content, pending reads and actions. */
(() => {
  'use strict';
  function create({id, className = 'dialog', labelledBy} = {}) {
    const dialog = document.createElement('dialog');
    if (id !== undefined) dialog.id = id;
    dialog.className = className;
    if (labelledBy) dialog.setAttribute('aria-labelledby', labelledBy);
    return dialog;
  }
  function close(idOrEl, root = document) {
    try {
      const el = typeof idOrEl === 'string' ? root.getElementById(idOrEl) : idOrEl;
      if (!el) return;
      if (typeof el.close === 'function') {
        el.close();
      } else {
        el.removeAttribute('open');
        el.style.display = 'none';
      }
    } catch (err) {
      console.error('[DIALOG] closeDialog error:', err);
    }
  }

  function prepareForm(dialog, form, editId) {
    if (!dialog || !form) return false;
    form.reset();
    form.querySelector("[name='id']").value = editId;
    return true;
  }

  function setTitle(element, title) {
    if (element) element.textContent = title;
  }

  function openForm(dialog, refreshHints) {
    refreshHints(dialog);
    dialog.showModal();
  }

  function confirm({title = '확인', message = '', confirmLabel = '확인', cancelLabel = '취소'} = {}) {
    const dialog = ensure({id: 'wealthConfirmDialog', labelledBy: 'wealthConfirmDialogTitle'});
    if (!dialog.dataset.confirmReady) {
      dialog.classList.add('dialog--compact');
      dialog.innerHTML = '<form method="dialog"><div class="dialog-head"><h2 id="wealthConfirmDialogTitle"></h2></div><p class="dialog-description" id="wealthConfirmDialogMessage"></p><div class="dialog-actions"><button type="submit" value="cancel" class="button secondary" id="wealthConfirmDialogCancel"></button><button type="submit" value="confirm" class="button primary" id="wealthConfirmDialogAccept"></button></div></form>';
      dialog.dataset.confirmReady = 'true';
    }
    dialog.querySelector('#wealthConfirmDialogTitle').textContent = title;
    dialog.querySelector('#wealthConfirmDialogMessage').textContent = message;
    dialog.querySelector('#wealthConfirmDialogCancel').textContent = cancelLabel;
    dialog.querySelector('#wealthConfirmDialogAccept').textContent = confirmLabel;
    return new Promise(resolve => {
      const done = () => resolve(dialog.returnValue === 'confirm');
      dialog.addEventListener('close', done, {once: true});
      dialog.returnValue = '';
      dialog.showModal();
      dialog.querySelector('#wealthConfirmDialogAccept').focus();
    });
  }

  function bindInputChanges(targets, onInput, onChange = onInput) {
    for (const target of Array.isArray(targets) ? targets : [targets]) {
      target?.addEventListener("input", onInput);
      target?.addEventListener("change", onChange);
    }
  }

  function ensure({id, labelledBy, onClose}) {
    let dialog = document.getElementById(id);
    if (!dialog) {
      dialog = create({id, labelledBy});
      document.body.append(dialog);
    }
    if (!dialog.dataset.wealthShell) {
      dialog.dataset.wealthShell = 'ready';
      dialog.addEventListener('close', () => onClose?.());
    }
    return dialog;
  }
  window.WealthDialogShell = Object.freeze({create, close, prepareForm, setTitle, openForm, confirm, bindInputChanges, ensure});
})();
