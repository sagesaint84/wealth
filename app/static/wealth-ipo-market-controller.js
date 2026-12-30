(() => {
  'use strict';

  function create({ source, renderIpoList, isHistoricalImportInFlight }) {
    let marketIpos = [];
    let canonicalMarketIpos = [];
    let marketSnapshotRevision = 0;
    let marketLoaded = false;
    let ipoLoadPending = null;
    let refreshInFlight = false;

    function setMarketIpos(items, { projection = false } = {}) {
      marketIpos = Array.isArray(items) ? items : [];
      if (!projection) {
        canonicalMarketIpos = marketIpos;
        window.WealthHomePreview?.write('ipo-market', '모두', {at:Date.now(), response:{
          ipos:marketIpos, applications:source.userApplications, familyMembers:source.familyMembers
        }});
        window.WealthDashboardDisplayPreview?.clear('ipoPanel');
        marketSnapshotRevision += 1;
        window.dispatchEvent(new CustomEvent('wealth:ipo-market-changed'));
      }
    }

    function loadIpoSchedule() {
      if (ipoLoadPending) return ipoLoadPending;
      const wrapper = document.getElementById('ipoListWrapper');
      if (!wrapper) return Promise.resolve();
      const revision = marketSnapshotRevision;
      const sessionOwner = window.WealthAuthSession?.capture();
      if (window.WealthAuthSession && !sessionOwner) return Promise.resolve();
      const currentSession = () => !window.WealthAuthSession || window.WealthAuthSession.isCurrent(sessionOwner);
      const preview = window.WealthHomePreview?.read('ipo-market', '모두');
      if (preview?.response) {
        source.userApplications = preview.response.applications || {};
        if (preview.response.familyMembers?.length) source.familyMembers = preview.response.familyMembers;
        setMarketIpos(preview.response.ipos, {projection:true});
        window.WealthDashboardDisplayPreview?.clear('ipoPanel');
        renderIpoList();
      }

      ipoLoadPending = (async () => {
        try {
          // 1. Fetch user applications and current revision
          const appRes = await fetch('/api/ipo/applications');
          if (!currentSession()) return;
          if (appRes.ok) {
            const appData = await appRes.json();
            if (!currentSession()) return;
            source.currentRevision = appData.revision || 0;
            source.userApplications = appData.applications || {};
            if (Array.isArray(appData.family_members) && appData.family_members.length > 0) {
              source.familyMembers = appData.family_members;
            }
          }

          // 2. Fetch canonical market IPO records
          const marketData = await window.fetchJson('/api/ipo/market', marketLoaded ? { cache: 'no-store' } : {});
          if (!currentSession()) return;
          marketLoaded = true;
          // A GET started before a successful refresh cannot replace its snapshot.
          if (revision !== marketSnapshotRevision) return;
          setMarketIpos(marketData.ipos);
          renderIpoList();
        } catch (err) {
          if (!currentSession()) return;
          if (revision !== marketSnapshotRevision) return;
          if (preview?.response) return;
          console.error('Failed to load IPO data:', err);
          const notice = document.createElement('p');
          notice.setAttribute('style', 'padding:24px;text-align:center;');
          window.WealthOperationFeedback.renderMessage(notice, '공모주 데이터를 불러오는 중 오류가 발생했습니다.', { className: 'empty-text' });
          wrapper.replaceChildren(notice);
        }
      })().finally(() => { ipoLoadPending = null; });
      return ipoLoadPending;
    }

    function setRefreshAlert(wrapper, text) {
      if (!wrapper) return;
      let message = wrapper.querySelector('.ipo-refresh-error');
      if (!text) {
        message?.remove();
        return;
      }
      if (!message) {
        message = document.createElement('p');
        window.WealthOperationFeedback.renderMessage(message, text, {
          className: 'empty-text ipo-refresh-error', ui: 'alert', role: 'alert',
        });
        wrapper.prepend(message);
      } else if (message.textContent !== text) {
        window.WealthOperationFeedback.renderMessage(message, text);
      }
    }

    async function refreshIpoSchedule() {
      if (refreshInFlight || isHistoricalImportInFlight()) return;
      const button = document.getElementById('ipoRefreshBtn');
      const historicalButton = document.getElementById('ipoHistoricalImportBtn');
      const wrapper = document.getElementById('ipoListWrapper');
      refreshInFlight = true;
      window.WealthOperationFeedback.setButtonPending(button, true, '갱신 중…', { ariaBusy: true });
      if (historicalButton) historicalButton.disabled = true;
      try {
        const data = await window.fetchJson('/api/ipo/market/refresh', { method: 'POST' });
        if (data?.refresh?.status === 'preserved' || !Array.isArray(data?.market?.ipos)) {
          throw new Error('IPO refresh did not return a market snapshot');
        }
        setMarketIpos(data.market.ipos);
        renderIpoList();
        const calendar = window.WealthCalendar;
        if (calendar?.isCalendarPanelActive?.()) await calendar.loadCalendar();
        setRefreshAlert(wrapper, data.refresh?.status === 'partial'
          ? '공모주 일정 동기화가 부분 성공했습니다. 확인하지 못한 일정은 기존 정보를 유지합니다.'
          : '');
      } catch (err) {
        console.error('Failed to refresh IPO market data:', err);
        setRefreshAlert(wrapper, '공모주 일정 동기화에 실패했습니다. 기존 데이터를 유지합니다.');
      } finally {
        refreshInFlight = false;
        window.WealthOperationFeedback.setButtonPending(button, false, '새로고침', { ariaBusy: false });
        if (historicalButton) historicalButton.disabled = false;
      }
    }

    async function setIpoScheduleExcluded(ipoId, excluded) {
      const latest = await fetch("/api/ipo/applications");
      if (!latest.ok) throw new Error("표시 설정을 읽지 못했습니다.");
      const state = await latest.json();
      const response = await fetch(`/api/ipo/visibility/${encodeURIComponent(ipoId)}`, {
        method: "PUT", headers: {"Content-Type": "application/json"},
        body: JSON.stringify({excluded, revision: state.revision})
      });
      if (!response.ok) throw new Error(response.status === 409 ? "다른 변경이 있습니다. 다시 시도해 주세요." : "일정 표시 설정 저장 실패");
      marketSnapshotRevision += 1;
      if (ipoLoadPending) await ipoLoadPending;
      await loadIpoSchedule();
      if (window.WealthCalendar) await window.WealthCalendar.loadCalendar();
    }

    return Object.freeze({
      setMarketIpos,
      getMarketIpos: () => marketIpos.slice(),
      getCanonicalMarketIpos: () => canonicalMarketIpos,
      loadIpoSchedule,
      refreshIpoSchedule,
      setIpoScheduleExcluded,
      isRefreshInFlight: () => refreshInFlight,
    });
  }

  window.WealthIpoMarketController = Object.freeze({ create });
})();
