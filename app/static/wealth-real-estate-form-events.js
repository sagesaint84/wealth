(() => {
  'use strict';
  function create({app, realEstateView, updateRealEstateTypeFields, calcRealEstatePreview,
    fetchKbMarketPrice, getKbTypes, renderJointOwnershipRows, updateJointTotalRatio}) {
    function bindForm() {
      const reForm = app.$("#realEstateForm");
      if (reForm) {
        reForm.addEventListener("submit", async (e) => {
          e.preventDefault();
          const payload = window.WealthRealEstateFormPayload.read(reForm);
          await window.WealthOperationFeedback.saveJsonForm(app, payload, {
            endpoint: "/api/real-estates",
            dialogId: "realEstateDialog",
            successMessage: "부동산 자산 정보가 저장되었습니다.",
            errorFallback: "부동산 자산 저장 실패",
          });
        });

        realEstateView.bindFormInputs({ updateRealEstateTypeFields, calcRealEstatePreview });

        // KB시세 조회 버튼 리스너
        document.getElementById("reFetchKbBtn")?.addEventListener("click", fetchKbMarketPrice);

        // KB시세 적용 버튼 리스너
        document.getElementById("reApplyKbPriceBtn")?.addEventListener("click", () => {
          const typeSelect = document.getElementById("reKbTypeSelect");
          const currInput = document.getElementById("reCurrentPrice");
          if (typeSelect && getKbTypes().length && currInput) {
            const selectedIdx = Number(typeSelect.value || 0);
            const selType = getKbTypes()[selectedIdx];
            if (selType && selType.deal_avg > 0) {
              currInput.value = selType.deal_avg;
              app.updateKoreanCurrencyHint(currInput);
              calcRealEstatePreview();
              app.toast(`KB시세(₩${app.number(selType.deal_avg, 0)})가 현재 시세에 적용되었습니다.`);
            }
          }
        });

        // KB 평형 선택 변경 리스너
        document.getElementById("reKbTypeSelect")?.addEventListener("change", (e) => {
          const idx = Number(e.target.value || 0);
          const selType = getKbTypes()[idx];
          const resultDetail = document.getElementById("reKbResultDetail");
          const name = document.getElementById("reNameInput")?.value || "";
          if (selType) realEstateView.renderKbPriceDetail(resultDetail, name, selType);
        });

        // 공동명의 체크박스 토글 리스너
        document.getElementById("reIsJointCheck")?.addEventListener("change", (e) => {
          const checked = e.target.checked;
          realEstateView.showJointOwnershipFields(checked);
          if (checked) {
            const rows = document.querySelectorAll("#reJointRows .re-joint-row");
            if (!rows.length) renderJointOwnershipRows();
          }
        });

        // 공동명의 행 추가 버튼 리스너
        document.getElementById("reAddJointRowBtn")?.addEventListener("click", () => {
          const container = document.getElementById("reJointRows");
          if (!container) return;
          const members = (typeof familyMembers !== 'undefined' && familyMembers && familyMembers.length)
            ? familyMembers
            : ['아빠', '엄마', '자녀'];
          realEstateView.appendJointOwnershipRow(container, { ratio: 50 }, members);
          updateJointTotalRatio();
        });

        // 공동명의 행 삭제 및 지분율 입력 이벤트 위임
        document.getElementById("reJointRows")?.addEventListener("click", (e) => {
          if (e.target.closest(".re-joint-del-btn")) {
            e.target.closest(".re-joint-row")?.remove();
            updateJointTotalRatio();
          }
        });
        document.getElementById("reJointRows")?.addEventListener("input", (e) => {
          if (e.target.classList.contains("re-joint-ratio-input")) {
            updateJointTotalRatio();
          }
        });
      }
    }

    return {bindForm};
  }
  window.WealthRealEstateFormEvents = {create};
})();
