(() => {
  'use strict';

  function create({ source, loadIpoSchedule }) {
    function attachCheckboxListeners(wrapper = document.getElementById('ipoListWrapper')) {
      if (!wrapper) return;

      // Member checkbox change
      wrapper.querySelectorAll('.ipo-member-chk').forEach(chk => {
        chk.addEventListener('change', async event => {
          const ipoId = chk.dataset.ipo;
          const card = chk.closest('.ipo-card');
          const checkedMembers = [];
          card.querySelectorAll('.ipo-member-chk').forEach(c => {
            if (c.dataset.ipo === ipoId && c.checked) checkedMembers.push(c.dataset.member);
          });

          await saveApplicationState(ipoId, checkedMembers, card);
        });
      });

      // '모두' checkbox change
      wrapper.querySelectorAll('.ipo-all-chk').forEach(allChk => {
        allChk.addEventListener('change', async event => {
          const ipoId = allChk.dataset.ipo;
          const card = allChk.closest('.ipo-card');
          const targetChecked = allChk.checked;

          const nextMembers = [];
          card.querySelectorAll('.ipo-member-chk').forEach(c => {
            if (c.dataset.ipo !== ipoId) return;
            c.checked = targetChecked;
            if (targetChecked) nextMembers.push(c.dataset.member);
          });
          allChk.indeterminate = false;

          await saveApplicationState(ipoId, nextMembers, card);
        });
      });
    }

    const applicationSaves=new WeakSet();
    async function saveApplicationState(ipoId, appliedOwners, cardElement) {
      const identity=source.getIdentity();
      if(applicationSaves.has(cardElement))return;
      applicationSaves.add(cardElement);cardElement.inert=true;
      try {
        const res = await fetch(`/api/ipo/applications/${encodeURIComponent(ipoId)}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            applied_owners: appliedOwners,
            revision: Number(cardElement.dataset.applicationRevision),
          }),
        });

        if(identity!==(source.getIdentity()))return;
        if (res.status === 409) {
          alert('다른 화면이나 기기에서 청약 신청 정보가 변경되었습니다. 최신 정보를 불러옵니다.');
          await loadIpoSchedule();
          return;
        }

        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.detail || `Server returned HTTP ${res.status}`);
        }

        const data = await res.json();
        source.setRevision(data.revision);cardElement.dataset.applicationRevision=String(data.revision);
        source.userApplications[ipoId] = {
          ipo_id: ipoId,
          target_owners: data.target_owners,
          applied_owners: data.applied_owners,
          target_frozen_at: data.target_frozen_at,
          updated_at: data.updated_at,
          state: data.state,
          all_applied: data.all_applied,
          applicants: source.userApplications[ipoId]?.applicants || {},
        };

        // Update the '모두' checkbox state in UI
        const allChk = [...cardElement.querySelectorAll('.ipo-all-chk')].find(c => c.dataset.ipo === ipoId);
        if (allChk) {
          allChk.checked = data.all_applied;
          allChk.indeterminate = data.state === 'some';
        }

        // Notify other modules (e.g. Calendar detail)
        window.dispatchEvent(new CustomEvent('wealth-ipo-app-updated', {
          detail: { ipo_id: ipoId, revision: data.revision, applications: source.userApplications },
        }));
      } catch (err) {
        console.error('Failed to update IPO application:', err);
        alert(`신청 상태 저장 실패: ${err.message}`);
        await loadIpoSchedule();
      } finally { applicationSaves.delete(cardElement);cardElement.inert=false; }
    }

    return Object.freeze({ attachCheckboxListeners, saveApplicationState });
  }

  window.WealthIpoApplicationController = Object.freeze({ create });
})();
