(() => {
  'use strict';

  function create({ source, dependencies }) {
    const { escapeHtml, formatMoney, renderApplicationControls, loadIpoSchedule } = dependencies;

    // Both entry points share the original application/account/allocation controls.
    let ipoDetailDialog = null;
    let detailEpoch = 0;
    let detailTrigger = null;

    function ensureIpoDetailDialog() {
      if (ipoDetailDialog) return;
      ipoDetailDialog = window.WealthDialogShell.ensure({
        id: 'ipoSharedDetailDialog',
        labelledBy: 'ipoSharedDetailTitle',
        onClose: () => {
          detailEpoch++;
          detailTrigger?.focus();
        },
      });
    }

    function closeDetailDialog() {
      ipoDetailDialog?.close();
    }

    function getOpenDetailIpoId() {
      return ipoDetailDialog?.open ? ipoDetailDialog.dataset.ipo : null;
    }

    window.addEventListener('wealth:role', () => {
      detailEpoch++;
      closeDetailDialog();
    });

    async function openIpoDetail(id, trigger = null) {
      if (typeof id !== 'string' || !id.trim()) return;
      ensureIpoDetailDialog();
      if (trigger) detailTrigger = trigger;
      const epoch = ++detailEpoch;
      const identity = source.getIdentity();
      ipoDetailDialog.dataset.ipo = id;
      ipoDetailDialog.innerHTML = '<div class="ipo-shared-detail"><div class="dialog-head"><h2 id="ipoSharedDetailTitle">공모주 자세히</h2><button type="button" class="button secondary" data-reload-ipo>다시 불러오기</button><button type="button" class="button secondary" data-close-ipo>닫기</button></div><div role="status"></div><div data-ipo-detail-content></div></div>';
      const status = ipoDetailDialog.querySelector('[role=status]');
      window.WealthOperationFeedback.renderMessage(status, '불러오는 중…');
      ipoDetailDialog.querySelector('[data-close-ipo]').onclick = closeDetailDialog;
      ipoDetailDialog.querySelector('[data-reload-ipo]').onclick = () => {
        if (window.confirm('입력값을 버리고 최신 상태를 다시 불러올까요?')) void openIpoDetail(id);
      };
      if (!ipoDetailDialog.open) ipoDetailDialog.showModal();
      try {
        const [marketResponse, appResponse] = await Promise.all([
          fetch('/api/ipo/market'),
          fetch('/api/ipo/applications'),
        ]);
        if (!marketResponse.ok || !appResponse.ok) throw Error('공모주 원본을 조회하지 못했습니다.');
        const [market, apps] = await Promise.all([marketResponse.json(), appResponse.json()]);
        if (!ipoDetailDialog.open || epoch !== detailEpoch || identity !== source.getIdentity()) return;
        const matches = (market.ipos || []).filter(ipo => ipo.ipo_id === id);
        if (matches.length !== 1) throw Error('공모주 원본 식별이 모호합니다. 저장할 수 없습니다.');
        const ipo = matches[0];
        source.currentRevision = apps.revision;
        source.userApplications = apps.applications || {};
        if (Array.isArray(apps.family_members)) source.familyMembers = apps.family_members;
        const app = source.userApplications[id] || {};
        const controls = renderApplicationControls(id, app);
        const content = ipoDetailDialog.querySelector('[data-ipo-detail-content]');
        content.innerHTML = `<article class="ipo-card ipo-shared-card" data-ipo-id="${escapeHtml(id)}" data-application-revision="${apps.revision}"><header class="ipo-detail-company"><h3>${escapeHtml(ipo.company_name)}</h3><dl class="ipo-detail-dates"><div><dt>청약 기간</dt><dd>${escapeHtml(ipo.subscription_start||'미정')} ~ ${escapeHtml(ipo.subscription_end||'미정')}</dd></div><div><dt>공모가</dt><dd>${formatMoney(ipo.final_offer_price)}원</dd></div><div><dt>${ipo.actual_listing_date?'실제 상장일':'상장 예정일'}</dt><dd>${escapeHtml(ipo.actual_listing_date||ipo.expected_listing_date||'미정')}</dd></div></dl></header><div class="ipo-family-members-row">${controls.memberCheckboxesHtml}</div><div class="ipo-applicant-accounts">${controls.applicantAccountsHtml}</div><button type="button" class="button secondary" data-ipo-pnl>실현손익 입력</button></article>`;
        content.querySelector('[data-ipo-pnl]').onclick = () => {
          closeDetailDialog();
          location.hash = '#pnl';
          const { openPnlRecordDialog } = dependencies;
          if (typeof openPnlRecordDialog === 'function') openPnlRecordDialog();
        };
        const { attachCheckboxListeners } = dependencies;
        attachCheckboxListeners(content);
        const { hydrateApplicantAccountControl } = dependencies;
        await Promise.all([...content.querySelectorAll('.ipo-applicant-account')].map(hydrateApplicantAccountControl));
        window.WealthOperationFeedback.renderMessage(status, '');
      } catch (error) {
        if (epoch === detailEpoch) window.WealthOperationFeedback.renderMessage(status, error.message);
      }
    }

    async function refreshApplicantViews(id) {
      const panel = document.getElementById('ipoPanel');
      if (panel && !panel.classList.contains('wealth-income-hidden')) await loadIpoSchedule();
      if (ipoDetailDialog?.open && ipoDetailDialog.dataset.ipo === id) await openIpoDetail(id);
      window.dispatchEvent(new CustomEvent('wealth-ipo-app-updated', {
        detail: { ipo_id: id, revision: source.currentRevision },
      }));
    }

    return Object.freeze({ openIpoDetail, refreshApplicantViews, closeDetailDialog, getOpenDetailIpoId });
  }

  window.WealthIpoDetailController = Object.freeze({ create });
})();
