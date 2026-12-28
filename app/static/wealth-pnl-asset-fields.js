(() => {
  'use strict';
  function create() {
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


    return Object.freeze({togglePnlAssetTypeFields});
  }
  window.WealthPnlAssetFields = Object.freeze({create});
})();
