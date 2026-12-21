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


    function togglePnlAssetTypeFields() {
      const form = document.getElementById("pnlRecordForm");
      if (!form) return;
      const assetType = document.getElementById("pnlAssetTypeSelect")?.value || "stock";
      const isIpo = (assetType === "ipo");

      const brokerWrap = document.getElementById("pnlBrokerWrap");
      const acctNameWrap = document.getElementById("pnlAccountNameWrap");
      const codeWrap = document.getElementById("pnlCodeWrap");
      const acctSelWrap = document.getElementById("pnlAccountSelectWrap");
      const ipoWrap = document.getElementById("pnlIpoWrap");
      const currWrap = document.getElementById("pnlCurrencyWrap");
      const nameLabel = document.getElementById("pnlNameLabelText");

      if (brokerWrap) brokerWrap.style.display = "block";
      if (acctNameWrap) acctNameWrap.style.display = "block";
      if (codeWrap) codeWrap.style.display = "block";
      if (acctSelWrap) acctSelWrap.style.display = "block";
      if (currWrap) currWrap.style.display = "block";
      if (ipoWrap) ipoWrap.style.display = isIpo ? "none" : "block";
      if (nameLabel) nameLabel.textContent = isIpo ? "공모주 종목명" : "종목명";

      const nameInput = form.querySelector("[name='name']");
      const codeInput = form.querySelector("[name='code']");
      if (nameInput) {
        nameInput.placeholder = isIpo ? "예: 아이엠바이오로직스, 한패스, 리센스메디컬 (종목명 입력 시 자동 검색)" : "예: 삼성전자, 현대차, NVDA";
      }
      if (codeInput) {
        codeInput.placeholder = isIpo ? "예: 394420 (공모주명 입력 시 자동 완성)" : "예: 005930 (종목명 입력 시 자동 완성)";
      }

      const isIpoEl = form.querySelector("[name='is_ipo']");
      if (isIpoEl) isIpoEl.value = isIpo ? "true" : "false";
    }


    return {calcPnlReProfit,onSelectPnlRealEstate,togglePnlAssetTypeFields};
  }
  window.WealthPnlAssetForm=Object.freeze({create});
})();
