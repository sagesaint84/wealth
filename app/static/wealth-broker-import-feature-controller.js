/* Broker import workflows and their screen bindings. Provider contracts stay in their adapters. */
(() => {
  'use strict';

  function create(app) {
    const { window, document, brokerUI, html, number, money } = app;

    // Display-only adapters: never mutate rows or calculate financial results.
    function brokerRealizedDisplayRow(row, { market, currency, formatNumber, toss = false, kis = false }) {
      const present = value => value !== null && value !== undefined && value !== '';
      const amount = value => present(value) ? (toss ? (currency === 'USD' ? number(value, 2) : money(value)) : kis
        ? (market === 'us' ? Number(value).toLocaleString('en-US', { minimumFractionDigits: 2 }) : window.WealthFormat.roundGroupedKoKr(value))
        : formatNumber(value, currency === 'USD' ? 2 : 0)) : '';
      const rawAmount = field => toss ? row[field]?.[currency === 'USD' ? 'usd' : 'krw']
        : (kis && market === 'us' ? (row['foreign_' + field] ?? row[field]) : row[field]);
      const pnl = toss ? row.profit_loss?.[currency === 'USD' ? 'usd' : 'krw'] : kis ? row.profit_loss : row.pnl;
      const actualCurrency = toss ? currency : (row.currency || currency);
      const fees = [];
      if (present(row.fee)) fees.push('수수료 ' + amount(row.fee));
      if (present(row.tax)) fees.push('제세금 ' + amount(row.tax));
      if (market === 'us' && present(row.expenses_total)) fees.push('해외 제비용 합계 ' + amount(row.expenses_total));
      if (kis && market === 'us') {
        if (present(row.profit_loss_krw)) fees.push('원화손익 ' + window.WealthFormat.roundGroupedKoKr(row.profit_loss_krw) + '원');
        if (present(row.fx_rate)) fees.push('환율 @' + Number(row.fx_rate).toFixed(1));
      }
      const marketValue = toss ? row.market_type : market;
      return {
        date: row.date || '', name: row.name || '', code: row.code || row.symbol || row.product_code || '',
        context: [marketValue, actualCurrency].filter(Boolean).join(' / '),
        type: row.trade_type || row.transaction_type || '',
        quantity: present(row.quantity) ? (kis ? Number(row.quantity).toLocaleString() : formatNumber(row.quantity, toss && !Number.isInteger(Number(row.quantity)) ? 2 : 0)) : '',
        buy: amount(rawAmount('buy_amount')), sell: amount(rawAmount('sell_amount')),
        pnl: present(pnl) ? (Number(pnl) > 0 ? '+' : '') + (kis && market === 'us'
          ? Number(pnl).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : amount(pnl)) : '',
        tone: present(pnl) ? (Number(pnl) > 0 ? 'pos' : Number(pnl) < 0 ? 'neg' : '') : '',
        rate: present(row.profit_rate) ? (Number(row.profit_rate) > 0 ? '+' : '') + Number(row.profit_rate).toFixed(2) + '%' : '',
        expenses: fees.join(' · '),
      };
    }

    function brokerRealizedDateKey(value) {
      return window.WealthBrokerRealizedFeedController.dateKey(value);
    }

    function sortBrokerRealizedFeedRows(rows, tokens) {
      return window.WealthBrokerRealizedFeedController.sortRows(rows, tokens);
    }

    function brokerPreviewStatusLabel(status) {
      const labels = {
        NEW: '신규 등록 가능',
        ALREADY_IMPORTED: '이미 가져옴',
        POSSIBLE_DUPLICATE: '중복 의심',
        INVALID: '유효하지 않음',
      };
      return labels[status] || '유효하지 않음';
    }

    function brokerImportPreference(state, index) {
      if (!state.importPreferences) {
        state.importPreferences = new Map();
      }
      let pref = state.importPreferences.get(index);
      if (!pref) {
        pref = {
          stock_type: 'general',
          ipo_subscription_fee_krw: 2000,
        };
        state.importPreferences.set(index, pref);
      }
      return pref;
    }

    function brokerImportSelectedItem(state, index) {
      const row = state.rows?.[index];
      const token = state.selectionTokens?.[index] || '';
      if (!row || !token) return null;
      const pref = brokerImportPreference(state, index);
      return {
        row,
        selection_token: token,
        wealth_import: {
          stock_type: pref.stock_type === 'ipo' ? 'ipo' : 'general',
          ipo_subscription_fee_krw: pref.stock_type === 'ipo' ? Number(pref.ipo_subscription_fee_krw ?? 2000) : 0,
        },
      };
    }

    function syncBrokerRowImportOptions(state) {
      const screen = realizedBrokerScreens.find(screen => screen.state === state);
      const body = screen && document.getElementById(screen.cardId)?.querySelector('.toss-wts-table tbody');
      if (!body) return;
      brokerUI.renderFeedImportOptions(body, {
        resolvePreference: index => brokerImportPreference(state, index),
        isImported: index => state.importedIndices.has(index),
        rowName: index => state.rows[index]?.name || '종목',
        onStockType(index, value) {
          brokerImportPreference(state, index).stock_type = value;
          state.previewTicket = null;
        },
        onFeeInput(index, value) {
          brokerImportPreference(state, index).ipo_subscription_fee_krw = value === '' ? '' : parseInt(value, 10);
          state.previewTicket = null;
        },
      });
    }

    function getBrokerContextByOverlayId(overlayId) {
      if (overlayId === 'wtsImportModalOverlay') {
        return {
          brokerKey: 'toss',
          state: tossWtsState,
          refreshPreview: openWtsImportPreview,
          commitButtonId: 'btnWtsConfirmCommit',
        };
      }
      if (overlayId === 'kisImportModalOverlay') {
        return {
          brokerKey: 'kis',
          state: kisRealizedState,
          refreshPreview: openKisImportPreview,
          commitButtonId: 'btnKisConfirmCommit',
        };
      }
      if (overlayId === 'nhImportModalOverlay') {
        return {
          brokerKey: 'nh',
          state: nhRealizedState,
          refreshPreview: openNhImportPreview,
          commitButtonId: 'btnNhConfirmCommit',
        };
      }
      if (overlayId === 'kiwoomImportModalOverlay') {
        return {
          brokerKey: 'kiwoom',
          state: kiwoomRealizedState,
          refreshPreview: openKiwoomImportPreview,
          commitButtonId: 'btnKiwoomConfirmCommit',
        };
      }
      if (overlayId === 'kbImportModalOverlay') {
        return {
          brokerKey: 'kb',
          state: kbRealizedState,
          refreshPreview: openKbImportPreview,
          commitButtonId: 'btnKbConfirmCommit',
        };
      }
      return null;
    }

    let brokerPreviewRefreshTimer = null;
    function scheduleBrokerPreviewRefresh(overlayId) {
      if (brokerPreviewRefreshTimer) clearTimeout(brokerPreviewRefreshTimer);
      const scheduledState = getBrokerContextByOverlayId(overlayId)?.state;
      const scheduledRevision = scheduledState?.selectionRevision;
      brokerPreviewRefreshTimer = setTimeout(async () => {
        brokerPreviewRefreshTimer = null;
        const ctx = getBrokerContextByOverlayId(overlayId);
        const overlay = document.getElementById(overlayId);
        if (ctx && ctx.refreshPreview && overlay?.style.display === 'flex' && !ctx.state.importing && ctx.state.selectionRevision === scheduledRevision) {
          await ctx.refreshPreview();
        }
      }, 350);
    }

    function setModalRecalculating(overlayId, isRecalculating) {
      const ctx = getBrokerContextByOverlayId(overlayId);
      if (!ctx) return;
      const commitBtn = document.getElementById(ctx.commitButtonId);
      if (commitBtn && isRecalculating) {
        window.WealthOperationFeedback.setButtonPending(commitBtn, true, '재계산 중...');
      }
    }

    function brokerImportPnlPresentation(candidate, value) {
      const numeric = Number(value ?? 0);
      const amount = Number.isFinite(numeric) ? numeric : 0;
      const market = String(candidate?.market_type || candidate?.market || '').trim().toUpperCase();
      const currency = String(
        candidate?.currency || (market === 'US' || market === 'OVERSEAS' ? 'USD' : 'KRW')
      ).trim().toUpperCase();

      const sign = amount > 0 ? '+' : (amount < 0 ? '-' : '');
      const absolute = Math.abs(amount);
      const text = currency === 'USD'
        ? `${sign}$${number(absolute, 2)}`
        : `${sign}${money(absolute)}`;
      const toneClass = amount > 0
        ? 'pnl-positive'
        : (amount < 0 ? 'pnl-negative' : '');
      return { text, toneClass };
    }

    function brokerImportNameSizeClass(name) {
      const compactLength = Array.from(String(name || '').replace(/\s+/g, '')).length;
      if (compactLength >= 24) return 'is-very-long';
      if (compactLength >= 17) return 'is-long';
      return '';
    }

    function renderBrokerImportPreviewDetails(data, overlayId) {
      window.WealthBrokerImportPreviewScreenController.renderDetails({
        document, overlayId,
        prepare() {
          const ctx = getBrokerContextByOverlayId(overlayId);
          const state = ctx?.state;
          const selectedIndices = state ? Array.from(state.selectedIndices || []).sort((a, b) => a - b) : [];
          return {
            data, brokerImportPreviewRow: brokerUI.brokerImportPreviewRow,
            renderStockTypeOptions: brokerUI.renderStockTypeOptions,
            formatters: { brokerImportNameSizeClass, brokerImportPnlPresentation },
            resolveRow(item) {
              const choice = item.wealth_import;
              const feedIndex = selectedIndices[item.index] !== undefined ? selectedIndices[item.index] : item.index;
              const preference = state ? brokerImportPreference(state, feedIndex) : choice;
              return { feedIndex, preference };
            },
            async onStockTypeChange(event) {
              const fIdx = Number(event.target.dataset.feedIndex);
              const val = event.target.value;
              if (state?.importing) return;
              if (state) {
                const pref = brokerImportPreference(state, fIdx);
                pref.stock_type = val === 'ipo' ? 'ipo' : 'general';
                if (pref.stock_type === 'ipo') {
                  if (pref.ipo_subscription_fee_krw === '' || pref.ipo_subscription_fee_krw == null || Number(pref.ipo_subscription_fee_krw) === 0) {
                    pref.ipo_subscription_fee_krw = 2000;
                  }
                }
                state.previewTicket = null;
                if (ctx?.brokerKey === 'toss') {
                  tossWtsState.previewTicket = null;
                }
                if (ctx) {
                  syncBrokerRowImportOptions(state);
                }
              }
              setModalRecalculating(overlayId, true);
              if (ctx?.refreshPreview) {
                await ctx.refreshPreview();
              }
            },
            onFeeInput(event) {
              const fIdx = Number(event.target.dataset.feedIndex);
              if (state?.importing) return;
              if (state) {
                const pref = brokerImportPreference(state, fIdx);
                pref.ipo_subscription_fee_krw = event.target.value;
                state.previewTicket = null;
                if (ctx?.brokerKey === 'toss') {
                  tossWtsState.previewTicket = null;
                }
                if (ctx) {
                  syncBrokerRowImportOptions(state);
                }
              }
              setModalRecalculating(overlayId, true);
              scheduleBrokerPreviewRefresh(overlayId);
            },
            async onFeeChange() {
              if (brokerPreviewRefreshTimer) {
                clearTimeout(brokerPreviewRefreshTimer);
                brokerPreviewRefreshTimer = null;
              }
              if (ctx?.refreshPreview) {
                await ctx.refreshPreview();
              }
            },
          };
        },
      });
    }

    // ── 한국투자증권 (KIS) 실현손익 피드 및 선택 가져오기 ────────────────────────
    // Display-only masking for destination account labels.  It deliberately never
    // changes the persisted account name or the value submitted to the server.
    function maskAccountDisplayLabel(value) {
      if (typeof value !== 'string') return value || '';
      return value.replace(/[\d*](?:[\d* -]*[\d*])?/g, matched => {
        const positions = [...matched].map((char, index) => /\d/.test(char) ? index : -1).filter(index => index >= 0);
        const alreadyMasked = matched.includes('**');
        if (positions.length < 8 && !alreadyMasked) return matched;
        const visible = new Set(positions.slice(-4));
        return [...matched].map((char, index) => /\d/.test(char) && !visible.has(index) ? '*' : char).join('');
      });
    }

    function realizedBrokerId(value) {
      const text = String(value || '').trim().toLowerCase();
      if (['kis', '한국투자증권', '한투'].includes(text)) return 'kis';
      if (['nh', 'nh투자증권', '나무', 'namuh', 'qv', 'nh투자증권(나무)', '나무증권'].includes(text)) return 'nh';
      if (['kiwoom', '키움증권', '키움', '영웅문'].includes(text)) return 'kiwoom';
      if (['kb', 'kb증권', 'm-able', '마블', '현대증권', 'kb securities'].includes(text)) return 'kb';
      return '';
    }

    function realizedDestinationAccounts(accounts, provider, candidateIds) {
      const allowedIds = Array.isArray(candidateIds) ? new Set(candidateIds.map(String)) : null;
      return accounts.filter(account => (
        realizedBrokerId(account.broker) === provider
        && (!allowedIds || allowedIds.has(String(account.id || '')))
      ));
    }

    function switchRealizedBroker(broker) {
      if (broker === 'toss_api') {
        realizedBrokerScreens.forEach(screen => {
          document.getElementById(screen.tabId)?.classList.remove('active');
          const card = document.getElementById(screen.cardId);
          if (card) card.style.display = 'none';
        });
        document.getElementById('btnTabBrokerTossApi')?.classList.add('active');
        const card = document.getElementById('tossApiShadowCard');
        if (card) card.style.display = 'block';
      void loadTossPeriodAccounts();
        return;
      }
      document.getElementById('btnTabBrokerTossApi')?.classList.remove('active');
      const shadowCard = document.getElementById('tossApiShadowCard');
      if (shadowCard) shadowCard.style.display = 'none';
      brokerUI.showBrokerScreen(realizedBrokerScreens, broker);
      void checkRealizedScreen(broker).catch(() => {});
    }

    const checkingRealized = new Map();
    function checkRealizedScreen(key) {
      const screen = realizedBrokerScreens.find(item => item.key === key);
      if (!screen) return Promise.resolve();
      if (!checkingRealized.has(key)) {
        const pending = Promise.resolve().then(() => screen.onCheck())
          .finally(() => checkingRealized.delete(key));
        checkingRealized.set(key, pending);
      }
      return checkingRealized.get(key);
    }

    let autoRealizedPending = null;
    function activateRealizedAuto() {
      if (!window.WealthAuthSession?.capture()) return;
      const active = realizedBrokerScreens.find(item =>
        document.getElementById(item.tabId)?.classList.contains('active'));
      void checkRealizedScreen(active?.key || 'toss').catch(() => {});
      if (autoRealizedPending) return;
      const status = document.getElementById('realizedAutoStatus');
      if (status) status.textContent = '자동 조회 중';
      autoRealizedPending = app.api('/api/realized-auto-collect', {method:'POST'})
        .then(result => {
          if (status) status.textContent = result.status === 'partial' ? '일부 내역 확인 필요' : '';
          if (result.pnl) void window.loadRealizedPnl?.();
        })
        .catch(() => { if (status) status.textContent = '자동 조회 실패'; })
        .finally(() => { autoRealizedPending = null; });
    }

    async function tossJsonResponse(response) {
      const raw = await response.text();
      let data = null;
      try { data = raw ? JSON.parse(raw) : {}; }
      catch {
        throw new Error(response.ok ? 'INVALID_SERVER_RESPONSE' : `HTTP_${response.status}`);
      }
      if (!response.ok) throw new Error(data?.code || `HTTP_${response.status}`);
      return data;
    }

    let tossPeriodAccountRead = null;
    async function loadTossPeriodAccounts() {
      const select = document.getElementById('tossPeriodAccount');
      if (!select || select.dataset.loaded) return;
      if (tossPeriodAccountRead) return tossPeriodAccountRead;
      tossPeriodAccountRead = (async () => {
      try {
        const response = await window.fetch('/api/trade-journal/realized-period-accounts', {
          credentials:'same-origin', cache:'no-store', signal:globalThis.AbortSignal?.timeout?.(30000)
        });
        const data = await tossJsonResponse(response);
        select.replaceChildren(new Option('계좌 선택', ''));
        for (const account of data.accounts || []) select.add(new Option(account.label + ' (' + account.owner + ')', account.id));
        if (data.accounts?.length === 1) select.value = data.accounts[0].id;
        document.getElementById('tossPeriodFrom').value = data.from_date;
        document.getElementById('tossPeriodTo').value = data.to_date;
        select.dataset.loaded = 'true';
      } catch (error) {
        document.getElementById('tossApiShadowSummary').textContent = '계좌 목록 조회 실패 · ' + error.message;
      }
      })();
      try { await tossPeriodAccountRead; }
      finally { tossPeriodAccountRead = null; }
    }

    async function fetchTossShadow() {
      const button = document.getElementById('btnFetchTossApiShadow');
      const summary = document.getElementById('tossApiShadowSummary');
      if (!button || button.disabled) return;
      await loadTossPeriodAccounts();
      const account = document.getElementById('tossPeriodAccount').value;
      const from = document.getElementById('tossPeriodFrom').value;
      const to = document.getElementById('tossPeriodTo').value;
      if (!account || !from || !to || from > to) {
        summary.textContent = '대조 계좌와 조회 기간을 선택하세요.';
        return;
      }
      button.disabled = true;
      summary.textContent = '토스 API 체결과 WTS 손익을 조회하는 중입니다…';
      const body = document.getElementById('tossApiShadowTableBody');
      body.innerHTML = '<tr><td colspan="9" class="toss-wts-empty">조회 중…</td></tr>';
      try {
        const response = await window.fetch('/api/trade-journal/realized-period-comparison', {
          method:'POST', credentials:'same-origin', headers:{'Content-Type':'application/json', Accept:'application/json'},
          cache:'no-store', body:JSON.stringify({account_id:account, from_date:from, to_date:to})
        });
        const data = await tossJsonResponse(response);
        const rows = data.comparisons || [];
        const messages = {api_required:'토스 OpenAPI 설정이 필요합니다.', account_mapping_required:'토스 API 계좌 연결을 확인하세요.',
          wts_range_adjusted:'WTS가 요청 기간 일부를 지원하지 않아 대조를 중단했습니다.'};
        if (messages[data.status]) {
          summary.textContent = messages[data.status];
          body.innerHTML = '<tr><td colspan="9" class="toss-wts-empty">대조할 수 없습니다.</td></tr>';
          return;
        }
        summary.textContent = `${from} ~ ${to} · ${rows.length}건` +
          (data.wts_status !== 'ok' ? ' · WTS 조회 불가 · API 계산만 표시' : '') +
          (data.status === 'partial' ? ' · API 일부 조회 실패' : '') +
          (data.cost_basis === 'history_estimate' ? ' · 최근 체결 기반 원가 추정' : '') +
          (!data.cost_available ? ' · 이전 매입 원가 미확인 시 API 계산손익은 공란' : '') +
          ' · WTS 계좌 범위 미검증';
        const amount = value => value == null ? '—' : Number(value).toLocaleString('ko-KR', {maximumFractionDigits:4});
        body.replaceChildren(...rows.slice().reverse().map(row => {
          const tr = document.createElement('tr');
          for (const value of [row.date, row.market === 'us' ? '해외' : '국내', row.name || row.code,
            amount(row.api_quantity), amount(row.wts_quantity), amount(row.api_buy_amount), amount(row.api_pnl),
            amount(row.wts_pnl), amount(row.difference), row.status]) {
            const td = document.createElement('td'); td.textContent = String(value); tr.append(td);
          }
          return tr;
        }));
        if (!rows.length) body.innerHTML = '<tr><td colspan="9" class="toss-wts-empty">선택 기간의 매도 내역이 없습니다.</td></tr>';
      } catch (error) {
        const code = error.message || '응답 오류';
        summary.textContent = code.includes('CONFIRM') || code.includes('RUNTIME')
          ? '토스 WTS 상태 확인을 먼저 완료하세요. 자동 저장 연결은 필요하지 않습니다.'
          : `대조 결과 조회 실패 (${code}). 토스 API·WTS 상태를 확인하세요.`;
        body.innerHTML = '<tr><td colspan="9" class="toss-wts-empty">조회에 실패했습니다.</td></tr>';
      } finally {
        button.disabled = false;
      }
    }

    const shared = {
      refreshImportedResults: kind => window.WealthFinancialRefresh.afterBrokerImport(app, kind),
      brokerImportSelectedItem,
      brokerPreviewStatusLabel,
      brokerRealizedDisplayRow,
      initNhRealizedUI: () => openApi.initNhRealizedUI(),
      maskAccountDisplayLabel,
      realizedDestinationAccounts,
      renderBrokerImportPreviewDetails,
      syncBrokerRowImportOptions,
    };
    const toss = window.WealthTossWtsImportController.create(app, shared);
    shared.brokerRealizedFeedController = window.WealthBrokerRealizedFeedController.create();
    const kis = window.WealthKisImportController.create(app, shared);
    const openApi = window.WealthOpenApiImportController.create(app, shared);

    const { tossWtsState, openWtsImportPreview, checkTossWtsStatus, fetchTossWtsRealizedFeed } = toss;
    const { kisRealizedState, openKisImportPreview, checkKisStatus, fetchKisRealizedFeed } = kis;
    const {
      nhRealizedState, openNhImportPreview, checkNhStatus, fetchNhRealizedFeed,
      kiwoomRealizedState, openKiwoomImportPreview, checkKiwoomStatus, fetchKiwoomRealizedFeed,
      kbRealizedState, openKbImportPreview, checkKbStatus, fetchKbRealizedFeed,
    } = openApi;

    const realizedBrokerScreens = [
      { key: 'toss',
        state: tossWtsState, importBarId: 'tossWtsImportBar', destinationId: 'wtsDestinationAccount', importButtonId: 'btnWtsImportSelected', selectedCountId: 'wtsSelectedCountBadge',
        name: '토스증권', connection: 'WTS', markets: '국내·해외', notice: 'WTS 런타임·세션 및 계좌 범위를 확인하세요. 조회 자료는 가져오기 전 Wealth 자산·실현손익 합계에 반영되지 않습니다.',
        statusIds: ['tossWtsStatusText', 'tossWtsIncomeStatusText'], bannerId: 'tossWtsBannerText', tabId: 'btnTabBrokerToss', cardId: 'tossWtsCard', fromId: 'tossWtsFromDate', toId: 'tossWtsToDate',
        checkId: 'btnCheckTossWtsStatus', onCheck: checkTossWtsStatus, fetchId: 'btnFetchTossWtsFeed', onFetch: fetchTossWtsRealizedFeed },
      { key: 'kis',
        state: kisRealizedState, importBarId: 'kisImportBar', destinationId: 'kisDestinationAccount', importButtonId: 'btnKisImportSelected', selectedCountId: 'kisSelectedCountBadge',
        name: '한국투자증권', connection: 'OpenAPI', markets: '국내·해외', notice: 'API 키와 원본 계좌 설정을 확인하세요. 계좌 범위는 상태 확인 응답을 확인해야 합니다.',
        statusIds: ['kisStatusText'], bannerId: 'kisBannerText', tabId: 'btnTabBrokerKis', cardId: 'kisRealizedCard', fromId: 'kisFromDate', toId: 'kisToDate',
        checkId: 'btnCheckKisStatus', onCheck: checkKisStatus, fetchId: 'btnFetchKisFeed', onFetch: fetchKisRealizedFeed },
      { key: 'nh',
        state: nhRealizedState, importBarId: 'nhImportBar', destinationId: 'nhDestinationAccount', importButtonId: 'btnNhImportSelected', selectedCountId: 'nhSelectedCountBadge',
        name: 'NH투자증권', connection: 'OpenAPI', markets: '국내·해외', notice: '마스킹된 원본 계좌를 선택한 뒤 조회하세요.',
        statusIds: ['nhStatusText'], bannerId: 'nhBannerText', tabId: 'btnTabBrokerNh', cardId: 'nhRealizedCard', fromId: 'nhFromDate', toId: 'nhToDate',
        checkId: 'btnCheckNhStatus', onCheck: checkNhStatus, fetchId: 'btnFetchNhFeed', onFetch: fetchNhRealizedFeed },
      { key: 'kiwoom',
        state: kiwoomRealizedState, importBarId: 'kiwoomImportBar', destinationId: 'kiwoomDestinationAccount', importButtonId: 'btnKiwoomImportSelected', selectedCountId: 'kiwoomSelectedCountBadge',
        name: '키움증권', connection: 'OpenAPI', markets: '국내·해외', notice: '마스킹된 원본 계좌를 선택한 뒤 조회하세요.',
        statusIds: ['kiwoomStatusText'], bannerId: 'kiwoomBannerText', tabId: 'btnTabBrokerKiwoom', cardId: 'kiwoomRealizedCard', fromId: 'kiwoomFromDate', toId: 'kiwoomToDate',
        checkId: 'btnCheckKiwoomStatus', onCheck: checkKiwoomStatus, fetchId: 'btnFetchKiwoomFeed', onFetch: fetchKiwoomRealizedFeed },
      { key: 'kb',
        state: kbRealizedState, importBarId: 'kbImportBar', destinationId: 'kbDestinationAccount', importButtonId: 'btnKbImportSelected', selectedCountId: 'kbSelectedCountBadge',
        name: 'KB증권', connection: 'OpenAPI', markets: '국내', notice: '국내주식 실현손익만 지원합니다. 마스킹된 원본 계좌를 선택하세요.',
        statusIds: ['kbStatusText'], bannerId: 'kbBannerText', tabId: 'btnTabBrokerKb', cardId: 'kbRealizedCard', fromId: 'kbFromDate', toId: 'kbToDate',
        checkId: 'btnCheckKbStatus', onCheck: checkKbStatus, fetchId: 'btnFetchKbFeed', onFetch: fetchKbRealizedFeed },
    ];

    function initializeScreens() {
      brokerUI.initializeBrokerScreens(realizedBrokerScreens, switchRealizedBroker, [
        { fromId: 'tossWtsIncomeFromDate', toId: 'tossWtsIncomeToDate' },
      ]);
      document.getElementById('btnTabBrokerTossApi')?.addEventListener('click', () => switchRealizedBroker('toss_api'));
      document.getElementById('btnFetchTossApiShadow')?.addEventListener('click', fetchTossShadow);
    }

    function bindEvents() {
      toss.initTossWtsUI();
      kis.initKisRealizedUI();
      openApi.initKiwoomRealizedUI();
      openApi.initKbRealizedUI();
    }

    const actions = Object.freeze({
      ...toss,
      ...kis,
      ...openApi,
      brokerRealizedDisplayRow,
      brokerRealizedDateKey,
      sortBrokerRealizedFeedRows,
      brokerPreviewStatusLabel,
      brokerImportPreference,
      brokerImportSelectedItem,
      syncBrokerRowImportOptions,
      getBrokerContextByOverlayId,
      scheduleBrokerPreviewRefresh,
      setModalRecalculating,
      brokerImportPnlPresentation,
      brokerImportNameSizeClass,
      renderBrokerImportPreviewDetails,
      maskAccountDisplayLabel,
      realizedBrokerId,
      realizedDestinationAccounts,
      setRealizedDestinationEmptyMessage: brokerUI.setRealizedDestinationEmptyMessage,
      switchRealizedBroker,
      activateRealizedAuto,
    });

    return Object.freeze({ actions, initializeScreens, bindEvents });
  }

  window.WealthBrokerImportFeatureController = Object.freeze({ create });
})();
