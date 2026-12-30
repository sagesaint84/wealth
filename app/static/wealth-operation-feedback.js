/* Shared toast, busy button, and action feedback. */
(() => {
  'use strict';

  function create({ $ }) {
    let toastTimer;
    function toast(message, isError = false) {
      const element = $("#toast");
      if (!element) return;
      element.textContent = message;
      element.className = `toast show${isError ? " error" : ""}`;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => { element.className = "toast"; }, 3600);
    }

    function busy(button, enabled) {
      if (!button) return;
      button.dataset.label ??= button.textContent;
      button.disabled = enabled;
      if (enabled) button.setAttribute("aria-busy", "true");
      else button.removeAttribute("aria-busy");
      button.textContent = enabled ? "처리 중…" : button.dataset.label;
    }

    async function action(button, request, after, owner, options = {}) {
      const session = window.WealthAuthSession;
      const isCurrent = () => !owner || session.isCurrent(owner);
      if (!isCurrent()) return;
      const resetBusy = () => busy(button, false);
      owner?.signal.addEventListener('abort', resetBusy, {once:true});
      busy(button, true);
      try {
        const result = await request();
        if (!isCurrent()) return;
        if (!options.inlineFeedback) toast(result.message || "반영했습니다.");
        if (after) await after();
      } catch (error) {
        if (isCurrent()) {
          if (options.inlineFeedback) options.onError?.(error);
          else toast(error.message, true);
        }
      } finally {
        owner?.signal.removeEventListener('abort', resetBusy);
        if (isCurrent()) resetBusy();
      }
    }

    return Object.freeze({ toast, busy, action });
  }

  function finishFormSave(app, dialogId, message) {
    app.toast(message);
    app.closeDialog(dialogId);
    return app.loadDashboard();
  }

  function reportFormSaveError(app, error, fallback) {
    app.toast(error.message || fallback, true);
  }

  function requestJson(app, endpoint, method, payload) {
    return app.api(endpoint, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  }

  async function saveJsonForm(app, payload, { endpoint, dialogId, successMessage, errorFallback }) {
    try {
      await requestJson(app, endpoint, "POST", payload);
      await finishFormSave(app, dialogId, successMessage);
    } catch (error) {
      reportFormSaveError(app, error, errorFallback);
    }
  }

  async function confirmAndDelete(app, {
    confirmMessage, request, successMessage, afterSuccess,
    reloadDashboard = true, errorFallback = '삭제 실패', onError,
  }) {
    if (!confirm(confirmMessage)) return;
    try {
      const result = await request();
      app.toast(typeof successMessage === 'function' ? successMessage(result) : successMessage);
      if (reloadDashboard) await app.loadDashboard();
      if (afterSuccess) await afterSuccess();
    } catch (error) {
      if (onError) return onError(error);
      const message = errorFallback === null ? error.message : error.message || errorFallback;
      app.toast(message, true);
    }
  }

  function setButtonPending(button, disabled, label, { ariaBusy } = {}) {
    if (!button) return;
    button.disabled = disabled;
    if (ariaBusy === true) button.setAttribute('aria-busy', 'true');
    if (ariaBusy === false) button.removeAttribute('aria-busy');
    if (label !== undefined) button.textContent = label;
  }

  function renderMessage(element, message, { role, live, className, display, ui } = {}) {
    if (!element) return;
    if (role !== undefined) element.setAttribute('role', role);
    if (live !== undefined) element.setAttribute('aria-live', live);
    if (className !== undefined) element.className = className;
    if (ui !== undefined) element.dataset.ui = ui;
    if (display === 'none') element.style.display = display;
    element.textContent = message;
    if (display !== undefined && display !== 'none') element.style.display = display;
  }

  function installStyleOnce(document, id, cssText) {
    if (document.getElementById(id)) return;
    const style = document.createElement('style');
    style.id = id;
    style.textContent = cssText;
    document.head.append(style);
  }

  function createEmpty(document, message, {
    fullWidth = false, markState = true, padding, paragraphStyle, align,
    tagName = "div", className = "empty", inlineStyle = "",
  } = {}) {
    const empty = document.createElement(tagName);
    if (className) empty.className = className;
    if (markState) empty.dataset.ui = "empty-state";
    const style = (fullWidth ? "grid-column:1/-1;" : "") + (padding ? "padding:" + padding + ";" : "")
      + (align ? "text-align:" + align + ";" : "") + inlineStyle;
    if (style) empty.setAttribute("style", style);
    if (paragraphStyle !== undefined) {
      const paragraph = empty.ownerDocument.createElement("p");
      paragraph.setAttribute("style", paragraphStyle);
      paragraph.textContent = message;
      empty.appendChild(paragraph);
    } else {
      empty.textContent = message;
    }
    return empty;
  }

  function renderEmpty(container, message, options) {
    container.replaceChildren(createEmpty(container.ownerDocument, message, options));
  }

  function emptyHtml(document, message, options) {
    const empty = createEmpty(document, message, options);
    // Only caller-owned static markup belongs here. Plain messages use textContent.
    if (options?.trustedHtml !== undefined) empty.innerHTML = options.trustedHtml;
    return empty.outerHTML;
  }

  function createSaveGuard(app) {
    let pending = false;

    return Object.freeze({
      get pending() { return pending; },
      tryStart(button) {
        if (pending) return false;
        pending = true;
        if (button) app.busy(button, true);
        return true;
      },
      start(button) {
        pending = true;
        if (button) app.busy(button, true);
      },
      finish(button) {
        pending = false;
        if (button) app.busy(button, false);
      },
    });
  }

  window.WealthOperationFeedback = Object.freeze({
    createSaveGuard, create, installStyleOnce, renderMessage, renderEmpty, emptyHtml, setButtonPending,
    finishFormSave, reportFormSaveError, requestJson, saveJsonForm, confirmAndDelete,
  });
})();
