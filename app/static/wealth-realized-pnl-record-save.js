(() => {
  'use strict';
  function create({app, readIncomeRecordFields, resolveIncomeRecordStock, captureIncomeRecordScroll, reload}) {
    // 실현손익 단건 등록 폼 이벤트
    const recordSave = window.WealthIncomeRecordSave.create(app);
    async function saveRealizedPnlRecord() {
      if (recordSave.pending) return;
      const form = document.getElementById("pnlRecordForm");
      if (!form) return;
      const rId = form.dataset.recordId;
      const fields = readIncomeRecordFields(form);
      const {dateVal, ownerVal, brokerVal, accountNameVal, nameVal, fxVal, memoVal} = fields;
      let {codeVal, currVal} = fields;
      const {pnlInputStr, pnlVal, pnlKrwVal, assetTypeVal, isIpoVal, isRealEstate, purchVal, sellVal, expVal} =
        window.WealthRealizedPnlAmounts.read(form, fields);

      const identityError = window.WealthIncomeRecordSave.identityError(fields, {
        dateMessage:'매도일을 선택해 주세요.', requireName:isRealEstate, nameMessage:'부동산 명칭을 입력해 주세요.',
      });
      if (identityError) { app.toast(identityError, true); return; }
      if (isRealEstate) {
        codeVal = "REAL_ESTATE";
        currVal = "KRW";
      } else {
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

      await recordSave.save({endpoint:'/api/realized-pnl', id:rId, payload, dialogId:'pnlRecordDialog',
        successMessage:'매도 실현손익이 저장되었습니다.', restoreScroll, refresh:async () => {
          await app.loadDashboard();
          await reload();
          app.renderRealEstateWithOwner(app.currentOwner);
          await app.updateOverviewCardsAllTime(app.currentOwner);
        }});
    }

    return Object.freeze({saveRealizedPnlRecord});
  }
  window.WealthRealizedPnlRecordSave = Object.freeze({create});
})();
