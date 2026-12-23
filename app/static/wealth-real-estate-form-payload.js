(() => {
  'use strict';
  function read(reForm) {
          const fd = new FormData(reForm);
          const linkedLoanId = fd.get("linked_loan_ids");
          const linkedLoanIds = linkedLoanId ? [linkedLoanId] : [];

          const isJoint = Boolean(document.getElementById("reIsJointCheck")?.checked);
          const ownerships = [];
          if (isJoint) {
            document.querySelectorAll("#reJointRows .re-joint-row").forEach(row => {
              const mOwner = row.querySelector(".re-joint-owner-select")?.value;
              const mRatio = Number(row.querySelector(".re-joint-ratio-input")?.value || 0);
              if (mOwner && mRatio > 0) {
                ownerships.push({ owner: mOwner, ratio: mRatio });
              }
            });
          }

          const payload = {
            id: fd.get("id") || undefined,
            property_type: fd.get("property_type") || "own",
            owner: fd.get("owner") || "모두",
            name: fd.get("name") || "",
            dong_ho: fd.get("dong_ho") || "",
            address: fd.get("address") || "",
            is_joint_ownership: isJoint,
            ownerships: ownerships,
            purchase_price: Number(fd.get("purchase_price")) || 0,
            current_price: Number(fd.get("current_price")) || 0,
            deposit_amount: Number(fd.get("deposit_amount")) || 0,
            monthly_rent: Number(fd.get("monthly_rent")) || 0,
            contract_date: fd.get("contract_date") || "",
            expiry_date: fd.get("expiry_date") || "",
            exclusive_area: Number(fd.get("exclusive_area")) || 0,
            kb_complex_no: fd.get("kb_complex_no") || "",
            linked_loan_ids: linkedLoanIds,
            memo: fd.get("memo") || "",
          };

    return payload;
  }
  window.WealthRealEstateFormPayload = {read};
})();
