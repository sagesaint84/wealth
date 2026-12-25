(() => {
  'use strict';

  // Confirmation checks local runtime material and authorization without starting login.
  let readinessInFlight = null;
  function ensureRuntimeReady() {
    if (!readinessInFlight) {
      readinessInFlight = (async () => {
        try {
          const response = await fetch('/api/toss-wts/feed/confirm', { method: 'POST', cache: 'no-store' });
          const data = await response.json().catch(() => ({}));
          return { confirmed: response.ok && data.confirmed === true,
            code: data.detail?.code || data.code || (response.ok ? 'CONFIRMATION_FAILED' : String(response.status)) };
        } catch {
          return { confirmed: false, code: 'NETWORK_ERROR' };
        }
      })().finally(() => { readinessInFlight = null; });
    }
    return readinessInFlight;
  }
  window.WealthTossWtsReadiness = Object.freeze({ ensureRuntimeReady });

  function create(app, shared) {
    const { window, document, brokerUI, html, number, money, getDashboard, loadDashboard, loadRealizedPnl, loadActualDividends, updateOverviewCardsAllTime, invalidateStartupReads, getOwner, getDividendYear, getDividendMode } = app;
    const {
      brokerImportSelectedItem,
      brokerRealizedDisplayRow,
      maskAccountDisplayLabel,
      renderBrokerImportPreviewDetails,
      syncBrokerRowImportOptions,
    } = shared;

    const tossWtsState = {
      status: null,
      confirmed: false,
      loading: false,
      rows: [],
      selectionTokens: [],
      selectedIndices: new Set(),
      importedIndices: new Set(),
      importPreferences: new Map(),
      previewTicket: null,
      lastRequested: null,    // { from_date, to_date, profit_rate_basis } from response.requested
      fetchedBasis: null,     // response.requested.profit_rate_basis
      fetchedFromDate: null,  // response.requested.from_date
      fetchedToDate: null,    // response.requested.to_date
      providerEffective: null, // actual range sent to the provider CLI
      fetchedAt: null,        // response.fetched_at
    };

    const statusButtonIds = ['btnCheckTossWtsStatus', 'btnCheckTossWtsIncomeStatus'];
    let statusCheckInFlight = false;

    const tossWtsScreenController = window.WealthBrokerRealizedScreenController.create({
      document, brokerUI, state: tossWtsState, prefix: 'tossWts', syncBrokerRowImportOptions,
      loadingButtonIds: [...statusButtonIds, 'btnFetchTossWtsFeed'],
      feedTable: {
        bodyId: 'tossWtsTableBody', checkboxClass: 'wts-row-cb', toss: true,
        emptyMessage: '선택한 기간에 조회된 실현손익 내역이 없습니다.',
        adaptRow: (row, basis) => brokerRealizedDisplayRow(row, {
          market: '', currency: basis, toss: true, formatNumber: number,
        }),
        shouldSyncRowOptions: (rows, status) => rows?.length && status !== 'error',
        readIndex: target => parseInt(target.dataset.index, 10),
        onUpdate: updateWtsSelectionUI,
      },
    });

    const {
      showMessage: showTossWtsMessage,
      hideMessage: hideTossWtsMessage,
      setLoading: setTossWtsLoading,
    } = tossWtsScreenController;

    function clearTossWtsFetchLoadingRow(message = '조회에 실패했습니다. 조건을 확인한 뒤 다시 시도하세요.') {
      const tbody = document.getElementById('tossWtsTableBody');
      if (!tbody || !tbody.querySelector('.toss-wts-loading')) return;
      brokerUI.renderRealizedTable({ body: tbody, rows: [], emptyMessage: message });
    }

    function updateTossWtsStatusUI(text, stateClass) {
      const semantic = stateClass === 'confirmed' ? 'ready' : stateClass === 'ready' || stateClass === 'action_required' ? 'action_required' : 'error';
      brokerUI.renderBrokerState('toss', semantic, text);
    }

    function checkTossWtsFormStale() {
      const staleEl = document.getElementById('tossWtsStaleHint');
      if (!staleEl) return;

      if (!tossWtsState.lastRequested || !tossWtsState.rows || tossWtsState.rows.length === 0) {
        brokerUI.renderStaleHint(staleEl.id, false);
        return;
      }

      const curFrom = document.getElementById('tossWtsFromDate')?.value?.trim();
      const curTo = document.getElementById('tossWtsToDate')?.value?.trim();
      const curBasis = document.getElementById('tossWtsBasisSelect')?.value;

      const isStale = (
        curFrom !== tossWtsState.fetchedFromDate ||
        curTo !== tossWtsState.fetchedToDate ||
        curBasis !== tossWtsState.fetchedBasis
      );

      brokerUI.renderStaleHint(staleEl.id, isStale, '조회 조건이 변경되었습니다. [WTS 조회]를 눌러 다시 조회하세요.');
    }

    function updateTossWtsMetaUI() {
      const metaEl = document.getElementById('tossWtsMeta');
      if (!metaEl) return;

      if (!tossWtsState.lastRequested || !tossWtsState.rows) {
        brokerUI.renderFeedMetadata(metaEl, null);
        checkTossWtsFormStale();
        return;
      }

      const basis = tossWtsState.fetchedBasis || 'KRW';
      const fromDate = tossWtsState.fetchedFromDate || '-';
      const toDate = tossWtsState.fetchedToDate || '-';
      const effectiveToDate = tossWtsState.providerEffective?.to_date || toDate;
      const effectiveRangeNote = effectiveToDate !== toDate
        ? `<span class="toss-wts-meta-sep">·</span><span class="toss-wts-meta-item">실제 조회 종료: <strong>${html(effectiveToDate)}</strong></span>`
        : '';
      const count = tossWtsState.rows.length;
      const timeStr = tossWtsState.fetchedAt ? new Date(tossWtsState.fetchedAt).toLocaleTimeString('ko-KR') : '';

      brokerUI.renderFeedMetadata(metaEl, `
    <span class="toss-wts-meta-item">조회 기간: <strong>${html(fromDate)} ~ ${html(toDate)}</strong></span>
    <span class="toss-wts-meta-sep">·</span>
    <span class="toss-wts-meta-item">수익률 기준: <strong>${html(basis)}</strong></span>
    ${effectiveRangeNote}
    ${timeStr ? `<span class="toss-wts-meta-sep">·</span><span class="toss-wts-meta-item">조회 시각: ${html(timeStr)}</span>` : ''}
    <span class="toss-wts-meta-sep">·</span>
    <span class="toss-wts-meta-item"><strong>${count}건</strong></span>
  `);
      checkTossWtsFormStale();
    }

    function showTossWtsCheckMessage(message, type) {
      showTossWtsMessage(message, type);
      showTossWtsIncomeMessage(message, type);
    }

    function setTossWtsStatusCheckLoading(loading) {
      statusCheckInFlight = loading;
      setTossWtsLoading(loading);
      for (const id of statusButtonIds) {
        window.WealthOperationFeedback.setButtonPending(
          document.getElementById(id), loading, loading ? '상태 확인 중…' : '상태 확인',
        );
      }
      window.WealthOperationFeedback.setButtonPending(document.getElementById('btnFetchTossWtsIncome'), loading);
    }

    async function checkTossWtsStatus() {
      if (tossWtsState.loading || tossWtsIncomeState.loading) return;
      tossWtsState.confirmed = false;
      tossWtsState.status = null;
      setTossWtsStatusCheckLoading(true);
      try {
        brokerUI.renderBrokerState('toss', 'checking', '상태 확인 중');
        showTossWtsCheckMessage('토스 WTS 연결과 런타임 상태를 확인하는 중입니다.', 'info');
        if (await checkTossWtsAdapter()) await confirmTossWtsRuntime();
      } finally {
        setTossWtsStatusCheckLoading(false);
      }
    }

    async function checkTossWtsAdapter() {
      try {
        const res = await fetch('/api/toss-wts/status');
        if (res.status === 403) {
          updateTossWtsStatusUI('권한 없음', 'error');
          showTossWtsCheckMessage('이 사용자에게는 토스 WTS 조회 권한이 없습니다.', 'error');
          return;
        }
        if (!res.ok) {
          updateTossWtsStatusUI('연결 상태 확인 불가', 'error');
          showTossWtsCheckMessage('토스 WTS 연결 상태를 확인할 수 없습니다.', 'error');
          return;
        }
        const data = await res.json();
        tossWtsState.status = data;
        if (data?.adapter_ready === true) return true;
        const errMap = {
          NOT_CONFIGURED: 'WTS 비활성',
          SESSION_MISSING: '세션 확인 필요',
        };
        const desc = errMap[data?.error_code] || '연결 상태 확인 불가';
        updateTossWtsStatusUI(desc, 'action_required');
        showTossWtsCheckMessage(`토스 WTS 상태: ${desc}`, 'error');
      } catch (err) {
        updateTossWtsStatusUI('연결 상태 확인 불가', 'error');
        showTossWtsCheckMessage('토스 WTS 상태 확인 중 네트워크 오류가 발생했습니다.', 'error');
      }
    }

    async function confirmTossWtsRuntime() {
      try {
        const res = await fetch('/api/toss-wts/feed/confirm', { method: 'POST' });
        if (res.status === 403) {
          updateTossWtsStatusUI('권한 없음', 'error');
          showTossWtsCheckMessage('이 사용자에게는 토스 WTS 조회 권한이 없습니다.', 'error');
          return;
        }
        if (res.status === 503) {
          updateTossWtsStatusUI('연결 상태 확인 불가', 'error');
          showTossWtsCheckMessage('토스 WTS 연동 런타임을 사용할 수 없습니다.', 'error');
          return;
        }
        if (!res.ok) {
          updateTossWtsStatusUI('런타임 확인 필요', 'action_required');
          showTossWtsCheckMessage('WTS 런타임 확인에 실패했습니다.', 'error');
          return;
        }
        const data = await res.json();
        if (data?.confirmed === true) {
          tossWtsState.confirmed = true;
          updateTossWtsStatusUI('런타임 확인 완료', 'confirmed');
          showTossWtsCheckMessage('WTS 로컬 런타임이 확인되었습니다. 실현손익 및 배당·이자 조회가 가능합니다.', 'success');
        } else {
          updateTossWtsStatusUI('런타임 확인 필요', 'action_required');
          showTossWtsCheckMessage('WTS 런타임 확인에 실패했습니다.', 'error');
        }
      } catch (err) {
        updateTossWtsStatusUI('연결 상태 확인 불가', 'error');
        showTossWtsCheckMessage('WTS 런타임 확인 중 네트워크 오류가 발생했습니다.', 'error');
      }
    }

    async function ensureTossWtsReady() {
      const result = await ensureRuntimeReady();
      tossWtsState.confirmed = result.confirmed;
      if (result.confirmed) {
        updateTossWtsStatusUI('런타임 확인 완료', 'confirmed');
      } else {
        const message = result.code === 'STATIC_AUTHORIZATION_FAILED'
          ? '이 사용자에게는 토스 WTS 조회 권한이 없습니다.'
          : '토스 WTS 런타임을 확인할 수 없습니다. 연결 설정과 세션을 확인해 주세요.';
        updateTossWtsStatusUI('런타임 확인 필요', 'action_required');
        showTossWtsCheckMessage(message, 'error');
      }
      return result.confirmed;
    }

    async function fetchTossWtsRealizedFeed() {
      if (tossWtsState.loading || tossWtsState.importing) return;
      const fromInput = document.getElementById('tossWtsFromDate');
      const toInput = document.getElementById('tossWtsToDate');
      const basisSelect = document.getElementById('tossWtsBasisSelect');
      const reqFromDate = fromInput?.value?.trim();
      const reqToDate = toInput?.value?.trim();
      const reqBasis = basisSelect?.value || 'KRW';

      if (!reqFromDate || !reqToDate) {
        showTossWtsMessage('시작일과 종료일을 입력해주세요.', 'error');
        return;
      }
      if (reqFromDate > reqToDate) {
        showTossWtsMessage('시작일은 종료일보다 이전이어야 합니다.', 'error');
        return;
      }

      if (!await ensureTossWtsReady()) return;
      if (tossWtsState.loading || tossWtsState.importing) return;
      shared.brokerRealizedFeedController.resetBrokerFeed(tossWtsState);
      const revision = tossWtsState.feedRevision;
      currentPreviewData = null;
      tossWtsState.lastRequested = null;
      renderTossWtsFeedTable([], reqBasis, 'ok');
      updateTossWtsMetaUI();
      updateWtsSelectionUI();
      setTossWtsLoading(true);
      const tbody = document.getElementById('tossWtsTableBody');
      if (tbody && (!tossWtsState.rows || tossWtsState.rows.length === 0)) {
        brokerUI.renderRealizedTable({ body: tbody, rows: [], status: 'loading' });
      }
      showTossWtsMessage('토스 WTS 실현손익을 조회하는 중입니다...', 'info');

      try {
        const res = await fetch('/api/toss-wts/realized-feed/fetch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            from_date: reqFromDate,
            to_date: reqToDate,
            profit_rate_basis: reqBasis,
          }),
        });

        if (tossWtsState.feedRevision !== revision) return;
        let errorCode = null;
        if (!res.ok) {
          try {
            const errorPayload = await res.json();
            errorCode = errorPayload?.detail?.code || errorPayload?.code || null;
          } catch (err) {
            errorCode = null;
          }
        }

        if (res.status === 403) {
          clearTossWtsFetchLoadingRow('조회 권한이 없습니다.');
          showTossWtsMessage('이 사용자에게는 토스 WTS 조회 권한이 없습니다.', 'error');
          updateTossWtsMetaUI();
          return;
        }
        if (res.status === 409) {
          clearTossWtsFetchLoadingRow('WTS 런타임 확인이 필요합니다.');
          showTossWtsMessage("WTS 세션 상태가 변경되었습니다. 다시 조회해 주세요.", 'error');
          updateTossWtsMetaUI();
          return;
        }
        if (res.status === 502 || res.status === 503) {
          const timezoneConflict = errorCode === 'TOSSCTL_DATE_TIMEZONE_CONFLICT';
          clearTossWtsFetchLoadingRow(timezoneConflict ? '오늘 데이터는 오전 9시 이후 조회할 수 있습니다.' : undefined);
          showTossWtsMessage(
            timezoneConflict
              ? 'WTS CLI 날짜 제한으로 오늘 데이터는 오전 9시 이후 조회할 수 있습니다.'
              : '토스 WTS 연동 런타임을 사용할 수 없습니다.',
            'error',
          );
          updateTossWtsMetaUI();
          return;
        }
        if (res.status === 400) {
          clearTossWtsFetchLoadingRow('조회 요청 조건이 유효하지 않습니다.');
          showTossWtsMessage('조회 요청 파라미터가 유효하지 않습니다.', 'error');
          updateTossWtsMetaUI();
          return;
        }
        if (!res.ok) {
          clearTossWtsFetchLoadingRow();
          showTossWtsMessage(`토스 WTS 조회 중 오류가 발생했습니다. (${res.status})`, 'error');
          updateTossWtsMetaUI();
          return;
        }

        const data = await res.json();
        if (tossWtsState.feedRevision !== revision) return;
        tossWtsState.lastRequested = data.requested || {
          from_date: reqFromDate,
          to_date: reqToDate,
          profit_rate_basis: reqBasis,
        };
        tossWtsState.fetchedBasis = tossWtsState.lastRequested.profit_rate_basis;
        tossWtsState.fetchedFromDate = tossWtsState.lastRequested.from_date;
        tossWtsState.fetchedToDate = tossWtsState.lastRequested.to_date;
        tossWtsState.providerEffective = data.provider_effective || {
          from_date: tossWtsState.fetchedFromDate,
          to_date: tossWtsState.fetchedToDate,
        };
        tossWtsState.fetchedAt = data.fetched_at;
        shared.brokerRealizedFeedController.applySuccessfulFeed(tossWtsState, data.rows || [], data.selection_tokens || []);

        if (data.date_compatibility?.adjusted) {
          showTossWtsMessage(
            `WTS CLI 날짜 제한으로 현재 ${tossWtsState.providerEffective.to_date}까지 조회했습니다. 오늘 데이터는 오전 9시 이후 조회할 수 있습니다.`,
            'info',
          );
        } else {
          hideTossWtsMessage();
        }
        populateWtsAccounts();
        renderTossWtsFeedTable(tossWtsState.rows, tossWtsState.fetchedBasis, 'ok');
        updateTossWtsMetaUI();
        updateWtsSelectionUI();
      } catch (err) {
        if (tossWtsState.feedRevision !== revision) return;
        clearTossWtsFetchLoadingRow();
        showTossWtsMessage('토스 WTS 조회 중 네트워크 오류가 발생했습니다.', 'error');
        updateTossWtsMetaUI();
      } finally {
        if (tossWtsState.feedRevision === revision) {
          setTossWtsLoading(false);
          updateWtsSelectionUI();
        }
      }
    }

    function updateWtsSelectionUI() {
      const destSelect = document.getElementById('wtsDestinationAccount');
      const count = tossWtsState.selectedIndices ? tossWtsState.selectedIndices.size : 0;
      brokerUI.renderSelectionState({ badgeId: 'wtsSelectedCountBadge', count,
        buttonId: 'btnWtsImportSelected', disabled: tossWtsState.loading || tossWtsState.importing || count === 0 || !destSelect?.value });
      const selectAll = document.getElementById('wtsSelectAll');
      if (selectAll && tossWtsState.rows) {
        const importableCount = tossWtsState.rows.filter((_, idx) => !tossWtsState.importedIndices.has(idx)).length;
        brokerUI.renderSelectAllState('wtsSelectAll', importableCount > 0 && count === importableCount, importableCount === 0);
      }
      syncBrokerRowImportOptions(tossWtsState);
    }

    function populateTossWtsDestinationAccounts(selectId, workflow, optionValue) {
      const dashboard = getDashboard();
      const select = document.getElementById(selectId);
      if (!select) return;

      const accounts = ((dashboard && dashboard.accounts) || []).filter(account => {
        const broker = String(account.broker || '').trim().toLowerCase();
        return broker.includes('토스') || broker.includes('toss');
      });

      const currentVal = select.value;

      const entries = accounts.map(acc => {
        const broker = acc.broker || '토스증권';
        const name = maskAccountDisplayLabel(acc.account_name || acc.name || '계좌');
        const owner = acc.owner ? ` (${acc.owner})` : '';
        return { value: optionValue(acc), label: `${broker} - ${name}${owner}` };
      });
      window.WealthSelectOptionsView.replace(select, entries, '토스증권 계좌를 선택하세요');

      if (currentVal && accounts.some(a => String(a.id) === currentVal)) {
        select.value = currentVal;
      } else {
        select.value = '';
      }
      window.WealthTransactionDefaults?.restoreImportSelection(select, workflow, accounts);
    }

    function populateWtsAccounts() {
      populateTossWtsDestinationAccounts('wtsDestinationAccount', 'toss_wts_realized', account => account.id ?? '');
    }

    let currentPreviewData = null;

    async function openWtsImportPreview() {
      const destSelect = document.getElementById('wtsDestinationAccount');
      const destAccountId = destSelect?.value;
      if (!destAccountId) {
        showTossWtsMessage('귀속할 Wealth 계좌를 선택해주세요.', 'error');
        return;
      }
      if (!tossWtsState.selectedIndices || tossWtsState.selectedIndices.size === 0) {
        showTossWtsMessage('추가할 실현손익 항목을 선택해주세요.', 'error');
        return;
      }

      const selectedItems = shared.brokerRealizedFeedController.selectedImportItems(tossWtsState, brokerImportSelectedItem);

      const signature = JSON.stringify(selectedItems);
      return shared.brokerRealizedFeedController.previewDirectImport({
        state: tossWtsState,
        isCurrent: () => document.getElementById('wtsDestinationAccount')?.value === destAccountId &&
          JSON.stringify(shared.brokerRealizedFeedController.selectedImportItems(tossWtsState, brokerImportSelectedItem)) === signature,
        request: () => fetch('/api/toss-wts/realized-feed/import-preview', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            selected_items: selectedItems,
            account_id: destAccountId,
            profit_rate_basis: tossWtsState.fetchedBasis || 'KRW',
          }),
        }),
        setLoading: setTossWtsLoading,
        updateCommitButton: updateWtsCommitButton,
        showMessage: showTossWtsMessage,
        responseError: (error, status) => `가져오기 미리보기 실패: ${error.detail?.message || error.detail?.code || status}`,
        requestError: '가져오기 미리보기 중 네트워크 오류가 발생했습니다.',
        invalidateResponseTicket() {
          if (currentPreviewData) currentPreviewData.preview_ticket = null;
        },
        acceptPreview(data) {
          currentPreviewData = data;
          tossWtsState.previewTicket = data.preview_ticket;
          renderWtsImportModal(data);
        },
      });
    }

    function renderWtsImportModal(data) {
      const overlay = document.getElementById('wtsImportModalOverlay');
      if (!overlay) return;

      const counts = data.counts || { new: 0, already_imported: 0, possible_duplicate: 0, invalid: 0 };
      const destAcc = data.destination_account || {};
      const destText = `${destAcc.broker || ''} - ${maskAccountDisplayLabel(destAcc.account_name || '')} (${destAcc.owner || '모두'})`;

      brokerUI.renderPreviewSummary({
        counts, countIds: {
        new: 'wtsCountNew', already_imported: 'wtsCountAlready',
        possible_duplicate: 'wtsCountDup', invalid: 'wtsCountInvalid',
      },
        formatCount: value => `${value}건`,
        destinationId: 'wtsModalDestAccountName', destination: { text: destText },
        accountFirst: true,
        duplicate: { wrapId: 'wtsDupOverrideWrap', checkboxId: 'wtsIncludePossibleDuplicates',
          visible: counts.possible_duplicate > 0, presence: 'both', resetFirst: true },
      });
      window.WealthBrokerImportPreviewScreenController.showPreview({
        brokerUI, data, overlayId: 'wtsImportModalOverlay',
        updateCommitButton: updateWtsCommitButton,
        renderDetails: renderBrokerImportPreviewDetails,
      });
    }

    function updateWtsCommitButton() {
      const commitBtn = document.getElementById('btnWtsConfirmCommit');
      const dupCheckbox = document.getElementById('wtsIncludePossibleDuplicates');
      if (!commitBtn) return;
      const newCount = (currentPreviewData?.counts?.new) || 0;
      const dupCount = (currentPreviewData?.counts?.possible_duplicate) || 0;
      const includeDup = Boolean(dupCheckbox?.checked);
      const totalEligible = newCount + (includeDup ? dupCount : 0);

      const canCommit = totalEligible > 0 && currentPreviewData?.preview_ticket && tossWtsState.previewTicket && !tossWtsState.importing;
      window.WealthOperationFeedback.setButtonPending(commitBtn, !canCommit, totalEligible > 0 ? `신규 ${totalEligible}건 Wealth에 추가` : '신규 0건 Wealth에 추가');
    }

    function closeWtsImportModal() {
      shared.brokerRealizedFeedController.cancelImportPreview(tossWtsState);
      brokerUI.setModalVisible('wtsImportModalOverlay', false);
      currentPreviewData = null;
      tossWtsState.previewTicket = null;
    }

    async function commitWtsImport() {
      if (tossWtsState.importing || !currentPreviewData || !tossWtsState.previewTicket) return;
      const destSelect = document.getElementById('wtsDestinationAccount');
      const destAccountId = destSelect?.value;
      const dupCheckbox = document.getElementById('wtsIncludePossibleDuplicates');
      const includeDup = Boolean(dupCheckbox?.checked);

      const selectedItems = shared.brokerRealizedFeedController.selectedImportItems(tossWtsState, brokerImportSelectedItem);

      const commitBtn = document.getElementById('btnWtsConfirmCommit');
      tossWtsState.importing = true;
      setTossWtsLoading(true);
      updateWtsSelectionUI();
      window.WealthOperationFeedback.setButtonPending(commitBtn, true);

      return shared.brokerRealizedFeedController.commitDirectImport({
        state: tossWtsState,
        request: () => fetch('/api/toss-wts/realized-feed/import', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            selected_items: selectedItems,
            account_id: destAccountId,
            preview_ticket: currentPreviewData.preview_ticket,
            include_possible_duplicates: includeDup,
            profit_rate_basis: tossWtsState.fetchedBasis || 'KRW',
          }),
        }),
        closeModal: closeWtsImportModal,
        showMessage: showTossWtsMessage,
        responseError: (error, status) => `실현손익 추가 실패: ${error.detail?.message || error.detail?.code || status}`,
        requestError: '실현손익 추가 중 네트워크 오류가 발생했습니다.',
        onCommitted(result) {
          showTossWtsMessage(`${result.imported}건을 Wealth 실현손익에 추가했습니다. (중복 제외: ${result.already_imported}건)`, 'success');
          renderTossWtsFeedTable(tossWtsState.rows, tossWtsState.fetchedBasis, 'ok');
          updateWtsSelectionUI();

          if (typeof loadRealizedPnl === 'function') {
            loadRealizedPnl();
          } else if (typeof loadDashboard === 'function') {
            loadDashboard();
          }
        },
        finish() {
          tossWtsState.importing = false;
          setTossWtsLoading(false);
          updateWtsCommitButton();
          updateWtsSelectionUI();
        },
      });
    }

    function renderTossWtsFeedTable(rows, basis = 'KRW', status = 'ok') {
      tossWtsScreenController.renderFeedTable(rows, basis, status);
    }

    const incomeController = window.WealthTossWtsIncomeController.create(app, shared, {
      isStatusCheckInFlight: () => statusCheckInFlight,
      ensureTossWtsReady,
      checkTossWtsStatus, populateTossWtsDestinationAccounts,
    });
    const { tossWtsIncomeState, showTossWtsIncomeMessage, initTossWtsIncomeUI } = incomeController;

    function initTossWtsUI() {
      const fromInput = document.getElementById('tossWtsFromDate');
      const toInput = document.getElementById('tossWtsToDate');
      const basisSelect = document.getElementById('tossWtsBasisSelect');

      // Import bar listeners
      tossWtsScreenController.bindSelectAll(
        'wtsSelectAll',
        () => renderTossWtsFeedTable(tossWtsState.rows, tossWtsState.fetchedBasis, 'ok'),
        updateWtsSelectionUI,
      );

      document.getElementById('wtsDestinationAccount')?.addEventListener('change', () => {
        shared.brokerRealizedFeedController.invalidateImportSelection(tossWtsState);
        closeWtsImportModal();
        updateWtsSelectionUI();
      });
      document.getElementById('btnWtsImportSelected')?.addEventListener('click', openWtsImportPreview);

      // Modal listeners
      document.getElementById('btnWtsModalClose')?.addEventListener('click', closeWtsImportModal);
      document.getElementById('btnWtsModalCancel')?.addEventListener('click', closeWtsImportModal);
      document.getElementById('wtsIncludePossibleDuplicates')?.addEventListener('change', updateWtsCommitButton);
      document.getElementById('btnWtsConfirmCommit')?.addEventListener('click', commitWtsImport);

      // Form input changes do NOT auto-fetch or re-interpret existing rows!
      // They only trigger staleness detection against last successful request metadata.
      basisSelect?.addEventListener('change', checkTossWtsFormStale);
      fromInput?.addEventListener('input', checkTossWtsFormStale);
      toInput?.addEventListener('input', checkTossWtsFormStale);
      initTossWtsIncomeUI();
    }

    return Object.freeze({
      tossWtsState,
      showTossWtsMessage,
      hideTossWtsMessage,
      clearTossWtsFetchLoadingRow,
      updateTossWtsStatusUI,
      setTossWtsLoading,
      checkTossWtsFormStale,
      updateTossWtsMetaUI,
      checkTossWtsStatus,
      confirmTossWtsSession: checkTossWtsStatus,
      fetchTossWtsRealizedFeed,
      updateWtsSelectionUI,
      populateWtsAccounts,
      openWtsImportPreview,
      renderWtsImportModal,
      updateWtsCommitButton,
      closeWtsImportModal,
      commitWtsImport,
      renderTossWtsFeedTable,
      ...incomeController,
      initTossWtsUI,
    });
  }

  window.WealthTossWtsImportController = Object.freeze({ create });
})();
