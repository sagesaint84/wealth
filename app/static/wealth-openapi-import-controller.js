(() => {
  'use strict';

  function create(app, shared) {
    const { window, document, brokerUI, html, getDashboard, loadDashboard } = app;
    const {
      brokerImportSelectedItem,
      brokerPreviewStatusLabel,
      brokerRealizedDisplayRow,
      brokerRealizedFeedController,
      maskAccountDisplayLabel,
      realizedDestinationAccounts,
      renderBrokerImportPreviewDetails,
      syncBrokerRowImportOptions,
    } = shared;

    function formatOpenApiNumber(value, digits = 0) {
      return window.WealthFormat.fixedNumberKoKr(value, digits);
    }

    function refreshBrokerImportedResults() {
      if (typeof loadPnlRecords === 'function') loadPnlRecords();
      if (typeof loadDashboard === 'function') loadDashboard();
      else if (typeof fetchDashboard === 'function') fetchDashboard();
    }

    function populateOpenApiDestinationAccounts(select, state, broker) {
      const dashboard = getDashboard();
      const accounts = (dashboard && Array.isArray(dashboard.accounts)) ? dashboard.accounts : (typeof window !== 'undefined' && Array.isArray(window.pnlState?.accounts) ? window.pnlState.accounts : []);
      const source = state.accounts.find(a => a.source_account_key === state.sourceAccountKey);
      const allowedAccounts = realizedDestinationAccounts(accounts, broker, source?.candidate_account_ids);
      brokerUI.populateBrokerDestinationAccountSelect(select, allowedAccounts, state.mappedDestAccountId, maskAccountDisplayLabel);
    }

    function populateMappedSourceAccounts(select, state, prefix, label, renderRows, closeModal) {
      const previous = state.sourceAccountKey;
      state.sourceAccountKey = brokerUI.populateBrokerSourceAccountSelect(select, state.accounts, label);
      if (previous !== state.sourceAccountKey) {
        brokerRealizedFeedController.resetBrokerFeed(state);
        closeModal();
        brokerUI.renderBrokerFetchMetadata(`${prefix}Meta`, null, 0);
        renderRows();
      }
      state.mappedDestAccountId = brokerRealizedFeedController.mappedDestinationAccountId(state, state.sourceAccountKey);
    }

    const brokerRealizedScreenDependencies = {
      document, brokerUI, html, brokerRealizedDisplayRow, syncBrokerRowImportOptions,
      previewScreenController: window.WealthBrokerImportPreviewScreenController,
      maskAccountDisplayLabel, brokerPreviewStatusLabel, renderBrokerImportPreviewDetails,
    };

    function createMappedImport({
      state, providerName, previewUrl, commitUrl, destinationId, duplicateToggleId,
      commitButtonId, overlayId, resolveMarket, reportMappingResult = false,
      selectedItems, setLoading, hideMessage, showMessage, renderPreviewModal,
      renderFeedTable, updateSelectionUI, errorText,
    }) {
      function includeDuplicates() {
        return !!document.getElementById(duplicateToggleId)?.checked;
      }

      function updateCommitButton() {
        const counts = state.preview?.counts || {};
        const include = includeDuplicates();
        const eligible = (counts.new || 0) + (include ? (counts.possible_duplicate || 0) : 0);
        brokerUI.renderBrokerImportCommitButton(commitButtonId, eligible, state.previewTicket, state.importing);
      }

      function closeModal() {
        brokerUI.setModalVisible(overlayId, false);
        brokerRealizedFeedController.cancelImportPreview(state);
      }

      function destinationAccountId() {
        return document.getElementById(destinationId)?.value;
      }

      function importPayload(items, accountId) {
        return {
          selected_items: items,
          account_id: accountId,
          market: resolveMarket(),
          source_account_key: state.sourceAccountKey,
        };
      }

      function post(url, payload) {
        return fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
      }

      async function openPreview() {
        const accountId = destinationAccountId();
        const items = selectedItems();
        if (!accountId) return showMessage('귀속할 Wealth 계좌를 선택하세요.', 'warning');
        if (!items.length) return;

        const payload = importPayload(items, accountId);
        const signature = JSON.stringify(payload);
        const revision = state.feedRevision;
        return brokerRealizedFeedController.previewOpenApiImport({
          state,
          isCurrent: () => state.feedRevision === revision &&
            JSON.stringify(importPayload(selectedItems(), destinationAccountId())) === signature,
          request: () => post(previewUrl, payload),
          setLoading, hideMessage, showMessage, renderPreviewModal, updateCommitButton,
          errorText, errorFallback: `${providerName} 미리보기 검증에 실패했습니다.`,
        });
      }

      function showResult(data) {
        if (reportMappingResult && (data.partial_success || data.mapping_warning === 'MAPPING_PERSISTENCE_FAILED')) {
          showMessage(`${providerName} 실현손익 ${data.imported || 0}건 가져오기를 완료했으나, 계좌 매핑 저장에 실패했습니다. 재시도 시 손익 중복 없이 매핑을 복구할 수 있습니다.`, 'warning');
        } else if (reportMappingResult && data.mapping_repaired) {
          showMessage(`${providerName} 실현손익 ${data.imported || 0}건을 가져오고 계좌 매핑을 복구했습니다.`, 'success');
        } else {
          showMessage(`${providerName} 실현손익 ${data.imported || 0}건을 Wealth 계좌에 가져왔습니다.`, 'success');
        }
      }

      async function commit() {
        if (state.importing || !state.previewTicket) return;
        state.importing = true;
        return brokerRealizedFeedController.commitOpenApiImport({
          state,
          destinationAccountId: () => state.preview?.destination_account?.id || destinationAccountId(),
          request: accountId => post(commitUrl, {
            ...importPayload(selectedItems(), accountId),
            preview_ticket: state.previewTicket,
            include_possible_duplicates: includeDuplicates(),
          }),
          updateCommitButton, updateSelectionUI, closeModal, renderFeedTable, showResult,
          refreshResults: refreshBrokerImportedResults,
          showMessage, errorText, errorFallback: `${providerName} 가져오기에 실패했습니다.`,
        });
      }

      return Object.freeze({ openPreview, updateCommitButton, closeModal, commit });
    }

    const nhRealizedState = {
      status: null, accounts: [], sourceAccountKey: '', mappedDestAccountId: '',
      loading: false, importing: false, rows: [], selectionTokens: [],
      selectedIndices: new Set(), importedIndices: new Set(), market: 'kr',
      importPreferences: new Map(),
      previewTicket: null, preview: null,
    };
    const nhScreenController = window.WealthBrokerRealizedScreenController.create({
      ...brokerRealizedScreenDependencies, state: nhRealizedState, prefix: 'nh',
      statusButtonId: 'btnCheckNhStatus', fetchButtonId: 'btnFetchNhFeed', importButtonId: 'btnNhImportSelected',
      formatNumber: formatOpenApiNumber, pnlDigits: 2, defaultCurrency: '',
      populateDestinationAccounts: populateNhDestinationAccounts, updateCommitButton: updateNhCommitButton,
    });

    const {
      showMessage: showNhMessage,
      hideMessage: hideNhMessage,
      setLoading: setNhLoading,
    } = nhScreenController;

    const nhMappedImport = createMappedImport({
      state: nhRealizedState, providerName: 'NH',
      previewUrl: '/api/nh/realized-feed/import-preview',
      commitUrl: '/api/nh/realized-feed/import',
      destinationId: 'nhDestinationAccount', duplicateToggleId: 'nhIncludePossibleDuplicates',
      commitButtonId: 'btnNhConfirmCommit', overlayId: 'nhImportModalOverlay',
      resolveMarket: () => nhRealizedState.market,
      selectedItems: nhSelectedItems, setLoading: setNhLoading,
      hideMessage: hideNhMessage, showMessage: showNhMessage,
      renderPreviewModal: renderNhPreviewModal, renderFeedTable: renderNhFeedTable,
      updateSelectionUI: updateNhSelectionUI, errorText: nhSafeError,
    });

    function nhSafeError(error, fallback) { return brokerUI.brokerErrorText(error, fallback); }
    function nhSelectedItems() {
      return brokerRealizedFeedController.selectedImportItems(nhRealizedState, brokerImportSelectedItem);
    }
    function populateNhSourceAccounts() {
      const select = document.getElementById('nhSourceAccount'); if (!select) return;
      populateMappedSourceAccounts(select, nhRealizedState, 'nh', '마스킹된 NH 계좌', renderNhFeedTable, nhMappedImport.closeModal);
    }
    async function checkNhStatus() {
      return brokerRealizedFeedController.checkOpenApiStatus({
        state: nhRealizedState,
        request: () => fetch('/api/nh/status'),
        setLoading: setNhLoading, hideMessage: hideNhMessage, showMessage: showNhMessage,
        renderState: (status, text) => brokerUI.renderBrokerState('nh', status, text),
        populateSourceAccounts: populateNhSourceAccounts, updateSelectionUI: updateNhSelectionUI,
        errorText: nhSafeError, errorFallback: 'NH 연동 상태 확인에 실패했습니다.',
        configurationWarning: 'NH투자증권 OpenAPI 설정이 필요합니다.',
        noAccountsWarning: '조회 가능한 NH 계좌가 없습니다.',
      });
    }
    function populateNhDestinationAccounts() {
      const select = document.getElementById('nhDestinationAccount'); if (!select) return;
      populateOpenApiDestinationAccounts(select, nhRealizedState, 'nh');
    }
    async function fetchNhRealizedFeed() {
      if (nhRealizedState.loading) return;
      const market = document.getElementById('nhMarketSelect')?.value || 'kr'; const fromDate = document.getElementById('nhFromDate')?.value; const toDate = document.getElementById('nhToDate')?.value;
      if (!nhRealizedState.sourceAccountKey) return showNhMessage('마스킹된 NH 원본 계좌를 선택하세요.', 'warning');
      if (!fromDate || !toDate || fromDate > toDate) return showNhMessage('유효한 시작일과 종료일을 선택하세요.', 'warning');
      return brokerRealizedFeedController.fetchOpenApiRealizedFeed({
        state: nhRealizedState,
        request: () => fetch('/api/nh/realized-feed/fetch', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ market, from_date: fromDate, to_date: toDate, source_account_key: nhRealizedState.sourceAccountKey }) }),
        resolveMarket: data => data.market || market,
        setLoading: setNhLoading, hideMessage: hideNhMessage, showMessage: showNhMessage,
        renderMetadata: (market, rowCount) => brokerUI.renderBrokerFetchMetadata('nhMeta', market, rowCount),
        renderFeedTable: renderNhFeedTable, updateSelectionUI: updateNhSelectionUI,
        emptyMessage: '해당 기간의 실현손익 내역이 없습니다.',
        errorText: nhSafeError, errorFallback: 'NH 실현손익 조회에 실패했습니다.',
      });
    }
    function nhNumber(value, digits = 0) { return formatOpenApiNumber(value, digits); }
    function renderNhFeedTable() {
      return nhScreenController.renderFeedTable();
    }
    function updateNhSelectionUI() {
      return nhScreenController.updateSelectionUI();
    }
    async function openNhImportPreview() {
      return nhMappedImport.openPreview();
    }
    function renderNhPreviewModal(data) {
      return nhScreenController.renderPreviewModal(data);
    }
    function updateNhCommitButton() {
      return nhMappedImport.updateCommitButton();
    }
    function closeNhImportModal() {
      return nhMappedImport.closeModal();
    }
    async function commitNhImport() {
      return nhMappedImport.commit();
    }

    // ── 키움증권 (Kiwoom) 실현손익 UI ──────────────────────────────────────────
    const kiwoomRealizedState = {
      status: null, accounts: [], sourceAccountKey: '', mappedDestAccountId: '',
      loading: false, importing: false, rows: [], selectionTokens: [],
      selectedIndices: new Set(), importedIndices: new Set(), market: 'kr',
      importPreferences: new Map(),
      previewTicket: null, preview: null,
    };
    const kiwoomScreenController = window.WealthBrokerRealizedScreenController.create({
      ...brokerRealizedScreenDependencies, state: kiwoomRealizedState, prefix: 'kiwoom',
      statusButtonId: 'btnCheckKiwoomStatus', fetchButtonId: 'btnFetchKiwoomFeed', importButtonId: 'btnKiwoomImportSelected',
      formatNumber: formatOpenApiNumber, pnlDigits: 2, defaultCurrency: '',
      populateDestinationAccounts: populateKiwoomDestinationAccounts, updateCommitButton: updateKiwoomCommitButton,
    });

    const {
      showMessage: showKiwoomMessage,
      hideMessage: hideKiwoomMessage,
      setLoading: setKiwoomLoading,
    } = kiwoomScreenController;

    const kiwoomMappedImport = createMappedImport({
      state: kiwoomRealizedState, providerName: '키움',
      previewUrl: '/api/kiwoom/realized-feed/import-preview',
      commitUrl: '/api/kiwoom/realized-feed/import',
      destinationId: 'kiwoomDestinationAccount', duplicateToggleId: 'kiwoomIncludePossibleDuplicates',
      commitButtonId: 'btnKiwoomConfirmCommit', overlayId: 'kiwoomImportModalOverlay',
      resolveMarket: () => kiwoomRealizedState.market,
      selectedItems: kiwoomSelectedItems, setLoading: setKiwoomLoading,
      hideMessage: hideKiwoomMessage, showMessage: showKiwoomMessage,
      renderPreviewModal: renderKiwoomPreviewModal, renderFeedTable: renderKiwoomFeedTable,
      updateSelectionUI: updateKiwoomSelectionUI, errorText: kiwoomSafeError,
      reportMappingResult: true,
    });

    function kiwoomSafeError(error, fallback) { return brokerUI.brokerErrorText(error, fallback); }
    function kiwoomSelectedItems() {
      return brokerRealizedFeedController.selectedImportItems(kiwoomRealizedState, brokerImportSelectedItem);
    }
    function populateKiwoomSourceAccounts() {
      const select = document.getElementById('kiwoomSourceAccount'); if (!select) return;
      populateMappedSourceAccounts(select, kiwoomRealizedState, 'kiwoom', '마스킹된 키움 계좌', renderKiwoomFeedTable, kiwoomMappedImport.closeModal);
    }
    async function checkKiwoomStatus() {
      return brokerRealizedFeedController.checkOpenApiStatus({
        state: kiwoomRealizedState,
        request: () => fetch('/api/kiwoom/status'),
        setLoading: setKiwoomLoading, hideMessage: hideKiwoomMessage, showMessage: showKiwoomMessage,
        renderState: (status, text) => brokerUI.renderBrokerState('kiwoom', status, text),
        populateSourceAccounts: populateKiwoomSourceAccounts, updateSelectionUI: updateKiwoomSelectionUI,
        errorText: kiwoomSafeError, errorFallback: '키움 연동 상태 확인에 실패했습니다.',
        configurationWarning: '키움증권 OpenAPI 설정이 필요합니다.',
        noAccountsWarning: '조회 가능한 키움 계좌가 없습니다.',
      });
    }
    function populateKiwoomDestinationAccounts() {
      const select = document.getElementById('kiwoomDestinationAccount'); if (!select) return;
      populateOpenApiDestinationAccounts(select, kiwoomRealizedState, 'kiwoom');
    }
    async function fetchKiwoomRealizedFeed() {
      if (kiwoomRealizedState.loading) return;
      const market = document.getElementById('kiwoomMarketSelect')?.value || 'kr';
      const fromDate = document.getElementById('kiwoomFromDate')?.value;
      const toDate = document.getElementById('kiwoomToDate')?.value;
      if (!kiwoomRealizedState.sourceAccountKey) return showKiwoomMessage('마스킹된 키움 원본 계좌를 선택하세요.', 'warning');
      if (!fromDate || !toDate || fromDate > toDate) return showKiwoomMessage('유효한 시작일과 종료일을 선택하세요.', 'warning');
      return brokerRealizedFeedController.fetchOpenApiRealizedFeed({
        state: kiwoomRealizedState,
        request: () => fetch('/api/kiwoom/realized-feed/fetch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ market, from_date: fromDate, to_date: toDate, source_account_key: kiwoomRealizedState.sourceAccountKey })
        }),
        resolveMarket: data => data.market || market,
        setLoading: setKiwoomLoading, hideMessage: hideKiwoomMessage, showMessage: showKiwoomMessage,
        renderMetadata: (market, rowCount) => brokerUI.renderBrokerFetchMetadata('kiwoomMeta', market, rowCount),
        renderFeedTable: renderKiwoomFeedTable, updateSelectionUI: updateKiwoomSelectionUI,
        emptyMessage: '해당 기간의 실현손익 내역이 없습니다.',
        errorText: kiwoomSafeError, errorFallback: '키움 실현손익 조회에 실패했습니다.',
      });
    }
    function kiwoomNumber(value, digits = 0) { return formatOpenApiNumber(value, digits); }
    function renderKiwoomFeedTable() {
      return kiwoomScreenController.renderFeedTable();
    }
    function updateKiwoomSelectionUI() {
      return kiwoomScreenController.updateSelectionUI();
    }
    async function openKiwoomImportPreview() {
      return kiwoomMappedImport.openPreview();
    }
    function renderKiwoomPreviewModal(data) {
      return kiwoomScreenController.renderPreviewModal(data);
    }
    function updateKiwoomCommitButton() {
      return kiwoomMappedImport.updateCommitButton();
    }
    function closeKiwoomImportModal() {
      return kiwoomMappedImport.closeModal();
    }
    async function commitKiwoomImport() {
      return kiwoomMappedImport.commit();
    }
    function initKiwoomRealizedUI() {
      kiwoomScreenController.bindImportEvents({
        confirmButtonId: 'btnKiwoomConfirmCommit', closeButtonId: 'btnKiwoomModalClose', cancelButtonId: 'btnKiwoomModalCancel',
        openPreview: openKiwoomImportPreview, closeModal: closeKiwoomImportModal,
        updateCommitButton: updateKiwoomCommitButton, commit: commitKiwoomImport,
        resetSourceFeed: () => brokerRealizedFeedController.resetBrokerFeed(kiwoomRealizedState),
        invalidateDestination: () => brokerRealizedFeedController.invalidateImportSelection(kiwoomRealizedState),
        sourceAccountChanged: key => {
          kiwoomRealizedState.sourceAccountKey = key;
          kiwoomRealizedState.mappedDestAccountId = brokerRealizedFeedController.mappedDestinationAccountId(kiwoomRealizedState, key);
        },
      });
    }

    // ── KB증권 (KB Securities) 실현손익 UI ──────────────────────────────────────
    const kbRealizedState = {
      status: null, accounts: [], sourceAccountKey: '', mappedDestAccountId: '',
      loading: false, importing: false, rows: [], selectionTokens: [],
      selectedIndices: new Set(), importedIndices: new Set(), market: 'kr',
      importPreferences: new Map(),
      previewTicket: null, preview: null,
    };
    const kbScreenController = window.WealthBrokerRealizedScreenController.create({
      ...brokerRealizedScreenDependencies, state: kbRealizedState, prefix: 'kb',
      statusButtonId: 'btnCheckKbStatus', fetchButtonId: 'btnFetchKbFeed', importButtonId: 'btnKbImportSelected',
      formatNumber: formatOpenApiNumber, pnlDigits: 0, defaultCurrency: 'KRW',
      populateDestinationAccounts: populateKbDestinationAccounts, updateCommitButton: updateKbCommitButton,
    });

    const {
      showMessage: showKbMessage,
      hideMessage: hideKbMessage,
      setLoading: setKbLoading,
    } = kbScreenController;

    const kbMappedImport = createMappedImport({
      state: kbRealizedState, providerName: 'KB',
      previewUrl: '/api/kb/realized-feed/import-preview',
      commitUrl: '/api/kb/realized-feed/import',
      destinationId: 'kbDestinationAccount', duplicateToggleId: 'kbIncludePossibleDuplicates',
      commitButtonId: 'btnKbConfirmCommit', overlayId: 'kbImportModalOverlay',
      resolveMarket: () => 'kr',
      selectedItems: kbSelectedItems, setLoading: setKbLoading,
      hideMessage: hideKbMessage, showMessage: showKbMessage,
      renderPreviewModal: renderKbPreviewModal, renderFeedTable: renderKbFeedTable,
      updateSelectionUI: updateKbSelectionUI, errorText: kbSafeError,
      reportMappingResult: true,
    });

    function kbSafeError(error, fallback) { return brokerUI.brokerErrorText(error, fallback); }
    function kbSelectedItems() {
      return brokerRealizedFeedController.selectedImportItems(kbRealizedState, brokerImportSelectedItem);
    }
    function populateKbSourceAccounts() {
      const select = document.getElementById('kbSourceAccount'); if (!select) return;
      populateMappedSourceAccounts(select, kbRealizedState, 'kb', '마스킹된 KB 계좌', renderKbFeedTable, kbMappedImport.closeModal);
    }
    async function checkKbStatus() {
      return brokerRealizedFeedController.checkOpenApiStatus({
        state: kbRealizedState,
        request: () => fetch('/api/kb/status'),
        setLoading: setKbLoading, hideMessage: hideKbMessage, showMessage: showKbMessage,
        renderState: (status, text) => brokerUI.renderBrokerState('kb', status, text),
        populateSourceAccounts: populateKbSourceAccounts, updateSelectionUI: updateKbSelectionUI,
        errorText: kbSafeError, errorFallback: 'KB 연동 상태 확인에 실패했습니다.',
        configurationWarning: '설정 > API 연결에서 KB증권 실현손익 계좌와 API 설정을 확인하세요.',
        noAccountsWarning: '조회 가능한 KB 계좌가 없습니다.',
      });
    }
    function populateKbDestinationAccounts() {
      const select = document.getElementById('kbDestinationAccount'); if (!select) return;
      populateOpenApiDestinationAccounts(select, kbRealizedState, 'kb');
    }
    async function fetchKbRealizedFeed() {
      if (kbRealizedState.loading) return;
      const market = document.getElementById('kbMarketSelect')?.value || 'kr';
      if (market !== 'kr') {
        return showKbMessage('KB 해외주식 실현손익은 현재 Open API에서 지원되지 않습니다.', 'warning');
      }
      const fromDate = document.getElementById('kbFromDate')?.value;
      const toDate = document.getElementById('kbToDate')?.value;
      if (!kbRealizedState.sourceAccountKey) return showKbMessage('마스킹된 KB 원본 계좌를 선택하세요.', 'warning');
      if (!fromDate || !toDate || fromDate > toDate) return showKbMessage('유효한 시작일과 종료일을 선택하세요.', 'warning');
      return brokerRealizedFeedController.fetchOpenApiRealizedFeed({
        state: kbRealizedState,
        request: () => fetch('/api/kb/realized-feed/fetch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ market: 'kr', from_date: fromDate, to_date: toDate, source_account_key: kbRealizedState.sourceAccountKey })
        }),
        resolveMarket: () => 'kr',
        setLoading: setKbLoading, hideMessage: hideKbMessage, showMessage: showKbMessage,
        renderMetadata: (market, rowCount) => brokerUI.renderBrokerFetchMetadata('kbMeta', market, rowCount),
        renderFeedTable: renderKbFeedTable, updateSelectionUI: updateKbSelectionUI,
        emptyMessage: '해당 기간의 실현손익 내역이 없습니다.',
        errorText: kbSafeError, errorFallback: 'KB 실현손익 조회에 실패했습니다.',
      });
    }
    function kbNumber(value, digits = 0) { return formatOpenApiNumber(value, digits); }
    function renderKbFeedTable() {
      return kbScreenController.renderFeedTable();
    }
    function updateKbSelectionUI() {
      return kbScreenController.updateSelectionUI();
    }
    async function openKbImportPreview() {
      return kbMappedImport.openPreview();
    }
    function renderKbPreviewModal(data) {
      return kbScreenController.renderPreviewModal(data);
    }
    function updateKbCommitButton() {
      return kbMappedImport.updateCommitButton();
    }
    function closeKbImportModal() {
      return kbMappedImport.closeModal();
    }
    async function commitKbImport() {
      return kbMappedImport.commit();
    }
    function initKbRealizedUI() {
      kbScreenController.bindImportEvents({
        confirmButtonId: 'btnKbConfirmCommit', closeButtonId: 'btnKbModalClose', cancelButtonId: 'btnKbModalCancel',
        openPreview: openKbImportPreview, closeModal: closeKbImportModal,
        updateCommitButton: updateKbCommitButton, commit: commitKbImport,
        resetSourceFeed: () => brokerRealizedFeedController.resetBrokerFeed(kbRealizedState),
        invalidateDestination: () => brokerRealizedFeedController.invalidateImportSelection(kbRealizedState),
        sourceAccountChanged: key => {
          kbRealizedState.sourceAccountKey = key;
          kbRealizedState.mappedDestAccountId = brokerRealizedFeedController.mappedDestinationAccountId(kbRealizedState, key);
        },
      });
      document.getElementById('kbMarketSelect')?.addEventListener('change', () => {
        const val = document.getElementById('kbMarketSelect')?.value;
        if (val !== 'kr') {
          showKbMessage('KB 해외주식 실현손익은 현재 Open API에서 지원되지 않습니다.', 'warning');
        } else {
          hideKbMessage();
        }
      });
    }

    function initNhRealizedUI() {
      nhScreenController.bindImportEvents({
        confirmButtonId: 'btnNhConfirmCommit', closeButtonId: 'btnNhModalClose', cancelButtonId: 'btnNhModalCancel',
        openPreview: openNhImportPreview, closeModal: closeNhImportModal,
        updateCommitButton: updateNhCommitButton, commit: commitNhImport,
        resetSourceFeed: () => brokerRealizedFeedController.resetBrokerFeed(nhRealizedState),
        invalidateDestination: () => brokerRealizedFeedController.invalidateImportSelection(nhRealizedState),
        sourceAccountChanged: key => {
          const mappedId = brokerRealizedFeedController.mappedDestinationAccountId(nhRealizedState, key);
          nhRealizedState.sourceAccountKey = key;
          nhRealizedState.mappedDestAccountId = mappedId;
        },
      });
    }

    return Object.freeze({
      nhRealizedState,
      kiwoomRealizedState,
      kbRealizedState,
      refreshBrokerImportedResults,
      populateOpenApiDestinationAccounts,
      showNhMessage,
      hideNhMessage,
      setNhLoading,
      nhSafeError,
      nhSelectedItems,
      populateNhSourceAccounts,
      checkNhStatus,
      populateNhDestinationAccounts,
      fetchNhRealizedFeed,
      nhNumber,
      renderNhFeedTable,
      updateNhSelectionUI,
      openNhImportPreview,
      renderNhPreviewModal,
      updateNhCommitButton,
      closeNhImportModal,
      commitNhImport,
      showKiwoomMessage,
      hideKiwoomMessage,
      setKiwoomLoading,
      kiwoomSafeError,
      kiwoomSelectedItems,
      populateKiwoomSourceAccounts,
      checkKiwoomStatus,
      populateKiwoomDestinationAccounts,
      fetchKiwoomRealizedFeed,
      kiwoomNumber,
      renderKiwoomFeedTable,
      updateKiwoomSelectionUI,
      openKiwoomImportPreview,
      renderKiwoomPreviewModal,
      updateKiwoomCommitButton,
      closeKiwoomImportModal,
      commitKiwoomImport,
      initKiwoomRealizedUI,
      showKbMessage,
      hideKbMessage,
      setKbLoading,
      kbSafeError,
      kbSelectedItems,
      populateKbSourceAccounts,
      checkKbStatus,
      populateKbDestinationAccounts,
      fetchKbRealizedFeed,
      kbNumber,
      renderKbFeedTable,
      updateKbSelectionUI,
      openKbImportPreview,
      renderKbPreviewModal,
      updateKbCommitButton,
      closeKbImportModal,
      commitKbImport,
      initKbRealizedUI,
      initNhRealizedUI,
    });
  }

  window.WealthOpenApiImportController = Object.freeze({ create });
})();
