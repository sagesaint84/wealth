(() => {
  'use strict';
  function build({dateVal, ownerVal, brokerVal, accountNameVal, codeVal, nameVal, assetTypeVal,
    currVal, pnlVal, fxVal, pnlKrwVal, isIpoVal, memoVal, isRealEstate, purchVal, sellVal, expVal}) {
      const payload = {
        date: dateVal,
        owner: ownerVal,
        broker: isRealEstate ? "부동산" : brokerVal,
        account_name: isRealEstate ? "부동산 자산" : accountNameVal,
        code: codeVal,
        name: nameVal || codeVal,
        asset_type: assetTypeVal,
        currency: currVal,
        pnl: pnlVal,
        fx_rate: fxVal,
        fx_pnl_krw: 0,
        pnl_krw: pnlKrwVal,
        is_ipo: isIpoVal,
        memo: memoVal,
      };

      if (isRealEstate) {
        payload.purchase_price = purchVal;
        payload.sell_price = sellVal;
        payload.expenses = expVal;
        payload.real_estate_name = nameVal;
      }

      return payload;
  }
  window.WealthRealizedPnlPayload = {build};
})();
