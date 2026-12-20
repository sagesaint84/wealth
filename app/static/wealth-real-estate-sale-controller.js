/* Real estate sale input and persistence workflow. */
(() => {
  "use strict";

  function create(app) {
    let salePending = false;
    // ── 부동산 매각 및 실현손익 기록 다이얼로그 제어 ─────────────────────────
    function openRealEstateSellDialog(reItem, editPnlItem = null) {
      const dlg = document.getElementById("realEstateSellDialog");
      if (!dlg) return;

      const titleEl = document.getElementById("reSellDialogTitle");
      const targetIdEl = document.getElementById("reSellTargetId");
      const editPnlIdEl = document.getElementById("reSellEditPnlId");
      const nameEl = document.getElementById("reSellName");
      const addressEl = document.getElementById("reSellAddress");
      const ownerEl = document.getElementById("reSellOwner");
      const dateEl = document.getElementById("reSellDate");
      const purchEl = document.getElementById("reSellPurchasePrice");
      const priceEl = document.getElementById("reSellPrice");
      const expEl = document.getElementById("reSellExpenses");
      const memoEl = document.getElementById("reSellMemo");
      const removeEl = document.getElementById("reSellRemoveFromAssets");
      const removeWrap = document.getElementById("reSellRemoveFromAssetsWrap");
      const submitBtn = document.getElementById("reSellSubmitBtn");

      // 가족 소유자 목록 옵션 갱신
      if (ownerEl) {
        const familyMembers = (app.rawDashboard && app.rawDashboard.family_members) || ['아빠', '엄마'];
        const opts = ['모두', ...familyMembers];
        const options = [...new Set(opts)].map(owner => ({ value: String(owner), label: String(owner) }));
        window.WealthSelectOptionsView.replace(ownerEl, options);
      }

      if (editPnlItem) {
        // 1) 기존 매도 기록 수정 모드
        if (titleEl) titleEl.textContent = "🏢 부동산 매도 기록 수정";
        if (submitBtn) submitBtn.textContent = "매도 기록 수정 완료";
        if (targetIdEl) targetIdEl.value = "";
        if (editPnlIdEl) editPnlIdEl.value = editPnlItem.id || "";
        if (nameEl) {
          nameEl.value = editPnlItem.clean_name || (editPnlItem.name || '').replace('[부동산]', '').trim() || "";
          nameEl.readOnly = false;
          nameEl.style.background = "";
          nameEl.style.color = "";
        }
        if (addressEl) addressEl.value = editPnlItem.address || "";
        if (ownerEl) ownerEl.value = editPnlItem.owner || "모두";
        if (dateEl) dateEl.value = editPnlItem.date || new Date().toISOString().slice(0, 10);
        if (purchEl) {
          purchEl.value = editPnlItem.purchase_price || 0;
          purchEl.readOnly = false;
          purchEl.style.background = "";
          purchEl.style.color = "";
        }
        if (priceEl) priceEl.value = editPnlItem.sell_price || 0;
        if (expEl) expEl.value = editPnlItem.expenses || 0;
        if (memoEl) memoEl.value = editPnlItem.memo || "";
        if (removeWrap) removeWrap.style.display = "none";
      } else if (reItem) {
        // 2) 보유 부동산 매각 모드
        if (titleEl) titleEl.textContent = "🏢 부동산 매각 및 실현손익 기록";
        if (submitBtn) submitBtn.textContent = "실현손익에 기록";
        if (targetIdEl) targetIdEl.value = reItem.id || "";
        if (editPnlIdEl) editPnlIdEl.value = "";
        if (nameEl) {
          nameEl.value = reItem.name || "부동산";
          nameEl.readOnly = true;
          nameEl.style.background = "rgba(255,255,255,0.05)";
          nameEl.style.color = "#94a3b8";
        }
        if (addressEl) addressEl.value = reItem.address || "";
        if (ownerEl) ownerEl.value = reItem.owner || "모두";
        if (dateEl) dateEl.value = new Date().toISOString().slice(0, 10);
        if (purchEl) {
          purchEl.value = reItem.purchase_price || 0;
          purchEl.readOnly = true;
          purchEl.style.background = "rgba(255,255,255,0.05)";
          purchEl.style.color = "#94a3b8";
        }
        if (priceEl) priceEl.value = reItem.current_price || reItem.purchase_price || "";
        if (expEl) expEl.value = 0;
        if (memoEl) memoEl.value = "";
        if (removeWrap) removeWrap.style.display = "block";
        if (removeEl) removeEl.checked = true;
      } else {
        // 3) 직접 매도 기록 추가 모드
        if (titleEl) titleEl.textContent = "🏢 부동산 매도 기록 직접 추가";
        if (submitBtn) submitBtn.textContent = "매도 기록 등록";
        if (targetIdEl) targetIdEl.value = "direct";
        if (editPnlIdEl) editPnlIdEl.value = "";
        if (nameEl) {
          nameEl.value = "";
          nameEl.readOnly = false;
          nameEl.style.background = "";
          nameEl.style.color = "";
        }
        if (addressEl) addressEl.value = "";
        if (ownerEl) ownerEl.value = app.currentOwner || "모두";
        if (dateEl) dateEl.value = new Date().toISOString().slice(0, 10);
        if (purchEl) {
          purchEl.value = "";
          purchEl.readOnly = false;
          purchEl.style.background = "";
          purchEl.style.color = "";
        }
        if (priceEl) priceEl.value = "";
        if (expEl) expEl.value = 0;
        if (memoEl) memoEl.value = "";
        if (removeWrap) removeWrap.style.display = "none";
      }

      // 한글 통화 힌트 업데이트
      if (purchEl && typeof app.updateKoreanCurrencyHint === 'function') app.updateKoreanCurrencyHint(purchEl);
      if (priceEl && typeof app.updateKoreanCurrencyHint === 'function') app.updateKoreanCurrencyHint(priceEl);
      if (expEl && typeof app.updateKoreanCurrencyHint === 'function') app.updateKoreanCurrencyHint(expEl);

      calcRealEstateSellProfit();
      dlg.showModal();
    }


    function openDirectAddSoldReDialog() {
      openRealEstateSellDialog(null, null);
    }


    function calcRealEstateSellProfit() {
      const purch = Number(document.getElementById("reSellPurchasePrice")?.value || 0);
      const sell = Number(document.getElementById("reSellPrice")?.value || 0);
      const exp = Number(document.getElementById("reSellExpenses")?.value || 0);
      const pnl = sell - purch - exp;

      const pnlEl = document.getElementById("reSellPnlPreview");
      const formulaEl = document.getElementById("reSellCalcFormula");

      if (pnlEl) {
        const sign = pnl >= 0 ? "+" : "";
        pnlEl.textContent = `${sign}₩${app.number(pnl, 0)}`;
        pnlEl.style.color = pnl > 0 ? "#42d5a3" : (pnl < 0 ? "#f43f5e" : "#38bdf8");
      }
      if (formulaEl) {
        formulaEl.textContent = `양도가 ₩${app.number(sell, 0)} - 취득가 ₩${app.number(purch, 0)} - 필요경비 ₩${app.number(exp, 0)}`;
      }
    }


    async function submitRealEstateSell() {
      if (salePending) return;
      const reId = document.getElementById("reSellTargetId")?.value;
      const editPnlId = document.getElementById("reSellEditPnlId")?.value;

      const name = document.getElementById("reSellName")?.value?.trim() || "부동산";
      const address = document.getElementById("reSellAddress")?.value?.trim() || "";
      const owner = document.getElementById("reSellOwner")?.value || "모두";
      const sellPrice = Number(document.getElementById("reSellPrice")?.value || 0);
      const purchPrice = Number(document.getElementById("reSellPurchasePrice")?.value || 0);
      const sellDate = document.getElementById("reSellDate")?.value;
      const expenses = Number(document.getElementById("reSellExpenses")?.value || 0);
      const memo = document.getElementById("reSellMemo")?.value?.trim() || "";
      const removeFromAssets = document.getElementById("reSellRemoveFromAssets")?.checked ?? true;

      if (sellPrice <= 0) {
        alert("매도가액(양도가)을 올바르게 입력해 주세요.");
        return;
      }

      salePending = true;
      try {
        if (editPnlId) {
          // 1) 기존 매도 기록 수정
          const pnlKrw = Math.round(sellPrice - purchPrice - expenses);
          await window.WealthOperationFeedback.requestJson(app, `/api/realized-pnl/${editPnlId}`, "PUT", {
            name: `[부동산] ${name}`,
            code: "REAL_ESTATE",
            asset_type: "real_estate",
            date: sellDate,
            currency: "KRW",
            pnl: pnlKrw,
            pnl_krw: pnlKrw,
            owner: owner,
            memo: memo || `매도가 ₩${app.number(sellPrice, 0)}, 매수가 ₩${app.number(purchPrice, 0)}, 필요경비 ₩${app.number(expenses, 0)}`,
            real_estate_name: name,
            purchase_price: purchPrice,
            sell_price: sellPrice,
            expenses: expenses,
            address: address,
          });
          app.toast("부동산 매도 기록이 수정되었습니다.");
        } else {
          // 2) 신규 매각 기록 (보유 부동산 매각 or 직접 매도 추가)
          const targetEndpoint = (reId && reId !== "direct") ? `/api/real-estates/${reId}/sell` : `/api/real-estates/direct/sell`;
          const res = await window.WealthOperationFeedback.requestJson(app, targetEndpoint, "POST", {
            name: name,
            owner: owner,
            purchase_price: purchPrice,
            sell_price: sellPrice,
            sell_date: sellDate,
            expenses: expenses,
            address: address,
            remove_from_assets: (reId && reId !== "direct") ? removeFromAssets : false,
            memo: memo,
          });
          app.toast(res.message || "부동산 매각 실현손익이 기록되었습니다.");
        }

        document.getElementById("realEstateSellDialog")?.close();
        await app.loadDashboard();
        await app.loadRealizedPnl(app.currentOwner);
      } catch (err) {
        alert(`부동산 매각 처리 오류: ${err.message}`);
      } finally {
        salePending = false;
      }
    }

    return { openRealEstateSellDialog, openDirectAddSoldReDialog, calcRealEstateSellProfit, submitRealEstateSell };
  }

  window.WealthRealEstateSaleController = { create };
})();
