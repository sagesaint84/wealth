(() => {
  "use strict";

  function create(app) {
    const familyView = window.WealthFamilyView.create({ document });
    let readGeneration = 0;
    let boundOwner = null;
    function renderFamilyMemberList(members) { familyView.renderFamilyMemberList(members); }

    function setReadStatus(state) {
      const status = document.getElementById('familyMemberStatus');
      const label = document.getElementById('familyMemberStatusText');
      const retry = document.getElementById('familyMemberRetry');
      if (!status || !label || !retry) return;
      status.hidden = !state;
      label.textContent = state === 'loading' ? '구성원을 조회하고 있습니다.' : state === 'error' ? '가족 목록을 불러오지 못했습니다.' : '';
      retry.hidden = state !== 'error';
    }

    async function loadFamilyMembers({ manager = false } = {}) {
      const session = window.WealthAuthSession;
      const owner = session?.capture();
      if (session && !owner) return;
      if (owner && owner !== boundOwner) {
        boundOwner = owner;
        owner.signal?.addEventListener('abort', () => {
          ++readGeneration;
          boundOwner = null;
          document.getElementById('familyMemberList')?.replaceChildren();
          const dialog = document.getElementById('familyManagerDialog');
          if (dialog?.open) dialog.close();
          setReadStatus(null);
        }, { once: true });
      }
      const generation = ++readGeneration;
      const current = () => generation === readGeneration && (!session || session.isCurrent(owner));
      if (manager) setReadStatus('loading');
      try {
        // A settings/import widget may have started this read before login
        // completed. Never reuse a request belonging to that earlier session.
        const res = await app.api('/api/family-members', { signal: owner?.signal, freshRead: true });
        if (!current()) return;
        const members = res.members || [];
        renderFamilyTabs(members);
        updateOwnerSelectOptions(members);
        if (manager || document.getElementById('familyManagerDialog')?.open) {
          renderFamilyMemberList(members);
          setReadStatus(null);
        }
      } catch (e) {
        if (!current() || e?.name === 'AbortError') return;
        if (manager || document.getElementById('familyManagerDialog')?.open) setReadStatus('error');
        else app.toast('가족 목록을 불러오지 못했습니다. 가족 관리에서 다시 조회해 주세요.', true);
      }
    }

    async function openFamilyManager() {
      const dlg = document.getElementById('familyManagerDialog');
      if (!dlg) return;
      const retry = document.getElementById('familyMemberRetry');
      if (retry) retry.onclick = () => loadFamilyMembers({ manager: true });
      if (!dlg.open) dlg.showModal();
      await loadFamilyMembers({ manager: true });
    }

    function updateOwnerSelectOptions(members) { familyView.updateOwnerSelectOptions(members); }
    function renderFamilyTabs(members) { familyView.renderFamilyTabs(members, app.currentOwner); }

    function refreshMemberViews(res) {
      ++readGeneration;
      setReadStatus(null);
      renderFamilyTabs(res.members || []);
      updateOwnerSelectOptions(res.members || []);
      renderFamilyMemberList(res.members || []);
    }

    async function addFamilyMember() {
      const input = document.getElementById('newMemberName');
      const name = (input?.value || '').trim();
      if (!name) { app.toast('이름을 입력해 주세요.', true); return; }
      try {
        const res = await window.WealthOperationFeedback.requestJson(app, '/api/family-members', 'POST', { name });
        app.toast(res.message || '추가했습니다.');
        if (input) input.value = '';
        refreshMemberViews(res);
      } catch(err) { app.toast(err.message, true); }
    }

    async function renameFamilyMember(renameBtn) {
      const row = renameBtn.closest('.family-member-row');
      const input = row?.querySelector('.family-member-name-input');
      const oldName = renameBtn.dataset.name;
      const newName = (input?.value || '').trim();
      if (!newName || newName === oldName) return;
      try {
        const res = await window.WealthOperationFeedback.requestJson(
          app, `/api/family-members/${encodeURIComponent(oldName)}`, 'PUT', { name: newName },
        );
        app.toast(res.message || '수정했습니다.');
        refreshMemberViews(res);
        await app.loadDashboard();
      } catch(err) { app.toast(err.message, true); }
    }

    async function deleteFamilyMember(deleteMemberBtn) {
      const name = deleteMemberBtn.dataset.name;
      if (!confirm(`'${name}' 구성원을 삭제할까요?\n연결된 계좌는 '모두'로 변경됩니다.`)) return;
      try {
        const res = await app.api(`/api/family-members/${encodeURIComponent(name)}`, { method: 'DELETE' });
        app.toast(res.message || '삭제했습니다.');
        refreshMemberViews(res);
        await app.loadDashboard();
      } catch(err) { app.toast(err.message, true); }
    }

    return {
      publicActions: {
        renderFamilyMemberList,
        openFamilyManager,
        loadFamilyMembers,
        updateOwnerSelectOptions,
        renderFamilyTabs,
      },
      actions: {
        addFamilyMember,
        renameFamilyMember,
        deleteFamilyMember,
      },
    };
  }

  window.WealthFamilyFeatureController = { create };
})();
