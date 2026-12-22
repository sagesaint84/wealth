(() => {
  'use strict';

  function create({ document, window, busy, toast, jsonRequestClient, invalidateAfterExternalWrite, loadLedger }) {
    // 엑셀/텍스트 일괄 가져오기
    async function uploadLedgerFile() {
      const fileInput = document.getElementById("ledgerFileInput");
      const file = fileInput?.files?.[0];
      const owner = document.getElementById("ledgerImportOwner")?.value || "모두";
      const uploadBtn = document.getElementById("ledgerFileUploadBtn");

      if (!file) {
        alert("업로드할 엑셀(.xlsx) 또는 CSV 파일을 선택해 주세요.");
        return;
      }

      const formData = new FormData();
      formData.append("file", file);
      formData.append("owner", owner);

      if (uploadBtn) busy(uploadBtn, true);

      try {
        const res = await fetch("/api/ledger/import-file", {
          method: "POST",
          body: formData,
          credentials: "include"
        });
        const result = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(result.detail || result.message || "파일 업로드에 실패했습니다.");

        document.getElementById("ledgerExcelDialog")?.close();
        if (fileInput) fileInput.value = "";
        const nameEl = document.getElementById("ledgerSelectedFileName");
        if (nameEl) nameEl.style.display = "none";
        if (uploadBtn) uploadBtn.style.display = "none";

        toast(result.message || "거래 내역을 성공적으로 가져왔습니다.");
        invalidateAfterExternalWrite();
        await loadLedger();
      } catch (err) {
        alert(`엑셀 파일 등록 오류: ${err.message}`);
      } finally {
        if (uploadBtn) busy(uploadBtn, false);
      }
    }

    async function processLedgerTextImport() {
      const text = document.getElementById("ledgerImportText")?.value.trim();
      const owner = document.getElementById("ledgerImportOwner")?.value || "모두";
      if (!text) {
        alert("가져올 거래내역 텍스트를 입력해 주세요.");
        return;
      }

      const lines = text.split("\n").map(l => l.trim()).filter(Boolean);
      let successCount = 0;

      for (const line of lines) {
        const parts = line.split(/[\t, ]+/);
        if (parts.length >= 3) {
          const dateVal = parts[0];
          const merchantVal = parts.slice(1, -1).join(" ");
          const rawAmt = parts[parts.length - 1].replace(/[^0-9.-]+/g, "");
          const amountVal = Math.abs(Number(rawAmt)) || 0;
          const isInc = line.includes("급여") || line.includes("입금") || line.includes("수익") || (Number(rawAmt) > 0 && line.includes("+"));

          if (dateVal && merchantVal && amountVal > 0) {
            try {
              await window.WealthOperationFeedback.requestJson(jsonRequestClient, "/api/ledger/transactions", "POST", {
                date: dateVal.length === 8 ? `${dateVal.slice(0,4)}-${dateVal.slice(4,6)}-${dateVal.slice(6,8)}` : dateVal,
                type: isInc ? "income" : "expense",
                amount: amountVal,
                category: isInc ? "급여/상여" : "식비/외식",
                owner,
                merchant: merchantVal,
              });
              successCount++;
            } catch (e) {}
          }
        }
      }

      document.getElementById("ledgerExcelDialog")?.close();
      toast(`${successCount}건의 거래 내역을 일괄 가져왔습니다.`);
      await loadLedger();
    }

    return { uploadLedgerFile, processLedgerTextImport };
  }

  window.WealthLedgerImportActions = Object.freeze({ create });
})();
