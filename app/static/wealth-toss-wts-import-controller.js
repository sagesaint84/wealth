(() => {
  'use strict';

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

    const tossWtsScreenController = window.WealthBrokerRealizedScreenController.create({
      document, brokerUI, state: tossWtsState, prefix: 'tossWts', syncBrokerRowImportOptions,
      loadingButtonIds: ['btnCheckTossWtsStatus', 'btnConfirmTossWtsSession',
        'btnCheckTossWtsIncomeStatus', 'btnConfirmTossWtsIncomeSession', 'btnFetchTossWtsFeed'],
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

    function showTossWtsMessage(msg, type = 'info') {
      return tossWtsScreenController.showMessage(msg, type);
    }

    function hideTossWtsMessage() {
      tossWtsScreenController.hideMessage();
    }

    function clearTossWtsFetchLoadingRow(message = '조회에 실패했습니다. 조건을 확인한 뒤 다시 시도하세요.') {
      const tbody = document.getElementById('tossWtsTableBody');
      if (!tbody || !tbody.querySelector('.toss-wts-loading')) return;
      brokerUI.renderRealizedTable({ body: tbody, rows: [], emptyMessage: message });
    }

    function updateTossWtsStatusUI(text, stateClass) {
      const semantic = stateClass === 'confirmed' ? 'ready' : stateClass === 'ready' || stateClass === 'action_required' ? 'action_required' : 'error';
      brokerUI.renderBrokerState('toss', semantic, text);
    }

    function setTossWtsLoading(isLoading) {
      tossWtsState.loading = isLoading;
      tossWtsScreenController.renderLoading(isLoading);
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

    async function checkTossWtsStatus() {
      if (tossWtsState.loading) return;
      setTossWtsLoading(true);
      brokerUI.renderBrokerState('toss', 'checking', '상태 확인 중');
      try {
        const res = await fetch('/api/toss-wts/status');
        if (res.status === 403) {
          updateTossWtsStatusUI('권한 없음', 'error');
          showTossWtsMessage('이 사용자에게는 토스 WTS 조회 권한이 없습니다.', 'error');
          return;
        }
        if (!res.ok) {
          updateTossWtsStatusUI('연결 상태 확인 불가', 'error');
          showTossWtsMessage('토스 WTS 연결 상태를 확인할 수 없습니다.', 'error');
          return;
        }
        const data = await res.json();
        tossWtsState.status = data;
        if (data.adapter_ready) {
          updateTossWtsStatusUI('준비 완료', 'ready');
          showTossWtsMessage('토스 WTS 어댑터가 준비되었습니다. 조회를 위해 [WTS 런타임 확인]을 진행하세요.', 'info');
        } else {
          const errMap = {
            NOT_CONFIGURED: 'WTS 비활성',
            SESSION_MISSING: '세션 확인 필요',
          };
          const desc = errMap[data.error_code] || '연결 상태 확인 불가';
          updateTossWtsStatusUI(desc, 'action_required');
          showTossWtsMessage(`토스 WTS 상태: ${desc}`, 'error');
        }
      } catch (err) {
        updateTossWtsStatusUI('연결 상태 확인 불가', 'error');
        showTossWtsMessage('토스 WTS 상태 확인 중 네트워크 오류가 발생했습니다.', 'error');
      } finally {
        setTossWtsLoading(false);
      }
    }

    async function confirmTossWtsSession() {
      if (tossWtsState.loading) return;
      setTossWtsLoading(true);
      brokerUI.renderBrokerState('toss', 'checking', '상태 확인 중');
      try {
        const res = await fetch('/api/toss-wts/feed/confirm', { method: 'POST' });
        if (res.status === 403) {
          tossWtsState.confirmed = false;
          updateTossWtsStatusUI('권한 없음', 'error');
          showTossWtsMessage('이 사용자에게는 토스 WTS 조회 권한이 없습니다.', 'error');
          return;
        }
        if (res.status === 503) {
          tossWtsState.confirmed = false;
          updateTossWtsStatusUI('연결 상태 확인 불가', 'error');
          showTossWtsMessage('토스 WTS 연동 런타임을 사용할 수 없습니다.', 'error');
          return;
        }
        if (!res.ok) {
          tossWtsState.confirmed = false;
          updateTossWtsStatusUI('런타임 확인 필요', 'action_required');
          showTossWtsMessage('WTS 런타임 확인에 실패했습니다.', 'error');
          return;
        }
        const data = await res.json();
        if (data.confirmed) {
          tossWtsState.confirmed = true;
          updateTossWtsStatusUI('런타임 확인 완료', 'confirmed');
          showTossWtsMessage('WTS 로컬 런타임이 확인되었습니다. 실현손익 및 배당·이자 조회가 가능합니다.', 'success');
        } else {
          tossWtsState.confirmed = false;
          updateTossWtsStatusUI('런타임 확인 필요', 'action_required');
          showTossWtsMessage('WTS 런타임 확인에 실패했습니다.', 'error');
        }
      } catch (err) {
        tossWtsState.confirmed = false;
        updateTossWtsStatusUI('연결 상태 확인 불가', 'error');
        showTossWtsMessage('WTS 런타임 확인 중 네트워크 오류가 발생했습니다.', 'error');
      } finally {
        setTossWtsLoading(false);
      }
    }

    async function fetchTossWtsRealizedFeed() {
      if (tossWtsState.loading) return;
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
          showTossWtsMessage("WTS 런타임 확인이 필요합니다. 먼저 [WTS 런타임 확인] 버튼을 눌러주세요.", 'error');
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
        clearTossWtsFetchLoadingRow();
        showTossWtsMessage('토스 WTS 조회 중 네트워크 오류가 발생했습니다.', 'error');
        updateTossWtsMetaUI();
      } finally {
        setTossWtsLoading(false);
      }
    }

    function updateWtsSelectionUI() {
      const destSelect = document.getElementById('wtsDestinationAccount');
      const count = tossWtsState.selectedIndices ? tossWtsState.selectedIndices.size : 0;
      brokerUI.renderSelectionState({ badgeId: 'wtsSelectedCountBadge', count,
        buttonId: 'btnWtsImportSelected', disabled: count === 0 || !destSelect?.value });
      const selectAll = document.getElementById('wtsSelectAll');
      if (selectAll && tossWtsState.rows) {
        const importableCount = tossWtsState.rows.filter((_, idx) => !tossWtsState.importedIndices.has(idx)).length;
        brokerUI.renderSelectAllState('wtsSelectAll', importableCount > 0 && count === importableCount, importableCount === 0);
      }
      syncBrokerRowImportOptions(tossWtsState);
    }

    function populateWtsAccounts() {
      const dashboard = getDashboard();
      const select = document.getElementById('wtsDestinationAccount');
      if (!select) return;

      const accounts = ((dashboard && dashboard.accounts) || []).filter(account => {
        const broker = String(account.broker || '').trim().toLowerCase();
        return broker.includes('토스') || broker.includes('toss');
      });

      const currentVal = select.value;

      select.innerHTML = '<option value="">토스증권 계좌를 선택하세요</option>' +
        accounts.map(acc => {
          const broker = acc.broker || '토스증권';
          const name = maskAccountDisplayLabel(acc.account_name || acc.name || '계좌');
          const owner = acc.owner ? ` (${acc.owner})` : '';
          return `<option value="${html(acc.id)}">${html(broker)} - ${html(name)}${html(owner)}</option>`;
        }).join('');

      if (currentVal && accounts.some(a => String(a.id) === currentVal)) {
        select.value = currentVal;
      } else {
        select.value = '';
      }
      window.WealthTransactionDefaults?.restoreImportSelection(select, 'toss_wts_realized', accounts);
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

      const selectedItems = Array.from(tossWtsState.selectedIndices).sort((a, b) => a - b).map(idx => {
        return brokerImportSelectedItem(tossWtsState, idx);
      }).filter(Boolean);

      setTossWtsLoading(true);
      try {
        const res = await fetch('/api/toss-wts/realized-feed/import-preview', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            selected_items: selectedItems,
            account_id: destAccountId,
            profit_rate_basis: tossWtsState.fetchedBasis || 'KRW',
          }),
        });

        if (!res.ok) {
          tossWtsState.previewTicket = null;
          if (currentPreviewData) currentPreviewData.preview_ticket = null;
          updateWtsCommitButton();
          const err = await res.json().catch(() => ({}));
          showTossWtsMessage(`가져오기 미리보기 실패: ${err.detail?.message || err.detail?.code || res.status}`, 'error');
          return;
        }

        const data = await res.json();
        currentPreviewData = data;
        tossWtsState.previewTicket = data.preview_ticket;
        renderWtsImportModal(data);
      } catch (err) {
        tossWtsState.previewTicket = null;
        if (currentPreviewData) currentPreviewData.preview_ticket = null;
        updateWtsCommitButton();
        showTossWtsMessage('가져오기 미리보기 중 네트워크 오류가 발생했습니다.', 'error');
      } finally {
        setTossWtsLoading(false);
      }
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
      updateWtsCommitButton();
      renderBrokerImportPreviewDetails(data, 'wtsImportModalOverlay');
      brokerUI.setModalVisible('wtsImportModalOverlay', true);
    }

    function updateWtsCommitButton() {
      const commitBtn = document.getElementById('btnWtsConfirmCommit');
      const dupCheckbox = document.getElementById('wtsIncludePossibleDuplicates');
      if (!commitBtn) return;
      const newCount = (currentPreviewData?.counts?.new) || 0;
      const dupCount = (currentPreviewData?.counts?.possible_duplicate) || 0;
      const includeDup = Boolean(dupCheckbox?.checked);
      const totalEligible = newCount + (includeDup ? dupCount : 0);

      if (totalEligible > 0 && currentPreviewData?.preview_ticket && tossWtsState.previewTicket && !tossWtsState.importing) {
        brokerUI.setButtonDisabled('btnWtsConfirmCommit', false);
        commitBtn.textContent = `신규 ${totalEligible}건 Wealth에 추가`;
      } else {
        brokerUI.setButtonDisabled('btnWtsConfirmCommit', true);
        commitBtn.textContent = totalEligible > 0 ? `신규 ${totalEligible}건 Wealth에 추가` : '신규 0건 Wealth에 추가';
      }
    }

    function closeWtsImportModal() {
      brokerUI.setModalVisible('wtsImportModalOverlay', false);
      currentPreviewData = null;
      tossWtsState.previewTicket = null;
    }

    async function commitWtsImport() {
      if (!currentPreviewData || !tossWtsState.previewTicket) return;
      const destSelect = document.getElementById('wtsDestinationAccount');
      const destAccountId = destSelect?.value;
      const dupCheckbox = document.getElementById('wtsIncludePossibleDuplicates');
      const includeDup = Boolean(dupCheckbox?.checked);

      const selectedItems = Array.from(tossWtsState.selectedIndices).sort((a, b) => a - b).map(idx => {
        return brokerImportSelectedItem(tossWtsState, idx);
      }).filter(Boolean);

      const commitBtn = document.getElementById('btnWtsConfirmCommit');
      if (commitBtn) commitBtn.disabled = true;

      try {
        const res = await fetch('/api/toss-wts/realized-feed/import', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            selected_items: selectedItems,
            account_id: destAccountId,
            preview_ticket: currentPreviewData.preview_ticket,
            include_possible_duplicates: includeDup,
            profit_rate_basis: tossWtsState.fetchedBasis || 'KRW',
          }),
        });

        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          showTossWtsMessage(`실현손익 추가 실패: ${err.detail?.message || err.detail?.code || res.status}`, 'error');
          if (commitBtn) commitBtn.disabled = false;
          return;
        }

        const result = await res.json();
        closeWtsImportModal();

        for (const idx of tossWtsState.selectedIndices) {
          tossWtsState.importedIndices.add(idx);
        }
        tossWtsState.selectedIndices.clear();

        showTossWtsMessage(`${result.imported}건을 Wealth 실현손익에 추가했습니다. (중복 제외: ${result.already_imported}건)`, 'success');
        renderTossWtsFeedTable(tossWtsState.rows, tossWtsState.fetchedBasis, 'ok');
        updateWtsSelectionUI();

        if (typeof loadRealizedPnl === 'function') {
          loadRealizedPnl();
        } else if (typeof loadDashboard === 'function') {
          loadDashboard();
        }
      } catch (err) {
        showTossWtsMessage('실현손익 추가 중 네트워크 오류가 발생했습니다.', 'error');
        if (commitBtn) commitBtn.disabled = false;
      }
    }

    function renderTossWtsFeedTable(rows, basis = 'KRW', status = 'ok') {
      tossWtsScreenController.renderFeedTable(rows, basis, status);
    }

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
      const dashboard = getDashboard();
      const select = document.getElementById('wtsIncomeDestinationAccount');
      if (!select) return;
      const current = select.value;
      const accounts = ((dashboard && dashboard.accounts) || []).filter(account => {
        const broker = String(account.broker || '').trim().toLowerCase();
        return broker.includes('토스') || broker.includes('toss');
      });
      select.innerHTML = '<option value="">토스증권 계좌를 선택하세요</option>' + accounts.map(account => {
        const label = maskAccountDisplayLabel(account.account_name || account.name || '계좌');
        const owner = account.owner ? ` (${account.owner})` : '';
        return `<option value="${html(String(account.id || ''))}">${html(account.broker || '토스증권')} - ${html(label)}${html(owner)}</option>`;
      }).join('');
      if (current && accounts.some(account => String(account.id) === current)) {
        select.value = current;
      } else {
        select.value = '';
      }
      window.WealthTransactionDefaults?.restoreImportSelection(select, 'toss_wts_income', accounts);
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
      if (tossWtsIncomeState.loading) return;
      const fromDate = document.getElementById('tossWtsIncomeFromDate')?.value?.trim();
      const toDate = document.getElementById('tossWtsIncomeToDate')?.value?.trim();
      if (!fromDate || !toDate || fromDate > toDate) {
        showTossWtsIncomeMessage('올바른 시작일과 종료일을 입력해주세요.', 'error');
        return;
      }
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
        if (!response.ok) {
          const code = payload?.detail?.code || payload?.code || response.status;
          if (response.status === 409) {
            showTossWtsIncomeMessage('WTS 런타임 확인이 필요합니다. 위의 [WTS 런타임 확인] 버튼을 먼저 눌러주세요.', 'error');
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
        if (tbody) tbody.innerHTML = brokerUI.brokerTableEmptyRow(8, '조회 중 네트워크 오류가 발생했습니다.');
        showTossWtsIncomeMessage('배당·이자 조회 중 네트워크 오류가 발생했습니다.', 'error');
      } finally {
        setTossWtsIncomeLoading(false);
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
      setTossWtsIncomeLoading(true);
      try {
        const response = await fetch('/api/toss-wts/income-feed/import-preview', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ selected_items: selectedItems, account_id: accountId }),
        });
        const payload = await response.json().catch(() => ({}));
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
        tossWtsIncomeState.previewTicket = null;
        tossWtsIncomeState.previewData = null;
        showTossWtsIncomeMessage('가져오기 미리보기 중 네트워크 오류가 발생했습니다.', 'error');
      } finally {
        setTossWtsIncomeLoading(false);
      }
    }

    function updateTossWtsIncomeCommitButton() {
      const button = document.getElementById('btnWtsIncomeConfirmCommit');
      if (!button) return;
      const counts = tossWtsIncomeState.previewData?.counts || {};
      const includeDup = Boolean(document.getElementById('wtsIncomeIncludePossibleDuplicates')?.checked);
      const total = Number(counts.new || 0) + (includeDup ? Number(counts.possible_duplicate || 0) : 0);
      brokerUI.setButtonDisabled('btnWtsIncomeConfirmCommit', tossWtsIncomeState.importing || !tossWtsIncomeState.previewTicket || total <= 0);
      button.textContent = `${total}건 가져오기`;
    }

    function closeTossWtsIncomeImportModal() {
      brokerUI.setModalVisible('wtsIncomeImportModalOverlay', false);
      tossWtsIncomeState.previewTicket = null;
      tossWtsIncomeState.previewData = null;
    }

    async function commitTossWtsIncomeImport() {
      if (!tossWtsIncomeState.previewTicket || !tossWtsIncomeState.previewData) return;
      const accountId = document.getElementById('wtsIncomeDestinationAccount')?.value;
      const selectedItems = selectedTossWtsIncomeItems();
      const includeDup = Boolean(document.getElementById('wtsIncomeIncludePossibleDuplicates')?.checked);
      tossWtsIncomeState.importing = true;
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
        for (const index of tossWtsIncomeState.selectedIndices) tossWtsIncomeState.importedIndices.add(index);
        tossWtsIncomeState.selectedIndices.clear();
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
        updateTossWtsIncomeCommitButton();
      }
    }

    function initTossWtsIncomeUI() {
      document.getElementById('btnCheckTossWtsIncomeStatus')?.addEventListener('click', checkTossWtsStatus);
      document.getElementById('btnConfirmTossWtsIncomeSession')?.addEventListener('click', confirmTossWtsSession);
      document.getElementById('btnFetchTossWtsIncome')?.addEventListener('click', fetchTossWtsIncomeFeed);
      const incomeSection = document.getElementById('tossWtsIncomeSection');
      if (incomeSection) {
        incomeSection.style.display = getDividendMode() === 'actual' ? 'flex' : 'none';
      }
      document.getElementById('wtsIncomeDestinationAccount')?.addEventListener('change', updateTossWtsIncomeSelectionUI);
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

    function initTossWtsUI() {
      const fromInput = document.getElementById('tossWtsFromDate');
      const toInput = document.getElementById('tossWtsToDate');
      const basisSelect = document.getElementById('tossWtsBasisSelect');

      document.getElementById('btnConfirmTossWtsSession')?.addEventListener('click', confirmTossWtsSession);

      // Import bar listeners
      document.getElementById('wtsSelectAll')?.addEventListener('change', (e) => {
        const checked = e.target.checked;
        if (tossWtsState.rows) {
          tossWtsState.rows.forEach((_, idx) => {
            if (!tossWtsState.importedIndices.has(idx)) {
              if (checked) {
                tossWtsState.selectedIndices.add(idx);
              } else {
                tossWtsState.selectedIndices.delete(idx);
              }
            }
          });
          renderTossWtsFeedTable(tossWtsState.rows, tossWtsState.fetchedBasis, 'ok');
          updateWtsSelectionUI();
        }
      });

      document.getElementById('wtsDestinationAccount')?.addEventListener('change', updateWtsSelectionUI);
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
      tossWtsIncomeState,
      showTossWtsMessage,
      hideTossWtsMessage,
      clearTossWtsFetchLoadingRow,
      updateTossWtsStatusUI,
      setTossWtsLoading,
      checkTossWtsFormStale,
      updateTossWtsMetaUI,
      checkTossWtsStatus,
      confirmTossWtsSession,
      fetchTossWtsRealizedFeed,
      updateWtsSelectionUI,
      populateWtsAccounts,
      openWtsImportPreview,
      renderWtsImportModal,
      updateWtsCommitButton,
      closeWtsImportModal,
      commitWtsImport,
      renderTossWtsFeedTable,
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
      initTossWtsUI,
    });
  }

  window.WealthTossWtsImportController = Object.freeze({ create });
})();
