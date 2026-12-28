(() => {
  'use strict';
  function read(form, {currVal, fxVal}) {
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

    return {pnlInputStr, pnlVal, pnlKrwVal, assetTypeVal, isIpoVal, isRealEstate, purchVal, sellVal, expVal};
  }
  window.WealthRealizedPnlAmounts = Object.freeze({read});
})();
