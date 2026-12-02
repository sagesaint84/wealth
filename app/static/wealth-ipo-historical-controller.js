(() => {
  'use strict';

  function create({ setMarketIpos, isRefreshInFlight, schedule }) {
    const { renderIpoList } = schedule;

    let historicalImportInFlight = false;
    let historicalImportTicket = null;
    let historicalImportCanCommit = false;

    function setHistoricalImportBusy(busy, phase = '') {
      historicalImportInFlight = busy;
      const openButton = document.getElementById('ipoHistoricalImportBtn');
      const previewButton = document.getElementById('ipoHistoricalPreviewBtn');
      const commitButton = document.getElementById('ipoHistoricalCommitBtn');
      const fileInput = document.getElementById('ipoHistoricalImportFile');

      if (openButton) openButton.disabled = busy || isRefreshInFlight();
      if (fileInput) fileInput.disabled = busy;

      if (previewButton) {
        previewButton.disabled = busy;
        if (busy) {
          previewButton.setAttribute('aria-busy', 'true');
          previewButton.textContent = phase === 'preview' ? '조회 중…' : '미리보기';
        } else {
          previewButton.removeAttribute('aria-busy');
          previewButton.textContent = '미리보기';
        }
      }

      if (commitButton) {
        commitButton.disabled = busy || !historicalImportCanCommit;
        if (busy && phase === 'commit') {
          commitButton.setAttribute('aria-busy', 'true');
          commitButton.textContent = '반영 중…';
        } else {
          commitButton.removeAttribute('aria-busy');
          commitButton.textContent = '확인 후 반영';
        }
      }
    }

    function openHistoricalImportDialog() {
      if (isRefreshInFlight() || historicalImportInFlight) return;
      const dialog = document.getElementById('ipoHistoricalImportDialog');
      const preview = document.getElementById('ipoHistoricalImportPreview');
      const commit = document.getElementById('ipoHistoricalCommitBtn');
      const input = document.getElementById('ipoHistoricalImportFile');
      historicalImportTicket = null;
      historicalImportCanCommit = false;
      if (preview) preview.replaceChildren();
      if (input) input.value = '';
      if (commit) commit.disabled = true;
      dialog?.showModal();
    }

    async function previewHistoricalImport() {
      if (historicalImportInFlight || isRefreshInFlight()) return;
      const input = document.getElementById('ipoHistoricalImportFile');
      const commit = document.getElementById('ipoHistoricalCommitBtn');
      const file = input?.files?.[0];
      if (!file) {
        window.WealthIpoHistoricalPreviewView.renderMessage('파일을 선택해 주세요.');
        return;
      }

      historicalImportTicket = null;
      historicalImportCanCommit = false;
      if (commit) commit.disabled = true;

      const data = new FormData();
      data.append('file', file);
      setHistoricalImportBusy(true, 'preview');

      try {
        const response = await fetch('/api/ipo/historical-import/preview', {
          method: 'POST',
          body: data,
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(payload?.detail?.message || '미리보기에 실패했습니다.');
        }

        historicalImportTicket = payload.preview_ticket || null;
        const s = payload.summary || {};
        historicalImportCanCommit = Boolean(
          historicalImportTicket && ((s.new || 0) + (s.enrichable || 0) > 0)
        );
        window.WealthIpoHistoricalPreviewView.render(payload);
      } catch (err) {
        historicalImportTicket = null;
        historicalImportCanCommit = false;
        window.WealthIpoHistoricalPreviewView.renderMessage(err?.message || '미리보기에 실패했습니다.');
      } finally {
        setHistoricalImportBusy(false);
      }
    }

    async function commitHistoricalImport() {
      if (!historicalImportTicket || !historicalImportCanCommit || historicalImportInFlight || isRefreshInFlight()) return;
      const confirmed = window.confirm(
        '미리보기에서 확인된 신규 및 안전하게 보완 가능한 과거 공모주만 반영합니다. 기존 값은 덮어쓰지 않습니다. 반영할까요?'
      );
      if (!confirmed) return;

      setHistoricalImportBusy(true, 'commit');
      try {
        const response = await fetch('/api/ipo/historical-import/commit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ preview_ticket: historicalImportTicket }),
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(payload?.detail?.message || '반영에 실패했습니다.');
        }

        if (Array.isArray(payload.market?.ipos)) setMarketIpos(payload.market.ipos);
        historicalImportTicket = null;
        historicalImportCanCommit = false;
        schedule.setFilterGroup('LISTED');
        schedule.setMonthExplicitlySelected(false);
        schedule.setHistoryInitialized(false);
        document.getElementById('ipoHistoricalImportDialog')?.close();
        renderIpoList();
      } catch (err) {
        historicalImportTicket = null;
        historicalImportCanCommit = false;
        window.WealthIpoHistoricalPreviewView.renderMessage(
          `${err?.message || '반영에 실패했습니다.'} 다시 미리보기를 실행해 주세요.`
        );
      } finally {
        setHistoricalImportBusy(false);
      }
    }

    return Object.freeze({
      openHistoricalImportDialog,
      previewHistoricalImport,
      commitHistoricalImport,
      isImportInFlight: () => historicalImportInFlight,
    });
  }

  window.WealthIpoHistoricalController = Object.freeze({ create });
})();
