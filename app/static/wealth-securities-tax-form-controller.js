(() => {
  "use strict";

  function create(app, { getSecuritiesDialog }) {
    function renderAccountYearlyFormRows(form = document.getElementById("accountEditForm")) {
      const container = form?.querySelector("#accountYearlyList");
      if (!container) return;

      const accType = form.querySelector(".account-type-select")?.value || "pension_savings";
      const defaultIncomeLvl = form.querySelector(".pension-income-level")?.value || "low";
      const accountCurrentYearlyList = getSecuritiesDialog().getYearlyEntries();
      const { rows, cumulativeSaved, cumulativeDeposit } = window.WealthSecuritiesTaxDisplayModel.prepareYearlyRows(
        accountCurrentYearlyList, { accType, defaultIncomeLvl },
      );

      app.accountYearlyView.render(form, container, rows, { cumulativeSaved, cumulativeDeposit });
    }

    function updateAccountTaxBenefitFields(form) {
      if (!form) return;
      const accType = form.querySelector(".account-type-select")?.value || "general";
      const isPension = accType === "pension_savings" || accType === "irp";
      app.accountYearlyView.setTaxBenefitVisibility(form, isPension);

      if (isPension) {
        const isDeductible = form.querySelector(".pension-tax-deductible")?.value !== "false";
        const annualDep = Number(form.querySelector(".pension-annual-deposit")?.value) || 0;
        const isaTr = Number(form.querySelector(".pension-isa-transfer")?.value) || 0;
        const incomeLvl = form.querySelector(".pension-income-level")?.value || "low";
        const preview = window.WealthSecuritiesTaxDisplayModel.prepareTaxPreview({
          accType, isDeductible, annualDep, isaTr, incomeLvl,
        });
        app.accountYearlyView.renderTaxBenefit(form, preview);
      }
    }

    return Object.freeze({ renderAccountYearlyFormRows, updateAccountTaxBenefitFields });
  }

  window.WealthSecuritiesTaxFormController = Object.freeze({ create });
})();
