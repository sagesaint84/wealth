(() => {
  "use strict";
  function create({app, shared, getTradeType, reload, assetForm}) {
    const {prepareRecordControls, fetchHistoricalFxRate, readIncomeRecordFields,
      resolveIncomeRecordStock, captureIncomeRecordScroll} = shared;
    const {calcPnlReProfit, togglePnlAssetTypeFields} = assetForm;
    async function openPnlRecordDialog(record = null) {
      const dlg = document.getElementById("pnlRecordDialog");
      const form = document.getElementById("pnlRecordForm");
      if (!dlg || !form) return;

      form.reset();
      form.dataset.recordId = record ? record.id : "";
      app.$("#pnlDialogTitle") && (app.$("#pnlDialogTitle").textContent = record ? "매도 실현손익 수정" : "매도 실현손익 추가");

      const assetTypeEl = document.getElementById("pnlAssetTypeSelect");
      if (assetTypeEl) {
        if (record) {
          assetTypeEl.value = record.asset_type || (record.is_ipo ? "ipo" : "stock");
        } else {
          assetTypeEl.value = (getTradeType() === "ipo") ? "ipo" : "stock";
        }
      }
      togglePnlAssetTypeFields();

      prepareRecordControls(record, {
        selectSelector: "#pnlAccountSelect", datalistSelector: "#pnlAccountDatalist",
        formId: "pnlRecordForm", dateSelector: "#pnlSplitDateWrap", updateFields: updatePnlFormFields,
      });

      const today = new Date().toISOString().slice(0, 10);
      let targetDate = record ? record.date : today;
      if (typeof targetDate === 'string' && /^\d{8}$/.test(targetDate.trim())) {
        const s = targetDate.trim();
        targetDate = `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6)}`;
      }

      const dateEl = form.querySelector("[name='date']");
      const ownerEl = form.querySelector("[name='owner']");
      const brokerEl = form.querySelector("[name='broker']");
      const accEl = form.querySelector("[name='account_name']");
      const codeEl = form.querySelector("[name='code']");
      const nameEl = form.querySelector("[name='name']");
      const currEl = form.querySelector("[name='currency']");
      const pnlEl = form.querySelector("[name='pnl']");
      const fxEl = form.querySelector("[name='fx_rate']");
      const pnlKrwEl = form.querySelector("[name='pnl_krw']");
      const isIpoEl = form.querySelector("[name='is_ipo']");
      const memoEl = form.querySelector("[name='memo']");

      if (dateEl) dateEl.value = targetDate;
      document.getElementById("pnlSplitDateWrap")?._syncFromNative?.();
      if (ownerEl) ownerEl.value = record ? (record.owner || "모두") : (app.currentOwner !== "모두" ? app.currentOwner : "모두");
      if (brokerEl) brokerEl.value = record ? (record.broker || "") : "";
      if (accEl) accEl.value = record ? (record.account_name || "") : "";
      if (codeEl) codeEl.value = record ? record.code : "";
      if (nameEl) nameEl.value = record ? record.name : "";
      if (currEl) currEl.value = record ? record.currency : "KRW";
      if (pnlEl) pnlEl.value = record ? record.pnl : "";
      if (pnlKrwEl) pnlKrwEl.value = record ? record.pnl_krw : "";
      if (isIpoEl) {
        if (record) {
          isIpoEl.value = record.is_ipo ? "true" : "false";
        } else {
          isIpoEl.value = (getTradeType() === "ipo") ? "true" : "false";
        }
      }
      if (memoEl) memoEl.value = record ? (record.memo || "") : "";

      if (record && record.fx_rate) {
        if (fxEl) fxEl.value = record.fx_rate;
      } else {
        const historicalFx = await fetchHistoricalFxRate(targetDate, fxEl);
        if (fxEl && dateEl?.value === targetDate) fxEl.value = historicalFx;
      }

      // 날짜 변경 시 해당 일자의 과거 환율 자동 조회
      if (dateEl && !dateEl.dataset.fxBound) {
        dateEl.dataset.fxBound = "true";
        dateEl.addEventListener("change", async () => {
          if (form.currency.value === "USD") {
            const requestedDate = dateEl.value;
            const rate = await fetchHistoricalFxRate(requestedDate, form.fx_rate);
            if (dateEl.value !== requestedDate || form.currency.value !== "USD") return;
            if (form.fx_rate) form.fx_rate.value = rate;
            updatePnlFormFields();
          }
        });
      }

      updatePnlFormFields();
      calcPnlReProfit();
      dlg.showModal();
    }

    function updatePnlFormFields() {
      const form = document.getElementById("pnlRecordForm");
      if (!form) return;
      const isUsd = form.currency.value === "USD";
      window.WealthIncomeRecordCurrency.toggleFields(isUsd,'pnlFxRateField','pnlAmountKrwField');

      const pnl = Number(form.pnl.value || 0);
      const fx = window.WealthIncomeRecordCurrency.rate(form,app.dashboard);
      form.pnl_krw.value = window.WealthIncomeRecordCurrency.amountKrw(pnl,form.currency.value,fx);
    }

    // 실현손익 단건 등록 폼 이벤트
    const saveGuard = window.WealthOperationFeedback.createSaveGuard(app);
    async function saveRealizedPnlRecord() {
      if (saveGuard.pending) return;
      const form = document.getElementById("pnlRecordForm");
      if (!form) return;
      const rId = form.dataset.recordId;
      const fields = readIncomeRecordFields(form);
      const {dateVal, ownerVal, brokerVal, accountNameVal, nameVal, fxVal, memoVal} = fields;
      let {codeVal, currVal} = fields;
      const pnlInputStr = form.querySelector("[name='pnl']")?.value;
      let pnlVal = Number(pnlInputStr || 0);
      let pnlKrwVal = Number(form.querySelector("[name='pnl_krw']")?.value || 0);
      if (!pnlKrwVal && pnlVal) {
        pnlKrwVal = currVal === "USD" ? Math.round(pnlVal * fxVal) : Math.round(pnlVal);
      }

      let assetTypeVal = form.querySelector("[name='asset_type']")?.value || "stock";
      const isIpoVal = (assetTypeVal === "ipo") || (form.querySelector("[name='is_ipo']")?.value === "true");
      const isRealEstate = (assetTypeVal === "real_estate");

      let purchVal = Number(form.querySelector("[name='re_purchase_price']")?.value || 0);
      let sellVal = Number(form.querySelector("[name='re_sell_price']")?.value || 0);
      let expVal = Number(form.querySelector("[name='re_expenses']")?.value || 0);

      if (isRealEstate && sellVal > 0 && purchVal > 0 && (!pnlVal || pnlVal === 0)) {
        pnlVal = Math.round(sellVal - purchVal - expVal);
        pnlKrwVal = pnlVal;
      }

      if (!dateVal) {
        app.toast("매도일을 선택해 주세요.", true);
        return;
      }
      if (isRealEstate) {
        if (!nameVal) {
          app.toast("부동산 명칭을 입력해 주세요.", true);
          return;
        }
        codeVal = "REAL_ESTATE";
        currVal = "KRW";
      } else {
        if (!nameVal && !codeVal) {
          app.toast("종목명 또는 종목코드를 입력해 주세요.", true);
          return;
        }
        if (!codeVal && nameVal) {
          const applyStock = await resolveIncomeRecordStock(form, rId, nameVal, currVal);
          const stock = applyStock();
          if (!stock) return;
          ({codeVal, currVal} = stock);
        }
      }

      if (pnlInputStr === '' || pnlInputStr == null) {
        app.toast("실현손익을 입력해 주세요.", true);
        return;
      }

      const payload = window.WealthRealizedPnlPayload.build({
        dateVal, ownerVal, brokerVal, accountNameVal, codeVal, nameVal, assetTypeVal,
        currVal, pnlVal, fxVal, pnlKrwVal, isIpoVal, memoVal, isRealEstate, purchVal, sellVal, expVal
      });

      // A second submit can reach this point after its own stock lookup.
      const restoreScroll = captureIncomeRecordScroll("#pnlMonthlyDetail .detail-table-wrap");

      if (!saveGuard.tryStart()) return;
      try {
        const url = rId ? `/api/realized-pnl/${rId}` : "/api/realized-pnl";
        const method = rId ? "PUT" : "POST";
        const res = await window.WealthOperationFeedback.requestJson(app, url, method, payload);
        document.getElementById("pnlRecordDialog")?.close();
        app.toast(res.message || "매도 실현손익이 저장되었습니다.");
        await app.loadDashboard();
        await reload();
        app.renderRealEstateWithOwner(app.currentOwner);
        await app.updateOverviewCardsAllTime(app.currentOwner);

        restoreScroll();
      } catch (err) {
        app.toast(err.message, true);
      } finally {
        saveGuard.finish();
      }
    }

    const boundRecordForms = new WeakSet();
    function bindRecordInputs() {
      const recordForm = document.getElementById('pnlRecordForm');
      if (!recordForm || boundRecordForms.has(recordForm)) return;
      boundRecordForms.add(recordForm);
      document.querySelector("#pnlRecordForm [name='code']")?.addEventListener("input", (e) => {
        const form = document.getElementById("pnlRecordForm");
        if (!form) return;
        const val = e.target.value.trim().toUpperCase();
        const match = (app.dashboard?.holdings || []).find(h => h.code.toUpperCase() === val || h.name === val);
        if (match) {
          const nameEl = form.querySelector("[name='name']");
          const currEl = form.querySelector("[name='currency']");
          if (nameEl) nameEl.value = match.name;
          if (currEl) currEl.value = match.currency || "KRW";
          if (typeof updatePnlFormFields === 'function') updatePnlFormFields();
        }
      });

      document.querySelector("#pnlRecordForm [name='currency']")?.addEventListener("change", () => {
        if (typeof updatePnlFormFields === 'function') updatePnlFormFields();
      });
      document.querySelector("#pnlRecordForm [name='pnl']")?.addEventListener("input", () => {
        if (typeof updatePnlFormFields === 'function') updatePnlFormFields();
      });
      document.querySelector("#pnlRecordForm [name='fx_rate']")?.addEventListener("input", () => {
        if (typeof updatePnlFormFields === 'function') updatePnlFormFields();
      });

    }
    return {openPnlRecordDialog, updatePnlFormFields, saveRealizedPnlRecord, bindRecordInputs};
  }
  window.WealthRealizedPnlFormController = {create};
})();
