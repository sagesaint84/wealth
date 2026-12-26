(() => {
  'use strict';
  let sequence = 0, active = null, pinned = null;
  const escape = value => String(value).replace(/[&<>"']/g, c =>
    ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function markup(text, id = '') {
    const key = id || 'wealthUiHelp' + (++sequence);
    return '<span class="wealth-ui-help"><button type="button" class="wealth-ui-help-button" data-ui-help ' +
      'aria-label="설명 보기" aria-describedby="' + escape(key) + '" aria-expanded="false">ⓘ</button>' +
      '<span class="wealth-ui-help-tip" role="tooltip" id="' + escape(key) + '" hidden>' + escape(text) + '</span></span>';
  }
  function hide() {
    if (!active) return;
    const tip = document.getElementById(active.getAttribute('aria-describedby'));
    if (tip) tip.hidden = true;
    active.setAttribute('aria-expanded','false');
    active = null;
  }
  function show(button) {
    if (active !== button) hide();
    const tip = document.getElementById(button.getAttribute('aria-describedby'));
    if (!tip) return;
    active = button;
    tip.hidden = false;
    button.setAttribute('aria-expanded','true');
    const anchor = button.getBoundingClientRect(), box = tip.getBoundingClientRect();
    tip.style.left = Math.max(8, Math.min(anchor.left, window.innerWidth - box.width - 8)) + 'px';
    tip.style.top = (anchor.bottom + box.height + 12 <= window.innerHeight
      ? anchor.bottom + 6 : Math.max(8, anchor.top - box.height - 6)) + 'px';
  }
  const find = target => target instanceof Element ? target.closest('[data-ui-help]') : null;
  document.addEventListener('pointerover', event => {
    const button = find(event.target);
    if (button && event.pointerType !== 'touch') { if (pinned !== button) pinned = null; show(button); }
  });
  document.addEventListener('pointerout', event => {
    const button = find(event.target);
    const tip = event.target instanceof Element ? event.target.closest('.wealth-ui-help-tip') : null;
    const owner = active && document.getElementById(active.getAttribute('aria-describedby'));
    if (tip === owner && owner && !owner.contains(event.relatedTarget) &&
        !active.contains(event.relatedTarget) && active !== pinned && document.activeElement !== active) hide();
    if (button && button === active && button !== pinned && document.activeElement !== button &&
        !button.contains(event.relatedTarget) && !owner?.contains(event.relatedTarget)) hide();
  });
  document.addEventListener('focusin', event => {
    const button = find(event.target);
    if (button) show(button);
  });
  document.addEventListener('focusout', event => {
    const button = find(event.target);
    if (button && button === active && button !== pinned) hide();
  });
  document.addEventListener('click', event => {
    const button = find(event.target);
    if (!button) { pinned = null; hide(); return; }
    if (pinned === button) { pinned = null; hide(); }
    else { pinned = button; show(button); }
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') { pinned = null; hide(); }
  });
  window.addEventListener('resize', () => { pinned = null; hide(); });
  document.addEventListener('scroll', () => { pinned = null; hide(); }, true);
  function mount() {
    document.querySelectorAll('[data-ui-help-text]').forEach(node => {
      const template = document.createElement('template');
      template.innerHTML = markup(node.dataset.uiHelpText);
      node.replaceWith(template.content);
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, {once:true});
  else mount();
  window.WealthUiHelp = Object.freeze({markup});
})();
