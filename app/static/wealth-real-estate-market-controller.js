(() => {
  'use strict';
  function create(app, realEstateView, calcRealEstatePreview) {
    let currentKbTypes = [];
    let requestGeneration = 0;
    app.$("#realEstateDialog")?.addEventListener("close", () => {
      requestGeneration++;
      currentKbTypes = [];
      const button = app.$("#reFetchKbBtn");
      if (button) window.WealthOperationFeedback.setButtonPending(button, false, "🔍 KB시세 조회");
    });

    async function fetchKbMarketPrice() {
      const nameInput = app.$("#reNameInput");
      const areaInput = app.$("#reExclusiveArea");
      const complexNoInput = app.$("#reKbComplexNo");
      const btn = app.$("#reFetchKbBtn");
      const resultBox = app.$("#reKbResultBox");
      const resultDetail = app.$("#reKbResultDetail");
      const typeSelectWrap = app.$("#reKbTypeSelectWrap");
      const typeSelect = app.$("#reKbTypeSelect");

      const name = (nameInput?.value || "").trim();
      if (!name) {
        alert("단지명(아파트명)을 먼저 입력해 주세요.");
        nameInput?.focus();
        return;
      }

      const area = Number(areaInput?.value || 0);
      const complexNo = (complexNoInput?.value || "").trim();

      const generation = ++requestGeneration;
      const isCurrent = () => generation === requestGeneration &&
        (nameInput?.value || "").trim() === name &&
        Number(areaInput?.value || 0) === area &&
        (complexNoInput?.value || "").trim() === complex;
      if (btn) window.WealthOperationFeedback.setButtonPending(btn, true, "⏳ 조회 중...");

      try {
        const res = await app.api(`/api/real-estates/kb-price?name=${encodeURIComponent(name)}&area=${area}&complex_no=${encodeURIComponent(complexNo)}`);
        if (!isCurrent()) return;
        if (!res.ok) {
          alert(res.message || "KB시세를 찾을 수 없습니다.");
          return;
        }

        if (complexNoInput) complexNoInput.value = res.complex_no;
        currentKbTypes = res.types || [];

        const matched = res.matched;
        if (resultBox) resultBox.style.display = "block";

        if (matched) {
          realEstateView.renderKbPriceDetail(resultDetail, res.complex_info?.name || name, matched);
          // 현재 시세에 자동 적용
          const currInput = app.$("#reCurrentPrice");
          if (currInput && (!currInput.value || Number(currInput.value) === 0 || confirm(`조회된 KB 일반평균가(₩${app.number(matched.deal_avg, 0)})를 현재 시세에 적용할까요?`))) {
            currInput.value = matched.deal_avg;
            app.updateKoreanCurrencyHint(currInput);
            calcRealEstatePreview();
          }
        }

        // 평형 선택 드롭다운 구성
        if (typeSelect && currentKbTypes.length > 1) {
          typeSelect.innerHTML = currentKbTypes.map((t, idx) => `
        <option value="${idx}" ${t === matched ? 'selected' : ''}>
          ${t.type_display} - 일반가 ₩${app.number(t.deal_avg, 0)}
        </option>
      `).join('');
          if (typeSelectWrap) typeSelectWrap.style.display = "block";
        } else if (typeSelectWrap) {
          typeSelectWrap.style.display = "none";
        }

      } catch (err) {
        if (!isCurrent()) return;
        alert("KB시세 조회 실패: " + (err.message || err));
      } finally {
        if (btn && generation === requestGeneration) window.WealthOperationFeedback.setButtonPending(btn, false, "🔍 KB시세 조회");
      }
    }

    return {fetchKbMarketPrice, getKbTypes: () => currentKbTypes};
  }
  window.WealthRealEstateMarketController = {create};
})();
