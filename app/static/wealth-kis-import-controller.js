(() => {
  'use strict';

  function create(app, shared) {
    const { window, document, brokerUI, html, number, getDashboard } = app;
    const {
      brokerImportSelectedItem,
      brokerPreviewStatusLabel,
      brokerRealizedDisplayRow,
      brokerRealizedFeedController,
      initNhRealizedUI,
      maskAccountDisplayLabel,
      realizedDestinationAccounts,
      renderBrokerImportPreviewDetails,
      setRealizedDestinationEmptyMessage,
      syncBrokerRowImportOptions,
    } = shared;

    const kisRealizedState = {
      status: null,
      configured: false,
      hasAccount: false,
      maskedAccount: '',
      accountScope: '',
      loading: false,
      importing: false,
      rows: [],
      selectionTokens: [],
      selectedIndices: new Set(),
      importedIndices: new Set(),
      importPreferences: new Map(),
      lastRequested: null,
      fetchedMarket: null,
      fetchedFromDate: null,
      fetchedToDate: null,
      fetchedAt: null,
      previewTicket: null,
      currentPreviewClassification: null,
    };
    const kisScreenController = window.WealthBrokerRealizedScreenController.create({
      document, brokerUI, state: kisRealizedState, prefix: 'kis', syncBrokerRowImportOptions,
      loadingButtonIds: ['btnCheckKisStatus', 'btnFetchKisFeed'],
      feedTable: {
        bodyId: 'kisTableBody', checkboxClass: 'kis-row-check',
        emptyMessage: '조회된 실현손익 내역이 없습니다.',
        beforeRender: () => {
          const selectAll = document.getElementById('kisSelectAll');
          if (selectAll) selectAll.checked = false;
        },
        adaptRow: (row, market) => brokerRealizedDisplayRow(row, {
          market, currency: market === 'us' ? 'USD' : 'KRW', kis: true, formatNumber: number,
        }),
        readIndex: target => parseInt(target.getAttribute('data-index'), 10),
        onUpdate: updateKisSelectionUI,
      },
    });

    function showKisMessage(msg, type = 'info') {
      return kisScreenController.showMessage(msg, type);
    }

    function hideKisMessage() {
      kisScreenController.hideMessage();
    }

    function updateKisStatusUI(text, stateClass) {
      brokerUI.renderBrokerState('kis', stateClass, text);
    }

    function setKisLoading(isLoading) {
      kisRealizedState.loading = isLoading;
      kisScreenController.renderLoading(isLoading);
    }

    function checkKisFormStale() {
      const staleEl = document.getElementById('kisStaleHint');
      if (!staleEl) return;

      if (!kisRealizedState.lastRequested || !kisRealizedState.rows || kisRealizedState.rows.length === 0) {
        brokerUI.renderStaleHint(staleEl.id, false);
        return;
      }

      const curMarket = document.getElementById('kisMarketSelect')?.value?.trim();
      const curFrom = document.getElementById('kisFromDate')?.value?.trim();
      const curTo = document.getElementById('kisToDate')?.value?.trim();

      const isStale = (
        curMarket !== kisRealizedState.fetchedMarket ||
        curFrom !== kisRealizedState.fetchedFromDate ||
        curTo !== kisRealizedState.fetchedToDate
      );

      brokerUI.renderStaleHint(staleEl.id, isStale, '조회 조건이 변경되었습니다. [한투 실현손익 조회]를 눌러 다시 조회하세요.');
    }

    function updateKisMetaUI() {
      const metaEl = document.getElementById('kisMeta');
      if (!metaEl) return;

      if (!kisRealizedState.lastRequested || !kisRealizedState.rows) {
        brokerUI.renderFeedMetadata(metaEl, null);
        checkKisFormStale();
        return;
      }

      const mktLabel = kisRealizedState.fetchedMarket === 'us' ? '해외주식 (USD)' : '국내주식 (KRW)';
      const fromDate = kisRealizedState.fetchedFromDate || '-';
      const toDate = kisRealizedState.fetchedToDate || '-';
      const count = kisRealizedState.rows.length;
      const timeStr = kisRealizedState.fetchedAt ? new Date(kisRealizedState.fetchedAt).toLocaleTimeString('ko-KR') : '';

      brokerUI.renderFeedMetadata(metaEl, `
    <span class="toss-wts-meta-item">조회 시장: <strong>${html(mktLabel)}</strong></span>
    <span class="toss-wts-meta-sep">·</span>
    <span class="toss-wts-meta-item">조회 기간: <strong>${html(fromDate)} ~ ${html(toDate)}</strong></span>
    ${timeStr ? `<span class="toss-wts-meta-sep">·</span><span class="toss-wts-meta-item">조회 시각: ${html(timeStr)}</span>` : ''}
    <span class="toss-wts-meta-sep">·</span>
    <span class="toss-wts-meta-item"><strong>${count}건</strong></span>
  `);
      checkKisFormStale();
    }

    async function checkKisStatus() {
      if (kisRealizedState.loading) return;
      setKisLoading(true);
      brokerUI.renderBrokerState('kis', 'checking', '상태 확인 중');
      try {
        const res = await fetch('/api/kis/status');
        if (!res.ok) {
          updateKisStatusUI('상태 확인 실패', 'error');
          showKisMessage('한국투자증권 연동 상태 확인에 실패했습니다.', 'error');
          return;
        }
        const data = await res.json();
        kisRealizedState.status = data;
        kisRealizedState.configured = !!data.configured;
        kisRealizedState.hasAccount = !!data.has_account;
        kisRealizedState.maskedAccount = data.masked_account || '';
        kisRealizedState.sourceAccountKey = data.source_account_key || '';
        kisRealizedState.sourceAccountLabel = data.source_account_label || data.masked_account || '';
        kisRealizedState.mappedDestAccountId = data.auto_selected_account_id || data.mapped_destination_account_id || '';

        if (!data.configured) {
          updateKisStatusUI('미설정 (API 키 필요)', 'action_required');
          showKisMessage('상단 [OpenAPI] 버튼에서 한국투자증권 AppKey와 AppSecret을 등록하세요.', 'warning');
        } else if (!data.has_account) {
          updateKisStatusUI('계좌 미등록', 'action_required');
          showKisMessage('상단 [OpenAPI] 버튼에서 한국투자증권 계좌번호를 등록하세요.', 'warning');
        } else {
          updateKisStatusUI(`계좌: ${maskAccountDisplayLabel(data.masked_account || '확인됨')}`, 'ready');
          hideKisMessage();
        }
      } catch (err) {
        updateKisStatusUI('연결 오류', 'error');
        showKisMessage('네트워크 오류가 발생했습니다.', 'error');
      } finally {
        setKisLoading(false);
      }
    }

    async function fetchKisRealizedFeed() {
      if (kisRealizedState.loading) return;
      hideKisMessage();

      const market = document.getElementById('kisMarketSelect')?.value?.trim() || 'kr';
      const fromDate = document.getElementById('kisFromDate')?.value?.trim();
      const toDate = document.getElementById('kisToDate')?.value?.trim();

      if (!fromDate || !toDate) {
        showKisMessage('시작일과 종료일을 모두 선택하세요.', 'warning');
        return;
      }
      if (fromDate > toDate) {
        showKisMessage('시작일은 종료일보다 이전이거나 같아야 합니다.', 'warning');
        return;
      }

      setKisLoading(true);
      try {
        const res = await fetch('/api/kis/realized-feed/fetch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ market, from_date: fromDate, to_date: toDate }),
        });

        if (res.status === 400 || res.status === 502) {
          const err = await res.json().catch(() => ({}));
          const msg = err.detail?.message || err.detail?.code || '조회 실패';
          showKisMessage(msg, 'error');
          renderKisFeedTable([], market, 'empty');
          return;
        }
        if (!res.ok) {
          showKisMessage(`조회 실패 (HTTP ${res.status})`, 'error');
          renderKisFeedTable([], market, 'empty');
          return;
        }

        const data = await res.json();
        brokerRealizedFeedController.applySuccessfulFeed(kisRealizedState, data.rows || [], data.selection_tokens || []);
        kisRealizedState.currentPreviewClassification = null;
        kisRealizedState.lastRequested = data.requested;
        kisRealizedState.fetchedMarket = data.market || market;
        kisRealizedState.fetchedFromDate = data.requested?.from_date || fromDate;
        kisRealizedState.fetchedToDate = data.requested?.to_date || toDate;
        kisRealizedState.fetchedAt = data.fetched_at || new Date().toISOString();

        renderKisFeedTable(kisRealizedState.rows, kisRealizedState.fetchedMarket, data.state);
        updateKisMetaUI();
        updateKisSelectionUI();

        if (kisRealizedState.rows.length === 0) {
          showKisMessage('해당 기간의 실현손익 내역이 없습니다.', 'info');
        }
      } catch (err) {
        showKisMessage('조회 중 네트워크 오류가 발생했습니다.', 'error');
      } finally {
        setKisLoading(false);
      }
    }

    function renderKisFeedTable(rows, market, state) {
      kisScreenController.renderFeedTable(rows, market);
    }

    function updateKisSelectionUI() {
      const selectAll = document.getElementById('kisSelectAll');
      const accountSelect = document.getElementById('kisDestinationAccount');

      populateKisDestinationAccounts();

      const count = kisRealizedState.selectedIndices.size;
      const hasAccount = !!accountSelect?.value;
      brokerUI.renderSelectionState({ badgeId: 'kisSelectedCountBadge', count,
        buttonId: 'btnKisImportSelected', disabled: count === 0 || !hasAccount });

      if (selectAll && kisRealizedState.rows) {
        const unimportedCount = kisRealizedState.rows.filter((_, idx) => !kisRealizedState.importedIndices.has(idx)).length;
        brokerUI.renderSelectAllState('kisSelectAll', unimportedCount > 0 && count === unimportedCount);
      }
      syncBrokerRowImportOptions(kisRealizedState);
    }

    function populateKisDestinationAccounts() {
      const dashboard = getDashboard();
      const select = document.getElementById('kisDestinationAccount');
      if (!select) return;

      const accounts = (dashboard && Array.isArray(dashboard.accounts))
        ? dashboard.accounts
        : (typeof window !== 'undefined' && Array.isArray(window.pnlState?.accounts) ? window.pnlState.accounts : []);

      const curVal = select.value;
      select.innerHTML = '<option value="">귀속 계좌 선택...</option>';

      const key = kisRealizedState.sourceAccountKey || '';
      const localMapped = key ? localStorage.getItem('kis_account_map_' + key) : null;
      const mappedId = kisRealizedState.mappedDestAccountId || localMapped;

      realizedDestinationAccounts(accounts, 'kis', kisRealizedState.status?.candidate_account_ids).forEach(acc => {
        const id = String(acc.id || '');
        const broker = acc.broker || '';
        const name = maskAccountDisplayLabel(acc.account_name || acc.name || `계좌 ${id}`);
        const owner = acc.owner ? ` (${acc.owner})` : '';
        const label = `[${broker}] ${name}${owner}`;

        const opt = document.createElement('option');
        opt.value = id;
        opt.textContent = label;
        select.appendChild(opt);
      });
      setRealizedDestinationEmptyMessage(select);

      // First use: DO NOT auto-select based on broker name or single account.
      // Require explicit choice unless a verified persistent mapping exists.
      if (curVal && Array.from(select.options).some(o => o.value === curVal)) {
        select.value = curVal;
      } else if (mappedId && Array.from(select.options).some(o => o.value === String(mappedId))) {
        select.value = String(mappedId);
      } else {
        select.value = '';
      }
    }

    function kisSelectedItems() {
      return brokerRealizedFeedController.selectedImportItems(kisRealizedState, brokerImportSelectedItem);
    }

    async function openKisImportPreview() {
      if (kisRealizedState.selectedIndices.size === 0) return;
      const accountSelect = document.getElementById('kisDestinationAccount');
      const accountId = accountSelect?.value;
      if (!accountId) {
        showKisMessage('귀속할 Wealth 계좌를 선택하세요.', 'warning');
        return;
      }

      const selectedItems = kisSelectedItems();
      if (selectedItems.length === 0) return;

      setKisLoading(true);
      try {
        const res = await fetch('/api/kis/realized-feed/import-preview', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            selected_items: selectedItems,
            account_id: accountId,
            market: kisRealizedState.fetchedMarket || 'kr',
          }),
        });

        if (!res.ok) {
          kisRealizedState.previewTicket = null;
          updateKisCommitButton();
          const err = await res.json().catch(() => ({}));
          showKisMessage(err.detail?.message || '미리보기 검증 실패', 'error');
          return;
        }

        const data = await res.json();
        kisRealizedState.previewTicket = data.preview_ticket;
        kisRealizedState.currentPreviewClassification = data;
        renderKisPreviewModal(data);
      } catch (err) {
        kisRealizedState.previewTicket = null;
        updateKisCommitButton();
        showKisMessage('미리보기 통신 오류', 'error');
      } finally {
        setKisLoading(false);
      }
    }

    function renderKisPreviewModal(data) {
      const overlay = document.getElementById('kisImportModalOverlay');
      if (!overlay) return;

      const counts = data.counts || { new: 0, already_imported: 0, possible_duplicate: 0, invalid: 0 };
      const dest = data.destination_account || {};

      brokerUI.renderPreviewSummary({
        counts, countIds: {
        new: 'kisModalCountNew', already_imported: 'kisModalCountAlready',
        possible_duplicate: 'kisModalCountDup', invalid: 'kisModalCountInvalid',
      },
        destinationId: 'kisModalDestAccountDisplay', destination: {
        accountText: `[${dest.broker || '한국투자증권'}] ${maskAccountDisplayLabel(dest.account_name || '-')}`,
        ownerText: dest.owner || '모두',
      },
        duplicate: { wrapId: 'kisDupOverrideWrap', checkboxId: 'kisIncludePossibleDuplicates',
          visible: counts.possible_duplicate > 0, presence: 'wrap' },
      });
      const itemsBody = document.getElementById('kisModalItemsBody');
      if (itemsBody) {
        const rowsHtml = (data.items || []).map(it => {
          const cand = it.candidate || it.row || {};
          const pnlVal = Number(cand.pnl !== undefined ? cand.pnl : (cand.profit_loss || 0));
          const pnlSign = pnlVal > 0 ? '+' : '';
          const pnlCls = pnlVal > 0 ? 'pos' : (pnlVal < 0 ? 'neg' : '');
          const nameVal = cand.name || cand.prdt_name || '-';
          const dateVal = cand.date || cand.trad_dt || '-';
          const qtyVal = cand.source_meta?.quantity ? Number(cand.source_meta.quantity).toLocaleString() : (cand.quantity ? Number(cand.quantity).toLocaleString() : '-');
          const curVal = cand.currency || (kisRealizedState.fetchedMarket === 'us' ? 'USD' : 'KRW');

          return `
        <tr>
          <td><span class="badge">${html(brokerPreviewStatusLabel(it.status))}</span></td>
          <td>${html(dateVal)}</td>
          <td><strong>${html(nameVal)}</strong></td>
          <td class="num">${qtyVal}</td>
          <td class="num ${pnlCls}">${pnlSign}${pnlVal.toLocaleString()} ${html(curVal)}</td>
        </tr>
      `;
        });
        itemsBody.innerHTML = rowsHtml.join('');
      }

      updateKisCommitButton();
      renderBrokerImportPreviewDetails(data, 'kisImportModalOverlay');
      brokerUI.setModalVisible('kisImportModalOverlay', true);
    }

    function updateKisCommitButton() {
      const commitBtn = document.getElementById('btnKisConfirmCommit');
      const dupCheck = document.getElementById('kisIncludePossibleDuplicates');
      const data = kisRealizedState.currentPreviewClassification;
      if (!commitBtn || !data) return;

      const counts = data.counts || {};
      const newCnt = Number(counts.new || 0);
      const dupCnt = Number(counts.possible_duplicate || 0);
      const includeDup = !!dupCheck?.checked;
      const eligibleCount = newCnt + (includeDup ? dupCnt : 0);

      commitBtn.textContent = `${eligibleCount}건 가져오기 완료`;
      brokerUI.setButtonDisabled('btnKisConfirmCommit', eligibleCount === 0 || !kisRealizedState.previewTicket || kisRealizedState.importing);
    }

    function closeKisImportModal() {
      brokerUI.setModalVisible('kisImportModalOverlay', false);
      kisRealizedState.currentPreviewClassification = null;
      kisRealizedState.previewTicket = null;
    }

    async function commitKisImport() {
      if (kisRealizedState.importing || !kisRealizedState.previewTicket) return;
      kisRealizedState.importing = true;
      updateKisCommitButton();

      const data = kisRealizedState.currentPreviewClassification;
      const accountId = data?.destination_account?.id || document.getElementById('kisDestinationAccount')?.value;
      const previewTicket = kisRealizedState.previewTicket;
      const dupCheck = document.getElementById('kisIncludePossibleDuplicates');
      const includePossibleDuplicates = !!dupCheck?.checked;

      const selectedItems = kisSelectedItems();

      setKisLoading(true);
      try {
        const res = await fetch('/api/kis/realized-feed/import', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            selected_items: selectedItems,
            account_id: accountId,
            preview_ticket: previewTicket,
            include_possible_duplicates: includePossibleDuplicates,
            market: kisRealizedState.fetchedMarket || 'kr',
          }),
        });

        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          showKisMessage(err.detail?.message || '가져오기 실패', 'error');
          return;
        }

        const result = await res.json();
        closeKisImportModal();

        kisRealizedState.selectedIndices.forEach(idx => {
          kisRealizedState.importedIndices.add(idx);
        });
        kisRealizedState.selectedIndices.clear();
        kisRealizedState.previewTicket = null;

        renderKisFeedTable(kisRealizedState.rows, kisRealizedState.fetchedMarket, 'ok');
        updateKisSelectionUI();

        showKisMessage(`한국투자증권 실현손익 ${result.imported}건을 성공적으로 Wealth 계좌에 가져왔습니다.`, 'success');

        if (typeof loadPnlRecords === 'function') {
          loadPnlRecords();
        }
        if (typeof fetchDashboard === 'function') {
          fetchDashboard();
        }
      } catch (err) {
        showKisMessage('가져오기 처리 중 네트워크 오류가 발생했습니다.', 'error');
      } finally {
        kisRealizedState.importing = false;
        setKisLoading(false);
        updateKisCommitButton();
        updateKisSelectionUI();
      }
    }

    function initKisRealizedUI() {
      const fromInput = document.getElementById('kisFromDate');
      const toInput = document.getElementById('kisToDate');
      const marketSelect = document.getElementById('kisMarketSelect');




      document.getElementById('kisSelectAll')?.addEventListener('change', (e) => {
        const checked = e.target.checked;
        if (kisRealizedState.rows) {
          kisRealizedState.rows.forEach((_, idx) => {
            if (!kisRealizedState.importedIndices.has(idx)) {
              if (checked) {
                kisRealizedState.selectedIndices.add(idx);
              } else {
                kisRealizedState.selectedIndices.delete(idx);
              }
            }
          });
          renderKisFeedTable(kisRealizedState.rows, kisRealizedState.fetchedMarket, 'ok');
          updateKisSelectionUI();
        }
      });

      document.getElementById('kisDestinationAccount')?.addEventListener('change', (e) => {
        const key = kisRealizedState.sourceAccountKey;
        const val = e.target.value;
        if (key && val) {
          localStorage.setItem('kis_account_map_' + key, val);
          kisRealizedState.mappedDestAccountId = val;
        }
        updateKisSelectionUI();
      });
      document.getElementById('btnKisImportSelected')?.addEventListener('click', openKisImportPreview);

      document.getElementById('btnKisModalClose')?.addEventListener('click', closeKisImportModal);
      document.getElementById('btnKisModalCancel')?.addEventListener('click', closeKisImportModal);
      document.getElementById('kisIncludePossibleDuplicates')?.addEventListener('change', updateKisCommitButton);
      document.getElementById('btnKisConfirmCommit')?.addEventListener('click', commitKisImport);

      marketSelect?.addEventListener('change', checkKisFormStale);
      fromInput?.addEventListener('input', checkKisFormStale);
      toInput?.addEventListener('input', checkKisFormStale);

      initNhRealizedUI();
    }

    return Object.freeze({
      kisRealizedState,
      showKisMessage,
      hideKisMessage,
      updateKisStatusUI,
      setKisLoading,
      checkKisFormStale,
      updateKisMetaUI,
      checkKisStatus,
      fetchKisRealizedFeed,
      renderKisFeedTable,
      updateKisSelectionUI,
      populateKisDestinationAccounts,
      kisSelectedItems,
      openKisImportPreview,
      renderKisPreviewModal,
      updateKisCommitButton,
      closeKisImportModal,
      commitKisImport,
      initKisRealizedUI,
    });
  }

  window.WealthKisImportController = Object.freeze({ create });
})();
