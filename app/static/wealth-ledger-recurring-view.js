(() => {
  "use strict";

  function create({ html, number }) {
    function renderList(listContainer, recs) {
      if (recs.length === 0) {
        window.WealthOperationFeedback.renderEmpty(listContainer, "등록된 정기 고정지출이 없습니다.", {
          markState: false, padding: "15px 0", paragraphStyle: "margin:0;font-size:calc(12px * var(--wealth-font-scale,1));color:#94a3b8;",
        });
      } else {
        listContainer.innerHTML = recs.map(({ r, status }) => {
          let statusBadge;
          if (status === "deducted") {
            statusBadge = `<span style="color:#4ade80;font-size:calc(11px * var(--wealth-font-scale,1));font-weight:var(--wealth-body-weight,600);">✅ 당월 자동출금 완료 (${html(r.last_deducted_date)})</span>`;
          } else if (status === "pending") {
            statusBadge = `<span style="color:#facc15;font-size:calc(11px * var(--wealth-font-scale,1));font-weight:var(--wealth-body-weight,600);">⏳ 매월 ${html(String(r.day_of_month))}일 자동출금 대기</span>`;
          } else {
            statusBadge = `<span style="color:#94a3b8;font-size:calc(11px * var(--wealth-font-scale,1));">수동 납부</span>`;
          }
          const itemIdArgument = html(JSON.stringify(String(r.id)));

          const acctBadge = r.linked_account_name ? `
            <span style="display:inline-block;font-size:calc(10px * var(--wealth-font-scale,1));background:rgba(56,189,248,0.15);color:#38bdf8;border:1px solid rgba(56,189,248,0.3);padding:1px 6px;border-radius:4px;margin-left:4px;">
              🏦 ${html(r.linked_account_name)}
            </span>
          ` : "";

          return `
            <div class="ledger-recurring-item">
              <div>
                <div class="ledger-recurring-title">
                  <span>${html(r.name)}</span>
                  <span class="saving-owner-badge" style="font-size:calc(10px * var(--wealth-font-scale,1));padding:1px 5px;">${html(r.owner || '모두')}</span>
                  ${acctBadge}
                </div>
                <div class="ledger-recurring-meta">
                  <span>매월 ${html(String(r.day_of_month))}일</span>
                  <span>·</span>
                  <span>${html(r.category)}</span>
                  <span>·</span>
                  <span>${html(r.pay_method)}</span>
                  <span>·</span>
                  ${statusBadge}
                </div>
              </div>
              <div style="display:flex;align-items:center;gap:6px;">
                <strong class="ledger-recurring-amt">₩${number(r.amount, 0)}</strong>
                <button class="account-action-button" onclick="editRecurringItem(${itemIdArgument})" title="수정" type="button" style="padding:3px 7px;font-size:calc(12px * var(--wealth-font-scale,1));">✎</button>
                <button class="account-action-button mini-delete-button" onclick="deleteRecurringItem(${itemIdArgument})" title="삭제" type="button" style="padding:3px 7px;font-size:calc(12px * var(--wealth-font-scale,1));">🗑️</button>
              </div>
            </div>
          `;
        }).join("");
      }
    }

    return Object.freeze({ renderList });
  }

  function createForm({document}) {
    function toggleRecurringAccountSelect() {
      const method = document.getElementById("recPayMethod")?.value;
      const grp = document.getElementById("recAccountGroup");
      if (grp) {
        grp.style.display = method === "자동이체" ? "block" : "none";
      }
    }


    function recurringFormControls() {
      return {
        editIdEl: document.getElementById("recEditId"),
        nameEl: document.getElementById("recName"),
        amountEl: document.getElementById("recAmount"),
        dayEl: document.getElementById("recDay"),
        catEl: document.getElementById("recCategory"),
        ownerEl: document.getElementById("recOwner"),
        payMethodEl: document.getElementById("recPayMethod"),
        acctSel: document.getElementById("recAccountSelect"),
        autoDeductEl: document.getElementById("recAutoDeduct"),
        titleEl: document.getElementById("recurringFormTitle"),
        addBtn: document.getElementById("addRecurringBtn"),
        cancelBtn: document.getElementById("cancelRecurringEditBtn"),
      };
    }

    function editRecurringForm(rec) {
      if (!rec) return;

      const {
        editIdEl, nameEl, amountEl, dayEl, catEl, ownerEl, payMethodEl,
        acctSel, autoDeductEl, titleEl, addBtn, cancelBtn,
      } = recurringFormControls();

      if (editIdEl) editIdEl.value = rec.id;
      if (nameEl) nameEl.value = rec.name || "";
      if (amountEl) amountEl.value = rec.amount || "";
      if (dayEl) dayEl.value = rec.day_of_month || 1;
      if (catEl) catEl.value = rec.category || "주거/통신";
      if (ownerEl) ownerEl.value = rec.owner || "모두";
      if (payMethodEl) payMethodEl.value = rec.pay_method || "자동이체";

      toggleRecurringAccountSelect();
      if (acctSel && rec.linked_account_id) {
        acctSel.value = rec.linked_account_id;
      }
      if (autoDeductEl) {
        autoDeductEl.checked = rec.auto_deduct ?? true;
      }

      if (titleEl) {
        titleEl.textContent = "✎ 고정지출 항목 수정";
        titleEl.style.color = "#38bdf8";
      }
      if (addBtn) {
        addBtn.textContent = "고정지출 항목 저장";
        addBtn.style.background = "linear-gradient(135deg, #0284c7, #0369a1)";
      }
      if (cancelBtn) {
        cancelBtn.style.display = "inline-block";
      }

      nameEl?.focus();
    }

    function cancelRecurringEdit() {
      const {
        editIdEl, nameEl, amountEl, dayEl, catEl, ownerEl, payMethodEl,
        acctSel, autoDeductEl, titleEl, addBtn, cancelBtn,
      } = recurringFormControls();

      if (editIdEl) editIdEl.value = "";
      if (nameEl) nameEl.value = "";
      if (amountEl) amountEl.value = "";
      if (dayEl) dayEl.value = "1";
      if (catEl) catEl.value = "주거/통신";
      if (ownerEl) ownerEl.value = "모두";
      if (payMethodEl) payMethodEl.value = "자동이체";

      toggleRecurringAccountSelect();
      if (acctSel) acctSel.value = "";
      if (autoDeductEl) autoDeductEl.checked = true;

      if (titleEl) {
        titleEl.textContent = "➕ 새 고정지출 추가";
        titleEl.style.color = "#c084fc";
      }
      if (addBtn) {
        addBtn.textContent = "고정지출 항목 추가";
        addBtn.style.background = "linear-gradient(135deg, #a855f7, #7c3aed)";
      }
      if (cancelBtn) {
        cancelBtn.style.display = "none";
      }
    }

    return Object.freeze({editRecurringForm,cancelRecurringEdit,toggleRecurringAccountSelect});
  }

  window.WealthLedgerRecurringView = Object.freeze({ create,createForm });
})();
