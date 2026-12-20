(() => {
  'use strict';

  function create(app, shared, { isStatusCheckInFlight, checkTossWtsStatus, populateTossWtsDestinationAccounts }) {
    const { window, document, brokerUI, html, number, money, loadActualDividends, updateOverviewCardsAllTime,
      invalidateStartupReads, getOwner, getDividendYear, getDividendMode } = app;
    const { maskAccountDisplayLabel } = shared;

    // ── 토스 WTS 배당·이자 피드 (선택 가져오기) ───────────────────────────────────
    const tossWtsIncomeState = {
      loading: false,
      importing: false,
      rows: [],
      selectionTokens: [],
      selectedIndices: new Set(),
      importedIndices: new Set(),
      previewTicket: null,
      previewData: null,
      fetchedFromDate: null,
      fetchedToDate: null,
    };

    function showTossWtsIncomeMessage(message, type = 'info') { return brokerUI.showBrokerMessage('tossWtsIncomeMessage', message, type); }

    function setTossWtsIncomeLoading(loading) {
      tossWtsIncomeState.loading = loading;
      brokerUI.setButtonDisabled('btnFetchTossWtsIncome', loading);
      if (loading) brokerUI.setButtonDisabled('btnWtsIncomeImportSelected', true);
      if (!loading) updateTossWtsIncomeSelectionUI();
    }

    function tossWtsIncomeTypeLabel(type) {
      const labels = {
        dividend: '배당',
        distribution: '분배금',
        account_interest: '예탁금 이자',
      };
      return labels[type] || '기타';
    }

    function tossWtsIncomeAmount(value, currency) {
      if (value == null || value === '') return '—';
      const numberValue = Number(value);
      if (!Number.isFinite(numberValue)) return '—';
      return String(currency || '').toUpperCase() === 'USD'
        ? `$${number(numberValue, 2)}`
        : `₩${money(numberValue)}`;
    }

    function populateTossWtsIncomeAccounts() {
      populateTossWtsDestinationAccounts('wtsIncomeDestinationAccount', 'toss_wts_income', account => account.id || '');
    }

    function updateTossWtsIncomeMeta(data = null) {
      const el = document.getElementById('tossWtsIncomeMeta');
      if (!el) return;
      if (!data) {
        brokerUI.renderFeedMetadata(el, null);
        return;
      }
      const requested = data.requested || {};
      brokerUI.renderFeedMetadata(el, `
    <span class="toss-wts-meta-item">조회 기간: <strong>${html(requested.from_date || '-')} ~ ${html(requested.to_date || '-')}</strong></span>
    <span class="toss-wts-meta-sep">·</span>
    <span class="toss-wts-meta-item">거래원장 <strong>${Number(data.fetched || 0)}건</strong></span>
    <span class="toss-wts-meta-sep">·</span>
    <span class="toss-wts-meta-item">가져오기 대상 <strong>${Number(data.eligible || 0)}건</strong></span>
    <span class="toss-wts-meta-sep">·</span>
    <span class="toss-wts-meta-item">제외 ${Number(data.ignored || 0)}건 · 무효 ${Number(data.invalid || 0)}건</span>
  `);
    }

    function renderTossWtsIncomeTable() {
      const tbody = document.getElementById('tossWtsIncomeTableBody');
      if (!tbody) return;
      const rows = tossWtsIncomeState.rows || [];
      if (!rows.length) {
        tbody.innerHTML = brokerUI.brokerTableEmptyRow(8, '선택한 기간에 가져올 배당·이자 내역이 없습니다.');
        return;
      }
      tbody.innerHTML = rows.map((row, index) => {
        const imported = tossWtsIncomeState.importedIndices.has(index);
        const selected = tossWtsIncomeState.selectedIndices.has(index);
        const check = brokerUI.feedSelectionCell({
          index, selected, imported, checkboxClass: 'wts-income-row-cb',
          badgeClass: 'toss-wts-badge-imported', importedText: '처리됨',
        });
        const market = String(row.market || '').toUpperCase();
        const marketBadge = market === 'KR'
          ? '<span class="toss-wts-market-badge kr">국내</span>'
          : '<span class="toss-wts-market-badge us">해외</span>';
        const typeLabel = tossWtsIncomeTypeLabel(row.income_type);
        const typeClass = `income-${String(row.income_type || 'other').replace(/[^a-z_]/g, '')}`;
        const dateText = String(row.datetime || '').slice(0, 10);
        const currency = String(row.currency || '').toUpperCase();
        return `<tr>
      <td class="center">${check}</td>
      <td class="center">${html(dateText)}</td>
      <td class="center"><span class="toss-wts-income-type ${typeClass}">${html(typeLabel)}</span></td>
      <td class="center">${marketBadge}</td>
      <td><strong>${html(row.display_name || row.stock_name || '-')}</strong>${row.display_code ? ` <small class="muted">(${html(row.display_code)})</small>` : ''}</td>
      <td class="right">${tossWtsIncomeAmount(row.gross_amount, currency)}</td>
      <td class="right">${tossWtsIncomeAmount(row.tax, currency)}</td>
      <td class="right" style="font-weight:700;">${tossWtsIncomeAmount(row.net_amount, currency)}</td>
    </tr>`;
      }).join('');
      tbody.querySelectorAll('.wts-income-row-cb').forEach(cb => {
        cb.addEventListener('change', event => {
          const index = Number(event.target.dataset.index);
          if (event.target.checked) tossWtsIncomeState.selectedIndices.add(index);
          else tossWtsIncomeState.selectedIndices.delete(index);
          updateTossWtsIncomeSelectionUI();
        });
      });
    }

    function updateTossWtsIncomeSelectionUI() {
      const count = tossWtsIncomeState.selectedIndices.size;
      const account = document.getElementById('wtsIncomeDestinationAccount');
      brokerUI.renderSelectionState({ badgeId: 'wtsIncomeSelectedCountBadge', count,
        buttonId: 'btnWtsIncomeImportSelected',
        disabled: tossWtsIncomeState.loading || tossWtsIncomeState.importing || count === 0 || !account?.value });
      const selectAll = document.getElementById('wtsIncomeSelectAll');
      if (selectAll) {
        const available = tossWtsIncomeState.rows.filter((_, index) => !tossWtsIncomeState.importedIndices.has(index)).length;
        brokerUI.renderSelectAllState('wtsIncomeSelectAll', available > 0 && count === available, available === 0);
      }
    }

    function selectedTossWtsIncomeItems() {
      return Array.from(tossWtsIncomeState.selectedIndices).sort((a, b) => a - b).map(index => {
        const row = tossWtsIncomeState.rows[index];
        const selectionToken = tossWtsIncomeState.selectionTokens[index];
        return row && selectionToken ? { row, selection_token: selectionToken } : null;
      }).filter(Boolean);
    }

    async function fetchTossWtsIncomeFeed() {
      if (isStatusCheckInFlight() || tossWtsIncomeState.loading || tossWtsIncomeState.importing) return;
      const fromDate = document.getElementById('tossWtsIncomeFromDate')?.value?.trim();
      const toDate = document.getElementById('tossWtsIncomeToDate')?.value?.trim();
      if (!fromDate || !toDate || fromDate > toDate) {
        showTossWtsIncomeMessage('올바른 시작일과 종료일을 입력해주세요.', 'error');
        return;
      }
      shared.brokerRealizedFeedController.resetBrokerFeed(tossWtsIncomeState);
      const revision = tossWtsIncomeState.feedRevision;
      updateTossWtsIncomeMeta();
      closeTossWtsIncomeImportModal();
      updateTossWtsIncomeSelectionUI();
      setTossWtsIncomeLoading(true);
      const tbody = document.getElementById('tossWtsIncomeTableBody');
      if (tbody) tbody.innerHTML = brokerUI.brokerTableLoadingRow(8, '배당·이자 거래원장을 조회하는 중입니다...');
      showTossWtsIncomeMessage('토스 WTS 배당·이자를 조회하는 중입니다...', 'info');
      try {
        const response = await fetch('/api/toss-wts/income-feed/fetch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ from_date: fromDate, to_date: toDate }),
        });
        const payload = await response.json().catch(() => ({}));
        if (tossWtsIncomeState.feedRevision !== revision) return;
        if (!response.ok) {
          const code = payload?.detail?.code || payload?.code || response.status;
          if (response.status === 409) {
            showTossWtsIncomeMessage('WTS 런타임 확인이 필요합니다. 위의 [상태 확인] 버튼을 먼저 눌러주세요.', 'error');
          } else if (response.status === 403) {
            showTossWtsIncomeMessage('이 사용자에게는 토스 WTS 조회 권한이 없습니다.', 'error');
          } else {
            showTossWtsIncomeMessage(`배당·이자 조회에 실패했습니다. (${code})`, 'error');
          }
          if (tbody) tbody.innerHTML = brokerUI.brokerTableEmptyRow(8, '조회에 실패했습니다.');
          return;
        }
        const pairs = (payload.rows || []).map((row, index) => ({ row, token: (payload.selection_tokens || [])[index] || '' }));
        pairs.sort((a, b) => String(b.row?.datetime || '').localeCompare(String(a.row?.datetime || '')));
        tossWtsIncomeState.rows = pairs.map(item => item.row);
        tossWtsIncomeState.selectionTokens = pairs.map(item => item.token);
        tossWtsIncomeState.selectedIndices.clear();
        tossWtsIncomeState.importedIndices.clear();
        tossWtsIncomeState.previewTicket = null;
        tossWtsIncomeState.previewData = null;
        tossWtsIncomeState.fetchedFromDate = payload.requested?.from_date || fromDate;
        tossWtsIncomeState.fetchedToDate = payload.requested?.to_date || toDate;
        populateTossWtsIncomeAccounts();
        renderTossWtsIncomeTable();
        updateTossWtsIncomeSelectionUI();
        updateTossWtsIncomeMeta(payload);
        if (tossWtsIncomeState.rows.length) {
          showTossWtsIncomeMessage(`${tossWtsIncomeState.rows.length}건의 검증된 배당·이자 내역을 찾았습니다.`, 'success');
        } else {
          showTossWtsIncomeMessage('선택한 기간에 가져올 배당·이자 내역이 없습니다.', 'info');
        }
      } catch (error) {
        if (tossWtsIncomeState.feedRevision !== revision) return;
        if (tbody) tbody.innerHTML = brokerUI.brokerTableEmptyRow(8, '조회 중 네트워크 오류가 발생했습니다.');
        showTossWtsIncomeMessage('배당·이자 조회 중 네트워크 오류가 발생했습니다.', 'error');
      } finally {
        if (tossWtsIncomeState.feedRevision === revision) setTossWtsIncomeLoading(false);
      }
    }

    function renderTossWtsIncomePreviewModal(data) {
      const overlay = document.getElementById('wtsIncomeImportModalOverlay');
      if (!overlay) return;
      const counts = data.counts || {};
      const destination = data.destination_account || {};
      brokerUI.renderPreviewSummary({
        counts, countIds: {
        new: 'wtsIncomeCountNew', already_imported: 'wtsIncomeCountAlready',
        possible_duplicate: 'wtsIncomeCountDup', invalid: 'wtsIncomeCountInvalid',
      },
        formatCount: value => `${Number(value || 0)}건`,
        destinationId: 'wtsIncomeModalDestAccount', destination: {
        text: `${destination.broker || '토스증권'} - ${maskAccountDisplayLabel(destination.account_name || '')} (${destination.owner || '모두'})`,
      },
        accountFirst: true,
        duplicate: { wrapId: 'wtsIncomeDupOverrideWrap', checkboxId: 'wtsIncomeIncludePossibleDuplicates',
          visible: Number(counts.possible_duplicate || 0) > 0, presence: 'independent', resetFirst: true },
      });
      updateTossWtsIncomeCommitButton();
      brokerUI.setModalVisible('wtsIncomeImportModalOverlay', true);
    }

    async function openTossWtsIncomeImportPreview() {
      const accountId = document.getElementById('wtsIncomeDestinationAccount')?.value;
      const selectedItems = selectedTossWtsIncomeItems();
      if (!accountId) {
        showTossWtsIncomeMessage('귀속할 토스증권 Wealth 계좌를 선택해주세요.', 'error');
        return;
      }
      if (!selectedItems.length) {
        showTossWtsIncomeMessage('가져올 배당·이자 항목을 선택해주세요.', 'error');
        return;
      }
      const signature = JSON.stringify(selectedItems);
      const guard = shared.brokerRealizedFeedController.beginPreviewRequest(tossWtsIncomeState, () =>
        document.getElementById('wtsIncomeDestinationAccount')?.value === accountId &&
        JSON.stringify(selectedTossWtsIncomeItems()) === signature);
      setTossWtsIncomeLoading(true);
      try {
        const response = await fetch('/api/toss-wts/income-feed/import-preview', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ selected_items: selectedItems, account_id: accountId }),
        });
        const payload = await response.json().catch(() => ({}));
        if (!guard.isCurrent()) return;
        if (!response.ok) {
          tossWtsIncomeState.previewTicket = null;
          tossWtsIncomeState.previewData = null;
          showTossWtsIncomeMessage(`가져오기 미리보기에 실패했습니다. (${payload?.detail?.code || response.status})`, 'error');
          return;
        }
        tossWtsIncomeState.previewTicket = payload.preview_ticket;
        tossWtsIncomeState.previewData = payload;
        renderTossWtsIncomePreviewModal(payload);
      } catch (error) {
        if (!guard.isCurrent()) return;
        tossWtsIncomeState.previewTicket = null;
        tossWtsIncomeState.previewData = null;
        showTossWtsIncomeMessage('가져오기 미리보기 중 네트워크 오류가 발생했습니다.', 'error');
      } finally {
        if (guard.ownsRequest()) setTossWtsIncomeLoading(false);
      }
    }

    function updateTossWtsIncomeCommitButton() {
      const button = document.getElementById('btnWtsIncomeConfirmCommit');
      if (!button) return;
      const counts = tossWtsIncomeState.previewData?.counts || {};
      const includeDup = Boolean(document.getElementById('wtsIncomeIncludePossibleDuplicates')?.checked);
      const total = Number(counts.new || 0) + (includeDup ? Number(counts.possible_duplicate || 0) : 0);
      window.WealthOperationFeedback.setButtonPending(button, tossWtsIncomeState.importing || !tossWtsIncomeState.previewTicket || total <= 0, `${total}건 가져오기`);
    }

    function closeTossWtsIncomeImportModal() {
      shared.brokerRealizedFeedController.cancelImportPreview(tossWtsIncomeState);
      brokerUI.setModalVisible('wtsIncomeImportModalOverlay', false);
      tossWtsIncomeState.previewTicket = null;
      tossWtsIncomeState.previewData = null;
    }

    async function commitTossWtsIncomeImport() {
      if (tossWtsIncomeState.importing || !tossWtsIncomeState.previewTicket || !tossWtsIncomeState.previewData) return;
      const accountId = document.getElementById('wtsIncomeDestinationAccount')?.value;
      const selectedItems = selectedTossWtsIncomeItems();
      const includeDup = Boolean(document.getElementById('wtsIncomeIncludePossibleDuplicates')?.checked);
      const snapshot = shared.brokerRealizedFeedController.captureImportSelection(tossWtsIncomeState);
      tossWtsIncomeState.importing = true;
      setTossWtsIncomeLoading(true);
      updateTossWtsIncomeCommitButton();
      try {
        const response = await fetch('/api/toss-wts/income-feed/import', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            selected_items: selectedItems,
            account_id: accountId,
            preview_ticket: tossWtsIncomeState.previewTicket,
            include_possible_duplicates: includeDup,
          }),
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) {
          showTossWtsIncomeMessage(`배당·이자 가져오기에 실패했습니다. (${payload?.detail?.code || response.status})`, 'error');
          return;
        }
        // This import uses fetch directly, so it must also invalidate navigation
        // response handoffs before the normal post-import reload.
        invalidateStartupReads();
        shared.brokerRealizedFeedController.markSelectedRowsImported(tossWtsIncomeState, snapshot, payload);
        closeTossWtsIncomeImportModal();
        renderTossWtsIncomeTable();
        updateTossWtsIncomeSelectionUI();
        showTossWtsIncomeMessage(
          `${Number(payload.imported || 0)}건을 가져왔습니다. 이미 가져옴 ${Number(payload.already_imported || 0)}건, 중복 제외 ${Number(payload.possible_duplicate_skipped || 0)}건.`,
          'success',
        );
        if (typeof loadActualDividends === 'function') await loadActualDividends(getOwner(), getDividendYear());
        if (typeof updateOverviewCardsAllTime === 'function') await updateOverviewCardsAllTime(getOwner());
      } catch (error) {
        showTossWtsIncomeMessage('배당·이자 가져오기 중 네트워크 오류가 발생했습니다.', 'error');
      } finally {
        tossWtsIncomeState.importing = false;
        setTossWtsIncomeLoading(false);
        updateTossWtsIncomeCommitButton();
      }
    }

    function initTossWtsIncomeUI() {
      document.getElementById('btnCheckTossWtsIncomeStatus')?.addEventListener('click', checkTossWtsStatus);
      document.getElementById('btnFetchTossWtsIncome')?.addEventListener('click', fetchTossWtsIncomeFeed);
      const incomeSection = document.getElementById('tossWtsIncomeSection');
      if (incomeSection) {
        incomeSection.style.display = getDividendMode() === 'actual' ? 'flex' : 'none';
      }
      document.getElementById('wtsIncomeDestinationAccount')?.addEventListener('change', () => {
        shared.brokerRealizedFeedController.invalidateImportSelection(tossWtsIncomeState);
        closeTossWtsIncomeImportModal();
        updateTossWtsIncomeSelectionUI();
      });
      document.getElementById('wtsIncomeSelectAll')?.addEventListener('change', event => {
        tossWtsIncomeState.rows.forEach((_, index) => {
          if (!tossWtsIncomeState.importedIndices.has(index)) {
            if (event.target.checked) tossWtsIncomeState.selectedIndices.add(index);
            else tossWtsIncomeState.selectedIndices.delete(index);
          }
        });
        renderTossWtsIncomeTable();
        updateTossWtsIncomeSelectionUI();
      });
      document.getElementById('btnWtsIncomeImportSelected')?.addEventListener('click', openTossWtsIncomeImportPreview);
      document.getElementById('btnWtsIncomeModalClose')?.addEventListener('click', closeTossWtsIncomeImportModal);
      document.getElementById('btnWtsIncomeModalCancel')?.addEventListener('click', closeTossWtsIncomeImportModal);
      document.getElementById('wtsIncomeIncludePossibleDuplicates')?.addEventListener('change', updateTossWtsIncomeCommitButton);
      document.getElementById('btnWtsIncomeConfirmCommit')?.addEventListener('click', commitTossWtsIncomeImport);
      populateTossWtsIncomeAccounts();
    }

    return Object.freeze({
      tossWtsIncomeState,
      showTossWtsIncomeMessage,
      setTossWtsIncomeLoading,
      tossWtsIncomeTypeLabel,
      tossWtsIncomeAmount,
      populateTossWtsIncomeAccounts,
      updateTossWtsIncomeMeta,
      renderTossWtsIncomeTable,
      updateTossWtsIncomeSelectionUI,
      selectedTossWtsIncomeItems,
      fetchTossWtsIncomeFeed,
      renderTossWtsIncomePreviewModal,
      openTossWtsIncomeImportPreview,
      updateTossWtsIncomeCommitButton,
      closeTossWtsIncomeImportModal,
      commitTossWtsIncomeImport,
      initTossWtsIncomeUI,
    });
  }

  window.WealthTossWtsIncomeController = Object.freeze({ create });
})();
