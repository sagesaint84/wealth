(() => {
  'use strict';
  function create(app, buildPayload) {
    const saveGuard = window.WealthOperationFeedback.createSaveGuard(app);
    const importGuard = window.WealthOperationFeedback.createSaveGuard(app);
    const boundForms = new WeakSet();
    function bindOnce(selector, handler) {
      const form = app.$(selector);
      if (!form || boundForms.has(form)) return;
      boundForms.add(form);
      form.addEventListener('submit', handler);
    }
    function guarded(guard, handler) {
      return async event => {
        event.preventDefault();
        if (!guard.tryStart()) return;
        try { await handler(event); } finally { guard.finish(); }
      };
    }
    function bindForms() {
      bindOnce("#holdingForm", guarded(saveGuard, async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        if (!form.reportValidity()) return;
        form._stockInvalidateSearch?.();
        const recordId = form.dataset.recordId;
        const originalFields = Object.fromEntries(new FormData(form));
        const payload = buildPayload(originalFields, form.dataset.sectorChanged);
        // 종목코드가 없고 종목명만 있는 경우 자동 검색 보정
        if (!payload.code && payload.name) {
          const scope = window.WealthFormReadScope.create(form, {
            recordId, capture: form => JSON.stringify(Object.fromEntries(new FormData(form))),
            matches: (form, snapshot) => JSON.stringify(Object.fromEntries(new FormData(form))) === snapshot,
          });
          try {
            const searchRes = await window.WealthStockAutocomplete.lookupConfirmed(app.api, payload.name);
            if (!scope.isCurrent()) return;
            if (!searchRes) {
              app.toast('종목을 검색 결과에서 선택하거나 종목코드를 입력해 주세요.', true);
              return;
            }
            payload.code = searchRes.code;
            if (form.code) form.code.value = searchRes.code;
            if (searchRes.currency && (!payload.currency || payload.currency === "KRW") && searchRes.currency === "USD") {
              payload.currency = searchRes.currency;
              if (form.currency) form.currency.value = searchRes.currency;
            }
          } catch (err) {
            if (scope.isCurrent()) app.toast('종목 조회에 실패했습니다. 종목코드를 직접 입력해 주세요.', true);
            return;
          } finally {
            scope.dispose();
          }
        }

        try {
          const id = form.dataset.recordId;
          const result = await app.api(id ? `/api/holdings/${id}` : "/api/holdings", {
            method: id ? "PUT" : "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
          });
          form.closest("dialog")?.close();
          app.toast(result.message);
          await app.loadDashboard();
        } catch (error) {
          app.toast(error.message, true);
        }
      }));

      bindOnce("#importForm", guarded(importGuard, async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const file = app.$("#importFile")?.files[0];
        if (!file) return;
        const formData = new FormData();
        formData.append("file", file);
        try {
          const result = await app.api(`/api/import?broker=${encodeURIComponent(app.$("#importBroker")?.value || "기타 증권사")}`, {
            method: "POST",
            body: formData
          });
          form.closest("dialog")?.close();
          app.toast(result.message);
          await app.loadDashboard();
        } catch (error) {
          app.toast(error.message, true);
        }
      }));
    }


    return Object.freeze({bindForms});
  }
  window.WealthHoldingRecordActions = Object.freeze({create});
})();
