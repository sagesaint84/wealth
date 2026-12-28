(() => {
  'use strict';
  function create({app, getYear, getActual, loadDividends, dividendRecordTaxInputs,
    readIncomeRecordFields, resolveIncomeRecordStock, captureIncomeRecordScroll}) {
    const recordSave = window.WealthIncomeRecordSave.create(app);
    async function refreshAfterDividendWrite(year = getYear()) {
      const owner = app.currentOwner;
      await window.loadActualDividends(owner, year);
      if (owner !== app.currentOwner) return;
      await app.updateOverviewCardsAllTime(owner);
      if (owner === app.currentOwner) await loadDividends(owner);
    }
    async function saveActualDividendRecord() {
      if (recordSave.pending) return;
      const form = document.getElementById("dividendRecordForm");
      if (!form) return;
      const rId = form.dataset.recordId;
      const fields = readIncomeRecordFields(form);
      const {dateVal, ownerVal, brokerVal, accountNameVal, nameVal, fxVal, memoVal} = fields;
      let {codeVal, currVal} = fields;
      const amtInput = form.querySelector("[name='amount']");
      const amtVal = Number(amtInput?.value || 0);
      let amtKrwVal = Number(form.querySelector("[name='amount_krw']")?.value || 0);
      if (!amtKrwVal && amtVal) {
        amtKrwVal = currVal === "USD" ? Math.round(amtVal * fxVal) : Math.round(amtVal);
      }

      const identityError = window.WealthDividendRecordFields.identityError(fields);
      if (identityError) { app.toast(identityError, true); return; }
      if (!codeVal && nameVal) {
        const applyStock = await resolveIncomeRecordStock(form, rId, nameVal, currVal);
        const stock = applyStock();
        if (!stock) return;
        ({codeVal, currVal} = stock);
      }
      const amountError = window.WealthDividendRecordFields.amountError(amtVal, amtInput?.value);
      if (amountError) { app.toast(amountError, true); return; }

      const payload = {
        date: dateVal,
        owner: ownerVal,
        broker: brokerVal,
        account_name: accountNameVal,
        code: codeVal,
        name: nameVal || codeVal,
        currency: currVal,
        amount: amtVal,
        fx_rate: fxVal,
        amount_krw: amtKrwVal,
        memo: memoVal,
      };

      Object.assign(payload, dividendRecordTaxInputs(form));

      // A second submit can reach this point after its own stock lookup.
      const restoreScroll = captureIncomeRecordScroll("#dividendMonthlyDetail .div-detail-grid, #dividendMonthlyDetail .detail-table-wrap");

      await recordSave.save({endpoint:'/api/actual-dividends', id:rId, payload, dialogId:'dividendRecordDialog',
        successMessage:'배당금이 저장되었습니다.', refresh:() => refreshAfterDividendWrite(), restoreScroll});
    }

    async function deleteDividend(delActualDivBtn) {
      const rId = delActualDivBtn.dataset.id;
      const rec = (window.WealthUnifiedTimeseries?.getDetail('dividend')?.items || getActual()?.records || []).find(r => r.id === rId && r.income_kind !== 'interest');
      const label = rec ? `${rec.date} ${rec.name} (${app.money(rec.amount_krw)})` : '배당 기록';
      let restoreScroll;
      await window.WealthOperationFeedback.confirmAndDelete(app, {
        confirmMessage: `'${label}' 배당 내역을 삭제할까요?`,
        request: () => {
          restoreScroll = captureIncomeRecordScroll("#dividendMonthlyDetail .div-detail-grid, #dividendMonthlyDetail .detail-table-wrap");
          return app.api(`/api/actual-dividends/${rId}`, { method: 'DELETE' });
        },
        successMessage: res => res.message || '삭제되었습니다.',
        reloadDashboard: false,
        errorFallback: null,
        afterSuccess: async () => {
          await refreshAfterDividendWrite();
          restoreScroll();
        },
      });
    }

    return Object.freeze({saveActualDividendRecord, deleteDividend, refreshAfterDividendWrite});
  }
  window.WealthDividendRecordMutations = Object.freeze({create});
})();
