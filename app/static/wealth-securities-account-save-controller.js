(() => {
  "use strict";

  function create(app, { getSecuritiesDialog }) {
    const editSaveGuard = window.WealthOperationFeedback.createSaveGuard(app);

    async function saveEditAccount() {
      if (editSaveGuard.pending) return;
      const form = document.getElementById("accountEditForm");
      if (!form) return;
      const saveBtn = document.getElementById("accountEditSaveBtn");
      editSaveGuard.start(saveBtn);

      try {
        const accountId = form.querySelector("[name='id']")?.value || getSecuritiesDialog().getAccountId() || form.dataset.accountId || form.getAttribute("data-account-id");
        if (!accountId) {
          alert("계좌 식별자(ID)를 찾을 수 없습니다. 다시 시도해 주세요.");
          return;
        }
        const existingAcct = (app.dashboard?.accounts || []).find(a => a.id === accountId) || (app.rawDashboard?.accounts || []).find(a => a.id === accountId);
        const broker = (form.querySelector("[name='broker']")?.value || "").trim() || (existingAcct?.broker || "");
        const name = (form.querySelector("[name='name']")?.value || "").trim() || (existingAcct?.name || "");
        const owner = (form.querySelector("[name='owner']")?.value || "").trim() || (existingAcct?.owner || "모두");
        const account_no = (form.querySelector("[name='account_no']")?.value || "").trim();

        if (!broker || !name) {
          alert("증권사와 계좌 이름을 모두 입력해 주세요.");
          return;
        }

        const account_type = form.querySelector(".account-type-select")?.value || "general";
        let isDeductible = form.querySelector(".pension-tax-deductible")?.value === "true";
        let income_level = form.querySelector(".pension-income-level")?.value || "low";
        let annual_deposit = Number(form.querySelector(".pension-annual-deposit")?.value) || 0;
        const isa_transfer_amount = Number(form.querySelector(".pension-isa-transfer")?.value) || 0;
        const isa_transfer_year = form.querySelector(".pension-isa-year")?.value || "2026";
        const cash_krw = Number(form.querySelector("[name='cash_krw']")?.value) || 0;
        const cash_usd = Number(form.querySelector("[name='cash_usd']")?.value) || 0;

        // 만약 특정 연도 항목을 [수정] 모드로 변경 중인 상태에서 바로 [저장]을 누른 경우
        let editingIndexApplied = false;
        const editingAccountYearlyIndex = getSecuritiesDialog().getEditingIndex();
        const accountCurrentYearlyList = getSecuritiesDialog().getYearlyEntries();
        if (editingAccountYearlyIndex !== null && accountCurrentYearlyList[editingAccountYearlyIndex]) {
          const rawYr = (form.querySelector(".pension-entry-year")?.value || "").trim();
          const normYr = app.normalizeYear(rawYr) || accountCurrentYearlyList[editingAccountYearlyIndex].year;
          accountCurrentYearlyList[editingAccountYearlyIndex].year = normYr;
          accountCurrentYearlyList[editingAccountYearlyIndex].deposit = annual_deposit;
          accountCurrentYearlyList[editingAccountYearlyIndex].is_deductible = isDeductible;
          accountCurrentYearlyList[editingAccountYearlyIndex].income_level = income_level;
          getSecuritiesDialog().resetEditingMode();
          editingIndexApplied = true;
        }

        const yearly_contributions = [];
        accountCurrentYearlyList.forEach(item => {
          if (item && item.year) {
            const normYr = app.normalizeYear(item.year);
            if (normYr) {
              yearly_contributions.push({
                year: normYr,
                deposit: Number(item.deposit || 0),
                is_deductible: item.is_deductible !== false && String(item.is_deductible) !== "false",
                income_level: item.income_level || income_level
              });
            }
          }
        });

        // 상단 입력창에 입력된 연도/금액 동기화 (수정 모드에서 이미 반영된 경우 중복 방지)
        if (!editingIndexApplied && (account_type === "pension_savings" || account_type === "irp")) {
          const rawTopYr = (form.querySelector(".pension-entry-year")?.value || "").trim();
          const topYr = app.normalizeYear(rawTopYr);
          if (topYr) {
            const existing = yearly_contributions.find(y => app.normalizeYear(y.year) === topYr);
            if (existing) {
              existing.deposit = annual_deposit;
              existing.is_deductible = isDeductible;
              existing.income_level = income_level;
            } else if (annual_deposit > 0) {
              yearly_contributions.push({
                year: topYr,
                deposit: annual_deposit,
                is_deductible: isDeductible,
                income_level: income_level
              });
            }
          }
        }

        // 연도 내림차순 정렬
        yearly_contributions.sort((a, b) => Number(b.year || 0) - Number(a.year || 0));

        // 최신 연도 입금액을 annual_deposit에 동기화
        if (yearly_contributions.length > 0) {
          const curYearStr = String(new Date().getFullYear());
          const matchedCur = yearly_contributions.find(y => y.year === curYearStr);
          if (matchedCur) {
            annual_deposit = matchedCur.deposit;
          } else {
            annual_deposit = yearly_contributions[0].deposit;
          }
        } else {
          annual_deposit = 0;
        }

        // 편집 상태 동기화
        getSecuritiesDialog().replaceYearlyEntries(JSON.parse(JSON.stringify(yearly_contributions)));

        // 1. 메모리 데이터 즉시 갱신 (Optimistic Update)
        const updateAcctInMemory = (acctObj) => {
          if (!acctObj) return;
          acctObj.broker = broker;
          acctObj.name = name;
          acctObj.account_no = account_no;
          acctObj.owner = owner;
          acctObj.account_type = account_type;
          acctObj.tax_deductible = isDeductible;
          acctObj.income_level = income_level;
          acctObj.annual_deposit = annual_deposit;
          acctObj.isa_transfer_amount = isa_transfer_amount;
          acctObj.isa_transfer_year = isa_transfer_year;
          acctObj.yearly_contributions = yearly_contributions;
          acctObj.cash_krw = cash_krw;
          acctObj.cash_usd = cash_usd;
          const usdRate = Number(app.dashboard?.summary?.usd_krw_rate || app.rawDashboard?.summary?.usd_krw_rate || 1400);
          acctObj.cash_total_krw = cash_krw + (cash_usd * usdRate);
          acctObj.market_value_krw = Number(acctObj.stock_value_krw || 0) + acctObj.cash_total_krw;
        };

        if (app.rawDashboard && Array.isArray(app.rawDashboard.accounts)) {
          updateAcctInMemory(app.rawDashboard.accounts.find(a => a.id === accountId));
        }
        if (app.dashboard && Array.isArray(app.dashboard.accounts)) {
          updateAcctInMemory(app.dashboard.accounts.find(a => a.id === accountId));
        }

        // 2. 화면 즉시 재렌더링
        if (app.rawDashboard || app.dashboard) app.renderWithOwner(app.rawDashboard || app.dashboard, app.currentOwner);

        // 3. 다이얼로그 즉시 닫기
        document.getElementById("accountEditDialog")?.close();

        // 4. 서버 PUT API 전송
        const res = await app.api(`/api/accounts/${accountId}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            broker,
            name,
            account_no,
            owner,
            account_type,
            tax_deductible: isDeductible,
            income_level,
            annual_deposit,
            isa_transfer_amount,
            isa_transfer_year,
            yearly_contributions,
            cash_krw,
            cash_usd
          })
        });

        if (account_type === "pension_savings" || account_type === "irp") {
          app.toast(`[${name}] ${isDeductible ? '🎯 세액공제 신청' : '🌿 세액공제 제외(비공제)'} (납입 ₩${app.number(annual_deposit, 0)}) 저장되었습니다.`);
        } else {
          app.toast(`[${name}] 계좌 정보 및 예수금이 저장되었습니다.`);
        }
        await app.loadDashboard();
      } catch (err) {
        console.error("계좌 수정 오류:", err);
        alert(`계좌 정보 저장 중 오류가 발생했습니다: ${err.message || err}`);
        app.toast(err.message || String(err), true);
        await app.loadDashboard();
      } finally {
        editSaveGuard.finish(saveBtn);
      }
    }

    const newSaveGuard = window.WealthOperationFeedback.createSaveGuard(app);

    async function saveNewAccount() {
      if (newSaveGuard.pending) return;
      const form = document.getElementById("accountAddForm");
      if (!form) return;
      const broker = (form.querySelector("[name='broker']")?.value || "").trim();
      const account_name = (form.querySelector("[name='account_name']")?.value || "").trim();
      const account_no = (form.querySelector("[name='account_no']")?.value || "").trim();
      const owner = (form.querySelector("[name='owner']")?.value || "모두").trim();
      const account_type = form.querySelector(".account-type-select")?.value || "general";
      const isDeductible = form.querySelector(".pension-tax-deductible")?.value === "true";
      const income_level = form.querySelector(".pension-income-level")?.value || "low";
      const annual_deposit = Number(form.querySelector(".pension-annual-deposit")?.value) || 0;
      const isa_transfer_amount = Number(form.querySelector(".pension-isa-transfer")?.value) || 0;
      const isa_transfer_year = form.querySelector(".pension-isa-year")?.value || "2026";
      const cash_krw = Number(form.querySelector("[name='cash_krw']")?.value) || 0;
      const cash_usd = Number(form.querySelector("[name='cash_usd']")?.value) || 0;

      if (!broker || !account_name) {
        alert("증권사와 계좌 이름을 모두 입력해 주세요.");
        return;
      }

      const saveBtn = document.getElementById("accountAddSaveBtn");
      newSaveGuard.start(saveBtn);

      try {
        const res = await app.api("/api/accounts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            broker,
            account_name,
            name: account_name,
            account_no,
            owner,
            account_type,
            tax_deductible: isDeductible,
            income_level,
            annual_deposit,
            isa_transfer_amount,
            isa_transfer_year,
            yearly_contributions: (annual_deposit > 0 && (account_type === 'pension_savings' || account_type === 'irp')) ? [{
              year: "2026",
              deposit: annual_deposit,
              is_deductible: isDeductible,
              income_level: income_level
            }] : [],
            cash_krw,
            cash_usd
          })
        });
        document.getElementById("accountAddDialog")?.close();
        form.reset();
        app.toast(`[${account_name}] ${isDeductible ? '🎯 세액공제 신청' : '🌿 세액공제 제외(비공제)'} 계좌가 추가되었습니다.`);
        await app.loadDashboard();
      } catch (err) {
        console.error("계좌 추가 오류:", err);
        alert(`계좌 추가 중 오류가 발생했습니다: ${err.message}`);
        app.toast(err.message, true);
      } finally {
        newSaveGuard.finish(saveBtn);
      }
    }

    return { saveEditAccount, saveNewAccount };
  }

  window.WealthSecuritiesAccountSaveController = Object.freeze({ create });
})();
