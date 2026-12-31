/* Securities account edit dialog and unsaved yearly contribution history. */
(() => {
  "use strict";

  function create(app, { renderAccountYearlyFormRows, updateAccountTaxBenefitFields, onSaveEdit, onSaveAdd }) {
    let accountCurrentYearlyList = [];
    let editingAccountYearlyIndex = null;

    function resetAddAccountYearlyBtn() {
      app.accountYearlyView.renderYearlyButton(document.getElementById("addAccountYearlyBtn"), { editing: false });
    }

    function setEditingAccountYearlyBtn(yr) {
      app.accountYearlyView.renderYearlyButton(document.getElementById("addAccountYearlyBtn"), { editing: true, year: yr });
    }

    function handleAddAccountYearly() {
      const editForm = document.getElementById("accountEditForm");
      const yrInput = editForm?.querySelector(".pension-entry-year") || document.getElementById("accountInputYear");
      const depInput = editForm?.querySelector(".pension-annual-deposit") || document.getElementById("accountInputDeposit");
      const dedInput = editForm?.querySelector(".pension-tax-deductible") || document.getElementById("accountInputDeductible");
      const incInput = editForm?.querySelector(".pension-income-level") || document.getElementById("accountInputIncomeLevel");

      const rawYr = (yrInput?.value || "").trim();
      const yr = app.normalizeYear(rawYr);
      const dep = Number(depInput?.value) || 0;
      const isDed = dedInput ? dedInput.value !== "false" : true;
      const incLvl = incInput?.value || "low";

      if (!yr) {
        alert("연도를 올바르게 입력해 주세요 (예: 2024 또는 24년).");
        yrInput?.focus();
        return;
      }
      if (dep < 0) {
        alert("납입액을 0원 이상 입력해 주세요.");
        depInput?.focus();
        return;
      }

      // 상단 입력창에도 정규화된 4자리 연도로 표시
      if (yrInput) yrInput.value = yr;

      const yearlyModel = window.WealthSecuritiesTaxDisplayModel;
      const entry = { year: yr, deposit: dep, is_deductible: isDed, income_level: incLvl };
      const editingEntry = editingAccountYearlyIndex !== null && accountCurrentYearlyList[editingAccountYearlyIndex];
      if (editingEntry) {
        const oldYr = editingEntry.year;
        Object.assign(editingEntry, entry);
        editingAccountYearlyIndex = null;
        resetAddAccountYearlyBtn();
        app.toast(`[${oldYr}년 ➔ ${yr}년 ₩${app.number(dep, 0)}] 수정이 반영되었습니다. 하단 [저장]을 눌러 최종 저장하세요.`);
      } else {
        // 기존 연도 확인 (있으면 갱신, 없으면 추가)
        const inserted = yearlyModel.upsertYearlyEntry(accountCurrentYearlyList, yr, entry, {
          normalizeYear: value => app.normalizeYear(value),
        });
        if (inserted) {
          app.toast(`[${yr}년 ₩${app.number(dep, 0)}] 이력이 목록에 추가되었습니다. 하단 [저장]을 눌러 최종 저장하세요.`);
        } else {
          app.toast(`[${yr}년 ₩${app.number(dep, 0)}] 이력이 반영되었습니다. 하단 [저장]을 눌러 최종 저장하세요.`);
        }
      }

      // 연도 내림차순 정렬 후 렌더링
      yearlyModel.sortYearlyEntries(accountCurrentYearlyList);
      renderAccountYearlyFormRows(editForm);
      updateAccountTaxBenefitFields(editForm);
      app.refreshDialogKoreanHints(editForm);
    }

    let currentEditingAccountId = null;

    function renderAccountHoldings(accountId) {
      const list = document.querySelector('#accountEditHoldings [data-account-holdings-list]');
      if (!list) return;
      list.replaceChildren();
      const holdings = (app.rawDashboard || app.dashboard)?.holdings;
      if (!Array.isArray(holdings)) {
        list.textContent = '보유종목을 불러오지 못했습니다. 다시 열어 주세요.';
        return;
      }
      const rows = holdings.filter(h => h.account_id === accountId && h.id);
      if (!rows.length) {
        list.textContent = '등록된 보유종목이 없습니다.';
        return;
      }
      for (const holding of rows) {
        const row = document.createElement('div');
        row.className = 'account-holding-quantity';
        const title = document.createElement('span');
        title.textContent = holding.name + (holding.code ? ' · ' + holding.code : '');
        row.dataset.holdingId = holding.id;
        for (const [key, caption, minimum] of [
          ['quantity', '보유수량', '0.00000001'],
          ['avg_price', '평균 매입가 (' + (holding.currency || 'KRW') + ')', '0'],
          ['purchase_amount', '매입금액 (' + (holding.currency || 'KRW') + ', 선택)', '0'],
        ]) {
          const label = document.createElement('label');
          const input = document.createElement('input');
          input.type = 'number';
          input.min = minimum;
          input.step = 'any';
          input.required = key !== 'purchase_amount';
          input.value = String(holding[key] ?? (key === 'purchase_amount' ? '' : 0));
          if (key === 'purchase_amount') input.dataset.originalNull = String(holding[key] == null);
          input.dataset.holdingField = key;
          input.dataset.original = input.value;
          label.append(document.createTextNode(caption), input);
          row.append(label);
        }
        row.querySelectorAll('[data-holding-field="quantity"], [data-holding-field="avg_price"]').forEach(input => {
          input.addEventListener('input', () => {
            const amount = row.querySelector('[data-holding-field="purchase_amount"]');
            if (amount) amount.value = '';
          });
        });
        row.prepend(title);
        list.append(row);
      }
    }

    function readHoldingQuantities() {
      const changes = [];
      for (const row of document.querySelectorAll('#accountEditHoldings [data-holding-id]')) {
        const values = {};
        let changed = false;
        for (const input of row.querySelectorAll('[data-holding-field]')) {
          const key = input.dataset.holdingField;
          if (key === 'purchase_amount' && !input.value) continue;
          const value = Number(input.value);
          const original = Number(input.dataset.original);
          if (!input.value || !Number.isFinite(value) || (key === 'quantity' ? value <= 0 : value < 0)) {
            input.focus();
            throw new Error('보유수량은 0보다 크게, 평균 매입가는 0 이상으로 입력해 주세요.');
          }
          values[key] = value;
          values['original_' + key] = key === 'purchase_amount' && input.dataset.originalNull === 'true' ? null : original;
          if (value !== original || (key === 'purchase_amount' && input.dataset.originalNull === 'true')) changed = true;
        }
        if (changed) changes.push({id: row.dataset.holdingId, ...values});
      }
      return changes;
    }

    function openAccountEditDialog(account) {
      const form = app.$("#accountEditForm");
      if (!form || !account) return;
      form.reset();
      editingAccountYearlyIndex = null;
      resetAddAccountYearlyBtn();
      currentEditingAccountId = account.id;
      renderAccountHoldings(account.id);
      window.WealthHoldingsImage?.reset(account.id);
      form.removeAttribute("data-account-id");
      form.removeAttribute("data-account-edit-id");
      delete form.dataset.accountId;
      delete form.dataset.accountEditId;
      let idInput = form.querySelector("[name='id']");
      if (!idInput) {
        idInput = document.createElement("input");
        idInput.type = "hidden";
        idInput.name = "id";
        form.prepend(idInput);
      }
      idInput.value = account.id;
      form.broker.value = account.broker || "";
      form.name.value = account.name || "";
      if (form.account_no) form.account_no.value = account.account_no || "";
      if (form.owner) form.owner.value = account.owner || "모두";
      if (form.cash_krw) form.cash_krw.value = account.cash_krw || "";
      if (form.cash_usd) form.cash_usd.value = account.cash_usd || "";

      const aName = (account.name || "").toLowerCase();
      const aType = account.account_type || (aName.includes("연금") ? "pension_savings" : (aName.includes("irp") ? "irp" : (aName.includes("isa") ? "isa" : "general")));
      const typeSelect = form.querySelector(".account-type-select");
      if (typeSelect) typeSelect.value = aType;

      const isTaxDeductible = app.isAccountTaxDeductible(account);
      const dedSel = form.querySelector(".pension-tax-deductible");
      if (dedSel) dedSel.value = isTaxDeductible ? "true" : "false";

      const incomeLvl = form.querySelector(".pension-income-level");
      const acctIncomeLvl = account.income_level || "low";
      if (incomeLvl) incomeLvl.value = acctIncomeLvl;
      const annualDep = form.querySelector(".pension-annual-deposit");
      if (annualDep) annualDep.value = (account.annual_deposit !== undefined && account.annual_deposit !== null && account.annual_deposit !== "") ? account.annual_deposit : "";
      const isaTr = form.querySelector(".pension-isa-transfer");
      if (isaTr) isaTr.value = (account.isa_transfer_amount !== undefined && account.isa_transfer_amount !== null && account.isa_transfer_amount !== "") ? account.isa_transfer_amount : "";
      const isaYear = form.querySelector(".pension-isa-year");
      if (isaYear) isaYear.value = account.isa_transfer_year || "2026";

      accountCurrentYearlyList = Array.isArray(account.yearly_contributions)
        ? JSON.parse(JSON.stringify(account.yearly_contributions))
        : [];

      const curYrStr = String(new Date().getFullYear());
      const acctAnnualDep = Number(account.annual_deposit) || 0;
      if ((aType === "pension_savings" || aType === "irp") && accountCurrentYearlyList.length === 0 && acctAnnualDep > 0) {
        accountCurrentYearlyList.push({
          year: curYrStr,
          deposit: acctAnnualDep,
          is_deductible: isTaxDeductible,
          income_level: acctIncomeLvl
        });
      }

      // Sort descending by year
      window.WealthSecuritiesTaxDisplayModel.sortYearlyEntries(accountCurrentYearlyList);

      // If account has an income_level, fill it in for yearly items that don't have one
      if (account.income_level) {
        accountCurrentYearlyList.forEach(item => {
          if (!item.income_level) item.income_level = acctIncomeLvl;
        });
      }

      // Set top input year & values
      const yrInput = form.querySelector(".pension-entry-year");
      if (yrInput) {
        if (accountCurrentYearlyList.length > 0) {
          const topItem = accountCurrentYearlyList[0];
          yrInput.value = topItem.year || curYrStr;
          if (annualDep) {
            annualDep.value = (topItem.deposit !== undefined && topItem.deposit !== null) ? topItem.deposit : (account.annual_deposit || "");
          }
          if (dedSel && topItem.is_deductible !== undefined) {
            dedSel.value = (topItem.is_deductible !== false && String(topItem.is_deductible) !== "false") ? "true" : "false";
          }
          if (incomeLvl) {
            incomeLvl.value = topItem.income_level || acctIncomeLvl;
          }
        } else {
          yrInput.value = curYrStr;
          if (annualDep) annualDep.value = (account.annual_deposit && account.annual_deposit > 0) ? account.annual_deposit : "";
        }
      }

      updateAccountTaxBenefitFields(form);
      renderAccountYearlyFormRows(form);
      app.refreshDialogKoreanHints(app.$("#accountEditDialog"));
      app.$("#accountEditDialog")?.showModal();
    }

    function bindSecuritiesYearlyForm() {
      // 연금/IRP 연도별 이력 관리 이벤트 (상단 입력값 -> 하단 이력에 추가/갱신)
      document.getElementById("addAccountYearlyBtn")?.addEventListener("click", (e) => {
        e.preventDefault();
        handleAddAccountYearly();
      });

      // 연도 입력창 변경 시 해당 연도 기존 이력 데이터 자동 로드 및 정규화
      document.getElementById("accountInputYear")?.addEventListener("change", (e) => {
        const rawYr = (e.target.value || "").trim();
        const yr = app.normalizeYear(rawYr);
        if (!yr) return;
        e.target.value = yr;
        const match = window.WealthSecuritiesTaxDisplayModel.findYearlyEntry(
          accountCurrentYearlyList, yr, value => app.normalizeYear(value),
        );
        const editForm = document.getElementById("accountEditForm");
        if (!editForm) return;
        const depInput = editForm.querySelector(".pension-annual-deposit");
        const dedInput = editForm.querySelector(".pension-tax-deductible");
        const incInput = editForm.querySelector(".pension-income-level");
        if (match) {
          if (depInput) depInput.value = (match.deposit !== undefined && match.deposit !== null) ? match.deposit : "";
          if (dedInput) dedInput.value = match.is_deductible !== false ? "true" : "false";
          if (incInput && match.income_level) incInput.value = match.income_level;
        }
        updateAccountTaxBenefitFields(editForm);
        app.refreshDialogKoreanHints(editForm);
      });

      document.getElementById("accountInputYear")?.addEventListener("blur", (e) => {
        const norm = app.normalizeYear(e.target.value);
        if (norm) e.target.value = norm;
      });

      document.getElementById("accountYearlyList")?.addEventListener("click", (e) => {
        const delBtn = e.target.closest(".account-yearly-del-btn");
        if (delBtn) {
          const idx = Number(delBtn.dataset.index);
          if (!isNaN(idx) && accountCurrentYearlyList[idx]) {
            const removedYr = accountCurrentYearlyList[idx].year;
            accountCurrentYearlyList.splice(idx, 1);
            if (editingAccountYearlyIndex === idx) {
              editingAccountYearlyIndex = null;
              resetAddAccountYearlyBtn();
            } else if (editingAccountYearlyIndex !== null && editingAccountYearlyIndex > idx) {
              editingAccountYearlyIndex--;
            }
            renderAccountYearlyFormRows();
            app.toast(`${removedYr}년 이력이 삭제되었습니다.`);

            // 상단 입력창이 삭제된 연도를 가리키고 있었다면 초기화하여 저장 시 부활 방지
            const editForm = document.getElementById("accountEditForm");
            const yrInput = editForm?.querySelector(".pension-entry-year");
            const depInput = editForm?.querySelector(".pension-annual-deposit");
            if (yrInput && app.normalizeYear(yrInput.value) === app.normalizeYear(removedYr)) {
              if (accountCurrentYearlyList.length > 0) {
                yrInput.value = accountCurrentYearlyList[0].year;
                if (depInput) depInput.value = accountCurrentYearlyList[0].deposit || "";
              } else {
                yrInput.value = String(new Date().getFullYear());
                if (depInput) depInput.value = "";
              }
              app.refreshDialogKoreanHints(editForm);
              updateAccountTaxBenefitFields(editForm);
            }
          }
          return;
        }

        const editBtn = e.target.closest(".account-yearly-edit-btn") || e.target.closest(".account-yearly-card");
        if (editBtn) {
          const idx = Number(editBtn.dataset.index);
          const item = accountCurrentYearlyList[idx];
          if (item) {
            editingAccountYearlyIndex = idx;
            const editForm = document.getElementById("accountEditForm");
            const yrInput = editForm?.querySelector(".pension-entry-year") || document.getElementById("accountInputYear");
            const depInput = editForm?.querySelector(".pension-annual-deposit") || document.getElementById("accountInputDeposit");
            const dedInput = editForm?.querySelector(".pension-tax-deductible") || document.getElementById("accountInputDeductible");
            const incInput = editForm?.querySelector(".pension-income-level") || document.getElementById("accountInputIncomeLevel");

            if (yrInput) yrInput.value = item.year || "";
            if (depInput) {
              depInput.value = item.deposit || "";
              app.refreshDialogKoreanHints(app.$("#accountEditDialog"));
              depInput.focus();
              depInput.select();
            }
            if (dedInput) dedInput.value = (item.is_deductible !== false && String(item.is_deductible) !== "false") ? "true" : "false";
            if (incInput) incInput.value = item.income_level || "low";

            setEditingAccountYearlyBtn(item.year || "");
            updateAccountTaxBenefitFields(editForm);
            app.toast(`[${item.year}년] 수정 모드: 연도나 납입액을 변경한 후 [수정 반영] 또는 하단 [저장]을 눌러주세요.`);
          }
          return;
        }
      });
    }

    function openAccountAddDialog() {
      const form = document.getElementById("accountAddForm");
      if (form) {
        form.reset();
        const ownerSelect = form.querySelector("[name='owner']");
        if (ownerSelect && app.currentOwner !== "모두") {
          ownerSelect.value = app.currentOwner;
        }
      }
      document.getElementById("accountAddDialog")?.showModal();
    }

    function bindSaveButtons() {
      document.getElementById("accountEditSaveBtn")?.addEventListener("click", (e) => {
        e.preventDefault();
        onSaveEdit();
      });
      document.getElementById("accountAddSaveBtn")?.addEventListener("click", (e) => {
        e.preventDefault();
        onSaveAdd();
      });

      app.$("#accountEditForm")?.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && !e.target.closest("textarea")) {
          e.preventDefault();
          onSaveEdit();
        }
      });
      app.$("#accountAddForm")?.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && !e.target.closest("textarea")) {
          e.preventDefault();
          onSaveAdd();
        }
      });
    }

    function bindSecuritiesTaxPreview() {
      ["accountAddForm", "accountEditForm"].forEach(id => {
        const f = document.getElementById(id);
        if (f) {
          f.addEventListener("input", (e) => {
            // Income-level changes refresh after any yearly rows are updated.
            if (!e.target.matches("select.pension-income-level")) updateAccountTaxBenefitFields(f);
          });
          f.addEventListener("change", (e) => {
            if (e.target && e.target.matches(".pension-income-level")) {
              const newInc = e.target.value || "low";
              if (id === "accountEditForm" && accountCurrentYearlyList && accountCurrentYearlyList.length > 0) {
                accountCurrentYearlyList.forEach(item => {
                  item.income_level = newInc;
                });
                renderAccountYearlyFormRows(f);
              }
            }
            updateAccountTaxBenefitFields(f);
          });
        }
      });
    }

    return Object.freeze({
      openAccountAddDialog,
      bindSaveButtons,
      bindSecuritiesTaxPreview,
      openAccountEditDialog,
      bindSecuritiesYearlyForm,
      resetAddAccountYearlyBtn,
      setEditingAccountYearlyBtn,
      handleAddAccountYearly,
      getAccountId: () => currentEditingAccountId,
      readHoldingQuantities,
      getYearlyEntries: () => accountCurrentYearlyList,
      getEditingIndex: () => editingAccountYearlyIndex,
      replaceYearlyEntries(entries) {
        accountCurrentYearlyList = entries;
      },
      resetEditingMode() {
        editingAccountYearlyIndex = null;
        resetAddAccountYearlyBtn();
      },
    });
  }

  window.WealthSecuritiesAccountDialogController = Object.freeze({ create });
})();
