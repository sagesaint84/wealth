/* FormData to banking save payloads. */
(() => {
    "use strict";

    function fromSavingForm(form, { $ }) {
      const fd = new FormData(form);
      const isNoMaturity = fd.get("saving_type") === "housing" || Boolean($("#savingNoMaturityCheck")?.checked);
      return {
        id: fd.get("id") || undefined,
        saving_type: fd.get("saving_type") || "deposit",
        owner: fd.get("owner") || "모두",
        bank_name: fd.get("bank_name") || "",
        product_name: fd.get("product_name") || "",
        start_date: fd.get("start_date") || "",
        end_date: isNoMaturity ? "" : (fd.get("end_date") || ""),
        duration_months: isNoMaturity ? 0 : (Number(fd.get("duration_months")) || 12),
        interest_rate: Number(fd.get("interest_rate")) || 0,
        monthly_amount: Number(fd.get("monthly_amount")) || 0,
        target_amount: Number(fd.get("target_amount")) || 0,
        current_paid_amount: Number(fd.get("current_paid_amount")) || 0,
        tax_type: fd.get("tax_type") || "normal",
        auto_transfer_day: Number(fd.get("auto_transfer_day")) || 0,
        auto_contribution_enabled: $("#savingAutoContributionEnabled").checked,
        auto_contribution_debit_balance: $("#savingAutoDebitBalance").checked,
        withdraw_account_id: fd.get("withdraw_account_id") || "",
        deposit_account_id: fd.get("deposit_account_id") || "",
        memo: fd.get("memo") || "",
      };
    }

    function fromBankForm(form) {
      const fd = new FormData(form);
      return {
        id: fd.get("id") || undefined,
        bank_name: fd.get("bank_name") || "",
        account_name: fd.get("account_name") || "",
        account_number: fd.get("account_number") || "",
        owner: fd.get("owner") || "모두",
        balance: Number(fd.get("balance")) || 0,
        limit_amount: Number(fd.get("limit_amount")) || 0,
        interest_rate: Number(fd.get("interest_rate")) || 0,
        maturity_date: fd.get("maturity_date") || "",
        currency: "KRW",
        memo: fd.get("memo") || "",
      };
    }

    function fromLoanForm(form) {
      const fd = new FormData(form);
      return {
        id: fd.get("id") || undefined,
        loan_type: fd.get("loan_type") || "minus",
        owner: fd.get("owner") || "모두",
        bank_name: fd.get("bank_name") || "",
        product_name: fd.get("product_name") || "",
        limit_amount: Number(fd.get("limit_amount")) || 0,
        current_balance: Number(fd.get("current_balance")) || 0,
        interest_rate: Number(fd.get("interest_rate")) || 0,
        repayment_type: fd.get("repayment_type") || "bullet",
        linked_account_id: fd.get("linked_account_id") || "",
        overdraft_bank_account_id: fd.get("overdraft_bank_account_id") || "",
        maturity_date: fd.get("maturity_date") || "",
        memo: fd.get("memo") || "",
      };
    }

    window.WealthBankingFormPayloadModel = Object.freeze({ fromSavingForm, fromBankForm, fromLoanForm });
})();
