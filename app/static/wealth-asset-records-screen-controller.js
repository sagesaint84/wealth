(() => {
  'use strict';

  function create({ document, $, stockRecordsView, renderTaxAccountHoldings }) {
    function enterTaxMode() {
      $("#recordsPanel")?.classList.add("is-tax-view");
      const sideSummary = document.querySelector(".record-side-summary");
      if (sideSummary) sideSummary.style.display = "none";
    }

    function updateTaxToolbar(groupCount, filterBadgeName) {
      const count = $("#recordCount");
      if (count) count.textContent = `${groupCount}개 종목 (${filterBadgeName})`;
      const snapshot = $("#snapshotButton");
      if (snapshot) snapshot.style.display = "none";
      const add = $("#addRecordButton");
      if (add) add.style.display = "none";
      const periods = $("#recordPeriodTabs");
      if (periods) periods.style.opacity = "0.4";
    }

    function applyMode(taxView) {
      const recordsEyebrow = document.getElementById('recordsEyebrow');
      const recordsHeading = document.getElementById('recordsHeadingText');
      if (recordsEyebrow) recordsEyebrow.textContent = taxView ? 'TAX-ADVANTAGED ACCOUNTS' : 'STOCK RECORDS';
      if (recordsHeading) recordsHeading.textContent = taxView ? '절세계좌' : '주식기록';

      if (taxView) {
        if ($("#recordPeriodTabs")) $("#recordPeriodTabs").style.display = "none";
        if ($("#recordCount")) $("#recordCount").style.display = "none";
        return;
      }

      $("#recordsPanel")?.classList.remove("is-tax-view");
      const sideSummary = document.querySelector(".record-side-summary");
      if (sideSummary) sideSummary.style.display = "";
      if ($("#snapshotButton")) $("#snapshotButton").style.display = "";
      if ($("#addRecordButton")) $("#addRecordButton").style.display = "";
      if ($("#recordPeriodTabs")) $("#recordPeriodTabs").style.display = "";
      if ($("#recordPeriodTabs")) $("#recordPeriodTabs").style.opacity = "1";
      if ($("#recordCount")) $("#recordCount").style.display = "";
      const sideSummarySmall = document.querySelector(".record-side-summary small");
      if (sideSummarySmall) sideSummarySmall.textContent = "저장된 날짜별 자산 추이";
    }

    function render(records, currentRecordPeriod, currentRecordView, currentOwner) {
      const taxView = currentRecordView === 'tax_accounts';
      applyMode(taxView);
      if (taxView) {
        renderTaxAccountHoldings(currentOwner);
        return;
      }
      stockRecordsView.render(records, currentRecordPeriod, currentRecordView);
    }

    function openRecordDialog(record, { getNetWorth, getOwner }) {
      const form = $("#assetRecordForm");
      if (!form) return;
      form.reset();
      form.dataset.recordId = record?.id || "";
      $("#assetRecordDialogTitle") && ($("#assetRecordDialogTitle").textContent = record ? "주식기록 수정" : "주식기록 추가");
      form.date.value = record?.date || new Date().toISOString().slice(0, 10);
      form.total_value_krw.value = record?.total_value_krw ?? record?.total_assets_krw ?? "";
      if (form.total_assets_krw) form.total_assets_krw.value = record?.total_assets_krw ?? record?.total_value_krw ?? "";
      if (form.total_debt_krw) form.total_debt_krw.value = record?.total_debt_krw ?? "";
      if (form.net_worth_krw) form.net_worth_krw.value = getNetWorth();
      form.total_cost_krw.value = record?.total_cost_krw ?? "";
      form.profit_krw.value = record?.profit_krw ?? "";
      form.return_rate.value = record?.return_rate ?? "";
      form.day_profit_krw.value = record?.day_profit_krw ?? "";
      form.krw_value_krw.value = record?.krw_value_krw ?? "";
      form.usd_value_krw.value = record?.usd_value_krw ?? "";
      form.holding_count.value = record?.holding_count ?? "";
      form.memo.value = record?.memo ?? "";
      if (form.owner) form.owner.value = getOwner();
      $("#assetRecordDialog")?.showModal();
    }

    return Object.freeze({ render, openRecordDialog, enterTaxMode, updateTaxToolbar });
  }

  window.WealthAssetRecordsScreenController = Object.freeze({ create });
})();
