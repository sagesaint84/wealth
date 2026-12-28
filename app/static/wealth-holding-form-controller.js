(() => {
  'use strict';

  function buildPayload(fields, sectorChanged) {
    const payload = {...fields};
    if (sectorChanged !== 'true') delete payload.sector;
    if (!payload.owner) payload.owner = '모두';
    ['quantity', 'avg_price', 'current_price'].forEach(key => { payload[key] = Number(payload[key] || 0); });
    return payload;
  }

  function create({app, fillHoldingAccountOptions}) {
    function bindAccountFields() {
      // 보유종목 추가/수정 팝업 내 등록된 계좌 선택 시 자동 채움
      app.$("#holdingAccountSelect")?.addEventListener("change", (e) => {
        const sel = e.target;
        const form = app.$("#holdingForm");
        if (!form || !sel) return;
        sel.setCustomValidity('');
        const opt = sel.selectedOptions[0];
        if (opt && opt.value) {
          if (opt.dataset.broker) form.broker.value = opt.dataset.broker;
          if (opt.dataset.name) form.account_name.value = opt.dataset.name;
          if (opt.dataset.owner && form.owner) form.owner.value = opt.dataset.owner;
        }
      });

      // Editing a linked identity explicitly switches to manual mode. The server
      // also checks the selected ID against broker/name/owner before any write.
      ['broker', 'account_name'].forEach(name => {
        document.querySelector(`#holdingForm [name="${name}"]`)?.addEventListener('input', () => {
          const select = app.$('#holdingAccountSelect');
          if (select) { select.value = ''; select.setCustomValidity(''); }
        });
      });
      document.querySelector('#holdingForm [name="owner"]')?.addEventListener('change', (event) => {
        const selectedId = app.$('#holdingAccountSelect')?.value;
        fillHoldingAccountOptions(event.target.value || '모두');
        if (selectedId) app.$('#holdingAccountSelect')?.setCustomValidity('소유자에 맞는 등록 계좌를 다시 선택하거나 증권사·계좌명을 직접 입력하세요.');
      });
    }

    function bindForms() {
      app.$("#holdingForm")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        if (!form.reportValidity()) return;
        form._stockInvalidateSearch?.();
        const dialog = form.closest('dialog');
        const recordId = form.dataset.recordId;
        const originalFields = Object.fromEntries(new FormData(form));
        const payload = buildPayload(originalFields, form.dataset.sectorChanged);
        const isCurrent = () => form.isConnected && form.dataset.recordId === recordId &&
          (!dialog || dialog.open) && JSON.stringify(Object.fromEntries(new FormData(form))) === JSON.stringify(originalFields);

        // 종목코드가 없고 종목명만 있는 경우 자동 검색 보정
        if (!payload.code && payload.name) {
          try {
            const searchRes = await window.WealthStockAutocomplete.lookupConfirmed(app.api, payload.name);
            if (!isCurrent()) return;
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
            if (isCurrent()) app.toast('종목 조회에 실패했습니다. 종목코드를 직접 입력해 주세요.', true);
            return;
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
      });

      app.$("#importForm")?.addEventListener("submit", async (e) => {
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
      });
    }


    return Object.freeze({bindAccountFields, bindForms});
  }

  window.WealthHoldingFormController = Object.freeze({create, buildPayload});
})();
