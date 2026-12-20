(() => {
  'use strict';

  function brokerRealizedDateKey(value) {
    if (!value) return '';
    return String(value).replace(/[^0-9]/g, '').slice(0, 8);
  }

  function sortBrokerRealizedFeedRows(rows, tokens) {
    const list = (rows || []).map((row, idx) => ({
      row,
      token: (tokens && tokens[idx]) || '',
      originalIndex: idx,
    }));
    list.sort((a, b) => {
      const dateA = brokerRealizedDateKey(a.row?.date || a.row?.trad_dt || a.row?.trade_date || '');
      const dateB = brokerRealizedDateKey(b.row?.date || b.row?.trad_dt || b.row?.trade_date || '');
      if (dateA !== dateB) {
        return dateA < dateB ? 1 : -1; // newest first
      }
      const codeA = String(a.row?.code || a.row?.pdno || a.row?.symbol || a.row?.product_code || '');
      const codeB = String(b.row?.code || b.row?.pdno || b.row?.symbol || b.row?.product_code || '');
      if (codeA !== codeB) {
        return codeA.localeCompare(codeB);
      }
      const hashA = String(a.row?.canonical_hash || '');
      const hashB = String(b.row?.canonical_hash || '');
      if (hashA !== hashB) {
        return hashA.localeCompare(hashB);
      }
      const occA = Number(a.row?.source_occurrence || 0);
      const occB = Number(b.row?.source_occurrence || 0);
      if (occA !== occB) {
        return occA - occB;
      }
      return a.originalIndex - b.originalIndex;
    });
    return {
      rows: list.map(item => item.row),
      selectionTokens: list.map(item => item.token),
    };
  }

  function create() {
    function applySuccessfulFeed(state, rows, selectionTokens) {
      const sortedFeed = sortBrokerRealizedFeedRows(rows, selectionTokens);
      state.rows = sortedFeed.rows;
      state.selectionTokens = sortedFeed.selectionTokens;
      state.selectedIndices.clear();
      state.importedIndices.clear();
      state.importPreferences?.clear();
      state.previewTicket = null;
    }

    function resetBrokerFeed(state) {
      state.feedRevision = (state.feedRevision || 0) + 1;
      state.rows = [];
      state.selectionTokens = [];
      state.selectedIndices.clear();
      state.importedIndices.clear();
      state.importPreferences?.clear();
      clearImportPreview(state);
      if ('previewData' in state) state.previewData = null;
      if ('currentPreviewClassification' in state) state.currentPreviewClassification = null;
    }

    function cancelImportPreview(state) {
      state.selectionRevision = (state.selectionRevision || 0) + 1;
      clearImportPreview(state);
      if ('previewData' in state) state.previewData = null;
      if ('currentPreviewClassification' in state) state.currentPreviewClassification = null;
    }

    function invalidateImportSelection(state) {
      state.importedIndices.clear();
      cancelImportPreview(state);
    }

    function beginPreviewRequest(state, isCurrent = () => true) {
      const feedRevision = state.feedRevision;
      const selectionRevision = state.selectionRevision;
      const previewRevision = (state.previewRevision || 0) + 1;
      state.previewRevision = previewRevision;
      clearImportPreview(state);
      const ownsRequest = () => state.feedRevision === feedRevision && state.previewRevision === previewRevision;
      return {
        ownsRequest,
        isCurrent: () => ownsRequest() && state.selectionRevision === selectionRevision && isCurrent(),
      };
    }

    function selectedImportItems(state, buildItem) {
      return Array.from(state.selectedIndices)
        .sort((a, b) => a - b)
        .map(index => buildItem(state, index))
        .filter(Boolean);
    }

    function captureImportSelection(state) {
      const indices = [...state.selectedIndices].sort((a, b) => a - b)
        .filter(index => state.rows?.[index] && state.selectionTokens?.[index]);
      return { revision: state.feedRevision, selectionRevision: state.selectionRevision, indices };
    }

    function markSelectedRowsImported(state, snapshot, result) {
      if (state.feedRevision !== snapshot.revision || state.selectionRevision !== snapshot.selectionRevision) return;
      // The server may reclassify individual rows at commit time. Use verified
      // per-row positions when present, and totals for older server responses.
      const confirmed = Number(result.imported || 0) + Number(result.already_imported || 0);
      const allConfirmed = result.completed_indices === undefined && confirmed === snapshot.indices.length;
      const submitted = result.completed_indices;
      const positions = Array.isArray(submitted) && submitted.every(i =>
        Number.isInteger(i) && i >= 0 && i < snapshot.indices.length)
        ? new Set(submitted) : null;
      // Older server responses have only totals. Preserve their safe all-or-nothing display.
      const verified = positions && positions.size === submitted.length && positions.size === confirmed
        ? positions : null;
      snapshot.indices.forEach((index, position) => {
        if (verified ? verified.has(position) : allConfirmed) {
          state.importedIndices.add(index);
          state.selectedIndices.delete(index);
        }
      });
    }

    function clearImportPreview(state) {
      state.preview = null;
      state.previewTicket = null;
    }

    async function checkOpenApiStatus({
      state, request, setLoading, hideMessage, showMessage, renderState,
      populateSourceAccounts, updateSelectionUI, errorText, errorFallback,
      configurationWarning, noAccountsWarning,
    }) {
      if (state.loading || state.importing) return;
      setLoading(true);
      hideMessage();
      renderState('checking', '상태 확인 중');
      try {
        const res = await request();
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw data;
        state.status = data;
        state.accounts = Array.isArray(data.accounts) ? data.accounts : [];
        populateSourceAccounts();
        if (!data.configured) {
          const missing = (data.missing_configuration || []).map(key => ({
            api_credentials: 'API 키', account: '계좌번호', product: '상품번호',
          })[key]).filter(Boolean);
          renderState('action_required', missing.length ? '설정 확인 필요 · ' + missing.join(', ') : '미설정 (API 키 필요)');
          showMessage(missing.length ? configurationWarning + ' 필요한 항목 · ' + missing.join(', ') : configurationWarning, 'warning');
        } else if (!state.accounts.length) {
          renderState('action_required', '계좌 미등록');
          showMessage(noAccountsWarning, 'warning');
        } else {
          renderState(state.sourceAccountKey ? 'ready' : 'action_required', '계좌 선택 가능');
        }
      } catch (error) {
        renderState('error', '상태 확인 실패');
        showMessage(errorText(error, errorFallback), 'error');
      } finally {
        setLoading(false);
        updateSelectionUI();
      }
    }

    async function fetchOpenApiRealizedFeed({
      state, request, resolveMarket, setLoading, hideMessage, showMessage,
      renderMetadata, renderFeedTable, updateSelectionUI, emptyMessage, errorText, errorFallback,
    }) {
      if (state.importing) return;
      resetBrokerFeed(state);
      const revision = state.feedRevision;
      renderMetadata(null, 0);
      renderFeedTable();
      updateSelectionUI();
      setLoading(true);
      hideMessage();
      try {
        const res = await request();
        const data = await res.json().catch(() => ({}));
        if (state.feedRevision !== revision) return;
        if (!res.ok) throw data;
        applySuccessfulFeed(state, data.rows || [], data.selection_tokens || []);
        state.preview = null;
        state.market = resolveMarket(data);
        renderMetadata(state.market, state.rows.length);
        renderFeedTable();
        updateSelectionUI();
        if (!state.rows.length) showMessage(emptyMessage, 'info');
      } catch (error) {
        if (state.feedRevision !== revision) return;
        showMessage(errorText(error, errorFallback), 'error');
        renderFeedTable();
      } finally {
        if (state.feedRevision === revision) setLoading(false);
      }
    }

    function mappedDestinationAccountId(state, sourceAccountKey) {
      const sourceAccount = state.accounts.find(account => account.source_account_key === sourceAccountKey);
      return sourceAccount?.auto_selected_account_id || sourceAccount?.mapped_destination_account_id || '';
    }

    async function previewDirectImport({
      state, request, setLoading, updateCommitButton, showMessage, acceptPreview,
      responseError, requestError, invalidateResponseTicket, isCurrent = () => true,
    }) {
      function invalidatePreview() {
        state.previewTicket = null;
        invalidateResponseTicket?.();
        updateCommitButton();
      }

      if (state.importing) return;
      const guard = beginPreviewRequest(state, isCurrent);
      setLoading(true);
      try {
        const response = await request();
        const data = await response.json().catch(() => ({}));
        if (!guard.isCurrent()) return;
        if (!response.ok) {
          invalidatePreview();
          const error = data;
          showMessage(responseError(error, response.status), 'error');
          return;
        }

        acceptPreview(data);
      } catch {
        if (!guard.isCurrent()) return;
        invalidatePreview();
        showMessage(requestError, 'error');
      } finally {
        if (guard.ownsRequest()) setLoading(false);
      }
    }

    async function previewOpenApiImport({
      state, request, setLoading, hideMessage, showMessage, renderPreviewModal,
      updateCommitButton, errorText, errorFallback, isCurrent = () => true,
    }) {
      if (state.importing) return;
      const guard = beginPreviewRequest(state, isCurrent);
      setLoading(true);
      hideMessage();
      try {
        const res = await request();
        const data = await res.json().catch(() => ({}));
        if (!guard.isCurrent()) return;
        if (!res.ok) {
          state.previewTicket = null;
          updateCommitButton();
          throw data;
        }
        state.preview = data;
        state.previewTicket = data.preview_ticket;
        renderPreviewModal(data);
      } catch (error) {
        if (!guard.isCurrent()) return;
        state.previewTicket = null;
        updateCommitButton();
        showMessage(errorText(error, errorFallback), 'error');
      } finally {
        if (guard.ownsRequest()) setLoading(false);
      }
    }

    async function commitDirectImport({
      state, request, closeModal, onCommitted, showMessage, responseError, requestError,
      recoverButton, finish,
    }) {
      const snapshot = captureImportSelection(state);
      try {
        const response = await request();
        if (!response.ok) {
          const error = await response.json().catch(() => ({}));
          showMessage(responseError(error, response.status), 'error');
          recoverButton?.();
          return;
        }

        const result = await response.json();
        markSelectedRowsImported(state, snapshot, result);
        closeModal();
        onCommitted(result);
      } catch {
        showMessage(requestError, 'error');
        recoverButton?.();
      } finally {
        finish?.();
      }
    }

    async function commitOpenApiImport({
      state, destinationAccountId, request, updateCommitButton, updateSelectionUI,
      closeModal, renderFeedTable, showResult, refreshResults, showMessage, errorText, errorFallback,
    }) {
      const snapshot = captureImportSelection(state);
      updateCommitButton();
      const accountId = destinationAccountId();
      try {
        const res = await request(accountId);
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw data;
        markSelectedRowsImported(state, snapshot, data);
        state.previewTicket = null;
        closeModal();
        renderFeedTable();
        updateSelectionUI();
        showResult(data);
        refreshResults();
      } catch (error) {
        showMessage(errorText(error, errorFallback), 'error');
      } finally {
        state.importing = false;
        updateCommitButton();
        updateSelectionUI();
      }
    }

    return Object.freeze({
      applySuccessfulFeed, resetBrokerFeed, cancelImportPreview, invalidateImportSelection, beginPreviewRequest, selectedImportItems, captureImportSelection, markSelectedRowsImported, clearImportPreview, checkOpenApiStatus, fetchOpenApiRealizedFeed,
      mappedDestinationAccountId, previewDirectImport, previewOpenApiImport, commitDirectImport, commitOpenApiImport,
    });
  }

  window.WealthBrokerRealizedFeedController = Object.freeze({ create, sortRows: sortBrokerRealizedFeedRows, dateKey: brokerRealizedDateKey });
})();
