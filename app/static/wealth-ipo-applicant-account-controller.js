(() => {
  'use strict';

  function create({ source, escapeHtml, requestApi, refreshApplicantViews, openLinkedPnlRecord }) {
    async function hydrateApplicantAccountControls() {
      const wrapper = document.getElementById('ipoListWrapper');
      if (!wrapper) return;
      const controls = Array.from(wrapper.querySelectorAll('.ipo-applicant-account'));
      await Promise.all(controls.map(control => hydrateApplicantAccountControl(control)));
    }

    async function hydrateApplicantAccountControl(control) {
      if(control.dataset.hydrated)return;control.dataset.hydrated='true';
      const identity=source.getIdentity();
      const sameIdentity=()=>identity===(source.getIdentity());
      let controlRevision=source.currentRevision,pending=false;
      const acceptRevision=revision=>{controlRevision=revision;if(!sameIdentity())return false;source.setRevision(revision);return true;};
      const runMutation=async action=>{if(pending||!control.isConnected||!sameIdentity())return;pending=true;control.inert=true;try{await action();}finally{pending=false;control.inert=false;}};
      const ipoId = control.dataset.ipo;
      const owner = control.dataset.owner;
      const brokerSelect = control.querySelector('.ipo-applicant-broker');
      const accountSelect = control.querySelector('.ipo-applicant-account-select');
      const saveButton = control.querySelector('.ipo-applicant-account-save');
      const status = control.querySelector('.ipo-applicant-account-status');
      const allocationInput = control.querySelector('.ipo-allocation-quantity');
      const allocationSave = control.querySelector('.ipo-allocation-save');
      const allocationSummary = control.querySelector('.ipo-allocation-summary');
      const saleSelect = control.querySelector('.ipo-sale-candidate');
      const saleQuantity = control.querySelector('.ipo-sale-match-quantity');
      const saleLinkSave = control.querySelector('.ipo-sale-link-save');
      const saleLinks = control.querySelector('.ipo-sale-links');
      let currentMapping = source.userApplications[ipoId]?.applicants?.[owner] || null;
      try {
        const brokers = await window.WealthIpoApplicantApi.loadBrokers(ipoId);
        window.WealthIpoApplicantView.renderOptions(brokerSelect, brokers.map(item => ({ id: item.broker_id, label: item.display_name })), brokers.length ? '' : '증권사 정보 없음', escapeHtml);
        brokerSelect.disabled = brokers.length === 0;
        if (currentMapping && brokers.some(item => item.broker_id === currentMapping.broker_id)) {
          brokerSelect.value = currentMapping.broker_id;
        }
        let candidateGeneration=0;
        const reloadCandidates = async () => {
          const generation=++candidateGeneration;
          const broker = brokerSelect.value;
          if (!broker) return;
          accountSelect.disabled = true;
          saveButton.disabled = true;
          const remap = Boolean(currentMapping && currentMapping.broker_id !== broker);
          const result = await window.WealthIpoApplicantApi.loadAccountCandidates(ipoId, owner, broker, remap);
          if(!sameIdentity()||!control.isConnected||generation!==candidateGeneration||broker!==brokerSelect.value)return;
          window.WealthIpoApplicantView.renderOptions(accountSelect, window.WealthIpoApplicantModel.accountOptions(result.candidates), '계좌를 선택하세요', escapeHtml);
          const preferredId = currentMapping?.broker_id === result.broker_id ? currentMapping.account_id : result.auto_selected_account_id;
          if (preferredId) accountSelect.value = preferredId;
          accountSelect.disabled = (result.candidates || []).length === 0 || result.resolution_status === 'MAPPING_CONFLICT';
          saveButton.disabled = !accountSelect.value || result.resolution_status === 'MAPPING_CONFLICT';
          saveButton.textContent = currentMapping ? '계좌 변경' : '계좌 연결';
          window.WealthIpoApplicantView.renderAccountStatus(status, result.resolution_status);
        };
        brokerSelect.addEventListener('change', () => reloadCandidates().catch(() => { status.textContent = '계좌 후보를 불러오지 못했습니다'; }));
        accountSelect.addEventListener('change', () => { saveButton.disabled = !accountSelect.value; });
        saveButton.addEventListener('click', () => runMutation(async () => {
          saveButton.disabled = true;
          try {
            const isRemap = Boolean(currentMapping);
            if (isRemap && !window.confirm('현재 연결된 청약 계좌를 변경하시겠습니까?')) return;
            const endpoint = isRemap
              ? `/api/ipo/applications/${encodeURIComponent(ipoId)}/applicants/${encodeURIComponent(owner)}/account/remap`
              : `/api/ipo/applications/${encodeURIComponent(ipoId)}/applicants/${encodeURIComponent(owner)}/account`;
            const payload = { broker: brokerSelect.value, account_id: accountSelect.value, revision: controlRevision };
            if (isRemap) payload.expected_current_account_id = currentMapping.account_id;
            const response = await fetch(endpoint, {
              method: 'PUT', headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(payload),
            });
            if (!response.ok) throw new Error('account mapping rejected');
            const result = await response.json();
            if(!acceptRevision(result.revision))return;
            source.userApplications[ipoId] = source.userApplications[ipoId] || {};
            source.userApplications[ipoId].applicants = source.userApplications[ipoId].applicants || {};
            currentMapping = { broker_id: result.broker_id, account_id: result.account_id };
            source.userApplications[ipoId].applicants[owner] = currentMapping;
            saveButton.textContent = '계좌 변경';
            status.textContent = isRemap ? '계좌 변경됨' : '계좌 연결됨';
            await refreshApplicantViews(ipoId);
          } catch (err) {
            status.textContent = '계좌 연결에 실패했습니다';
          } finally {
            saveButton.disabled = !accountSelect.value;
          }
        }));
        const loadAllocation = async () => {
          if (!currentMapping) return;
          const result = await window.WealthIpoApplicantApi.loadAllocation(ipoId, owner);
          if (!result) return;
          const allocation = result.allocation;
          allocationInput.disabled = false;
          allocationSave.disabled = false;
          if (allocation) {
            allocationInput.value = allocation.quantity;
            window.WealthIpoApplicantView.renderAllocationSummary(allocationSummary, window.WealthIpoApplicantModel.allocationSummary(allocation, result.has_dangling_links));
            window.WealthIpoApplicantView.renderSaleLinks(saleLinks, window.WealthIpoApplicantModel.saleLinks(result.links), escapeHtml);
            saleLinks.querySelectorAll('.ipo-pnl-detail').forEach(button=>button.addEventListener('click',async()=>{
              const identity=source.getIdentity();
              button.disabled=true;
              try{
                const result=await requestApi(`/api/realized-pnl?owner=${encodeURIComponent(owner)}&year=all&trade_type=all`);
                if(identity!==(source.getIdentity())||!control.isConnected)return;
                const record=(result.records||[]).find(record=>String(record.id)===button.dataset.pnlRecordId&&record.owner===owner);
                if(!record)throw Error('연결된 실현손익 기록을 확인하지 못했습니다.');
                await openLinkedPnlRecord(record);
              }catch(error){allocationSummary.textContent=error.message;}
              finally{button.disabled=false;}
            }));
            saleLinks.querySelectorAll('.ipo-sale-unlink').forEach(button => button.addEventListener('click', () => runMutation(async () => {
              if (!window.confirm('이 매도 기록과 공모주 배정의 연결을 해제하시겠습니까?\n실현손익 기록 자체는 삭제되지 않습니다.')) return;
              try {
                const response = await fetch(`/api/ipo/applications/${encodeURIComponent(ipoId)}/applicants/${encodeURIComponent(owner)}/allocation/links/${encodeURIComponent(button.dataset.pnlRecordId)}`, {
                  method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ revision: controlRevision }),
                });
                if (!response.ok) throw new Error('sale unlink rejected');
                const result = await response.json(); if(!acceptRevision(result.revision))return; await refreshApplicantViews(ipoId);
              } catch (err) { allocationSummary.textContent = '매도 연결 해제에 실패했습니다'; }
            })));
          } else allocationSummary.textContent = '공모가 기준 배정수량을 입력하세요';
          const sales = await window.WealthIpoApplicantApi.loadSaleCandidates(ipoId, owner);
          saleSelect.innerHTML = '<option value="">매도 후보 선택</option>' + sales.map(item => `<option value="${escapeHtml(item.pnl_record_id)}" data-available="${escapeHtml(item.available_quantity)}">${escapeHtml(item.date)} · ${escapeHtml(item.available_quantity)}주</option>`).join('');
          saleSelect.disabled = !allocation || sales.length === 0;
          saleQuantity.disabled = saleSelect.disabled;
          saleLinkSave.disabled = saleSelect.disabled;
        };
        allocationSave.addEventListener('click', () => runMutation(async () => {
          try {
            const response = await fetch(`/api/ipo/applications/${encodeURIComponent(ipoId)}/applicants/${encodeURIComponent(owner)}/allocation`, {
              method: 'PUT', headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ quantity: allocationInput.value, revision: controlRevision }),
            });
            if (!response.ok) throw new Error('allocation rejected');
            const result = await response.json(); if(!acceptRevision(result.revision))return; await refreshApplicantViews(ipoId);
          } catch (err) { allocationSummary.textContent = '배정수량 저장에 실패했습니다'; }
        }));
        saleSelect.addEventListener('change', () => {
          const option = saleSelect.options[saleSelect.selectedIndex];
          saleQuantity.value = option?.dataset.available || '';
          saleQuantity.max = option?.dataset.available || '';
        });
        saleLinkSave.addEventListener('click', () => runMutation(async () => {
          try {
            const response = await fetch(`/api/ipo/applications/${encodeURIComponent(ipoId)}/applicants/${encodeURIComponent(owner)}/allocation/links`, {
              method: 'POST', headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ pnl_record_id: saleSelect.value, matched_quantity: saleQuantity.value, revision: controlRevision }),
            });
            if (!response.ok) throw new Error('sale link rejected');
            const result = await response.json(); if(!acceptRevision(result.revision))return; await refreshApplicantViews(ipoId);
          } catch (err) { allocationSummary.textContent = '매도 연결에 실패했습니다'; }
        }));
        await reloadCandidates();
        await loadAllocation();
      } catch (err) {
        if (brokerSelect) brokerSelect.innerHTML = '<option value="">증권사 정보 없음</option>';
        if (status) status.textContent = '계좌 후보를 불러오지 못했습니다';
      }
    }

    return Object.freeze({ hydrateApplicantAccountControls, hydrateApplicantAccountControl });
  }

  window.WealthIpoApplicantAccountController = Object.freeze({ create });
})();
