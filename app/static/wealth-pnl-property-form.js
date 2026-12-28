(() => {
  'use strict';
  function create(app) {
    function calcPnlReProfit() {
      const form = document.getElementById("pnlRecordForm");
      if (!form) return;
      const purch = Number(form.re_purchase_price?.value || 0);
      const sell = Number(form.re_sell_price?.value || 0);
      const exp = Number(form.re_expenses?.value || 0);
      const pnl = sell - purch - exp;

      const pnlInput = form.pnl;
      const pnlKrwInput = form.pnl_krw;
      if (pnlInput && (sell > 0 || purch > 0)) pnlInput.value = pnl;
      if (pnlKrwInput && (sell > 0 || purch > 0)) pnlKrwInput.value = pnl;

      const formulaEl = document.getElementById("pnlReCalcFormula");
      if (formulaEl) {
        formulaEl.textContent = `양도가 ₩${app.number(sell, 0)} - 취득가 ₩${app.number(purch, 0)} - 필요경비 ₩${app.number(exp, 0)} = ₩${app.number(pnl, 0)}`;
      }
    }


    function onSelectPnlRealEstate() {
      const form = document.getElementById("pnlRecordForm");
      const sel = document.getElementById("pnlRealEstateSelect");
      if (!form || !sel) return;
      const reId = sel.value;
      if (!reId) return;

      const list = app.realEstateFeature.rawRealEstates || app.rawDashboard?.real_estates || [];
      const target = list.find(r => r.id === reId);
      if (!target) return;

      if (form.name) form.name.value = target.name || "";
      if (form.owner && target.owner) form.owner.value = target.owner;
      const purchPrice = Number(target.purchase_price || target.acquisition_price || target.current_price || 0);
      if (form.re_purchase_price) {
        form.re_purchase_price.value = purchPrice;
        if (typeof app.updateKoreanCurrencyHint === 'function') app.updateKoreanCurrencyHint(form.re_purchase_price);
      }
      calcPnlReProfit();
    }


    return Object.freeze({calcPnlReProfit, onSelectPnlRealEstate});
  }
  window.WealthPnlPropertyForm = Object.freeze({create});
})();
