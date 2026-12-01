(() => {
  "use strict";

  function create(app) {
    async function toggleSecuritiesAccountTax(acct, accId) {
      const currentDed = app.isAccountTaxDeductible(acct);
      const newDed = !currentDed;
      const acctName = acct.name || "";
      acct.tax_deductible = newDed;
      if (app.rawDashboard && Array.isArray(app.rawDashboard.accounts)) {
        const rAcct = app.rawDashboard.accounts.find(a => a.id === accId);
        if (rAcct) { rAcct.tax_deductible = newDed; }
      }
      if (app.dashboard && Array.isArray(app.dashboard.accounts)) {
        const dAcct = app.dashboard.accounts.find(a => a.id === accId);
        if (dAcct) { dAcct.tax_deductible = newDed; }
      }
      app.renderWithOwner(app.rawDashboard || app.dashboard, app.currentOwner);
      try {
        await app.api(`/api/accounts/${accId}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            broker: acct.broker,
            name: acctName,
            owner: acct.owner || "모두",
            account_type: acct.account_type || "pension_savings",
            tax_deductible: newDed,
            income_level: acct.income_level || "low",
            annual_deposit: Number(acct.annual_deposit) || 0,
            isa_transfer_amount: Number(acct.isa_transfer_amount) || 0,
            isa_transfer_year: acct.isa_transfer_year || "2026",
            yearly_contributions: acct.yearly_contributions || []
          })
        });
        app.toast(`[${acctName}] ${newDed ? '🎯 세액공제 신청' : '🌿 세액공제 제외(비공제)'}으로 전환되었습니다.`);
        await app.loadDashboard();
      } catch (err) {
        alert(`전환 실패: ${err.message}`);
        await app.loadDashboard();
      }
    }

    async function deleteSecuritiesAccount(delBtn) {
      if (confirm("이 계좌를 삭제할까요? 연결된 보유종목도 함께 삭제됩니다.")) {
        await app.action(delBtn, () => app.api(`/api/accounts/${delBtn.dataset.accountDelId}`, { method: "DELETE" }));
      }
    }

    return { toggleSecuritiesAccountTax, deleteSecuritiesAccount };
  }

  window.WealthSecuritiesAccountActions = Object.freeze({ create });
})();
