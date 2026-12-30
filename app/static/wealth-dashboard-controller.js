(() => {
  'use strict';

  function create(app) {
    let dashboardOwner = null;
    let showingSavedDashboard = false;
    const ownsDashboard = () => !window.WealthAuthSession || window.WealthAuthSession.isCurrent(dashboardOwner);
    const dataState = window.WealthDashboardDataState.create();
    window.WealthDashboardData = Object.freeze({read: () => ownsDashboard() ? dataState.read() : null});
    const panelVisible = id => !!document.getElementById(id)?.getClientRects().length;
    const pendingPanels = window.WealthVisibleRenderQueue.create({visible: panelVisible, isCurrent: ownsDashboard});
    for (const event of ['wealth:view', 'wealth:asset-category', 'wealth:assets-ready', 'wealth:workspace-visible']) {
      window.addEventListener(event, pendingPanels.flush);
    }
    window.addEventListener('wealth:auth-session', ({detail}) => {
      if (detail?.authenticated === false) {
        pendingPanels.clear(); dataState.clear();
        dashboardOwner = null;
        showingSavedDashboard = false;
        app.rawDashboard = null;
        app.dashboard = null;
        clearInvestmentPreview();
        app.renderHoldingsPreview?.(null, 'clear');
        window.dispatchEvent(new CustomEvent('wealth:dashboard-data', {detail: null}));
      }
    });
    function clearInvestmentPreview() {
      const panel = document.getElementById('summaryPanel');
      if (!panel) return;
      panel.querySelectorAll('strong[id], small[id], [id^="summary"], #totalValue, #updatedAt, #profitRate, #totalStockCount')
        .forEach(node => {
          if (!node.childElementCount && !node.id.endsWith('Label')) node.textContent = '—';
        });
    }
    function restoreInvestment(owner) {
      const card = window.WealthHomePreview?.read('investment', owner);
      if (card?.s && card.realizedView && card.dailyPnl && card.krwCurrency && card.usdCurrency) {
        app.investmentSummaryView.renderSummary(card);
      } else clearInvestmentPreview();
    }
    function restoreHoldings(owner, state = 'loading') {
      const saved = window.WealthHomePreview?.read('holdings', owner);
      app.renderHoldingsPreview?.(saved, state);
    }
    function restoreDashboard() {
      const session = window.WealthAuthSession?.capture();
      const saved = window.WealthHomePreview?.read('dashboard-source');
      if (!session || app.rawDashboard || !saved?.data?.summary || !Array.isArray(saved.data.accounts)) return false;
      dashboardOwner = session;
      showingSavedDashboard = true;
      app.rawDashboard = saved.data;
      app.dashboard = saved.data;
      app.renderWithOwner(saved.data, app.currentOwner);
      return true;
    }
    window.addEventListener('wealth:auth-session', ({detail}) => {
      if (detail?.authenticated) {
        restoreInvestment(app.currentOwner || '모두');
        if (!app.rawDashboard && !restoreDashboard()) restoreHoldings(app.currentOwner || '모두');
        app.renderInvestmentView();
      }
    });
    window.addEventListener('wealth:dashboard-error', () => {
      if (!app.rawDashboard) restoreHoldings(app.currentOwner || '모두', 'error');
    });
    function selectOwner(owner) {
      if (app.currentOwner !== (owner || '모두') && typeof app.invalidateStartupReads === 'function') app.invalidateStartupReads();
      app.currentOwner = owner || '모두';
      if (!app.rawDashboard) {
        restoreInvestment(app.currentOwner);
        restoreHoldings(app.currentOwner);
        app.renderInvestmentView();
      }
      window.dispatchEvent(new CustomEvent('wealth:owner-selected', {detail: app.currentOwner}));
      app.syncHoldingSignalsContext();
      document.querySelectorAll('.family-tabs .family-tab').forEach(t => {
        t.classList.toggle('active', t.dataset.owner === app.currentOwner);
      });
      if (app.rawDashboard) {
        app.renderWithOwner(app.rawDashboard, app.currentOwner);
      } else {
        app.loadAssetRecords(app.currentOwner);
        if (app.isLedgerViewActive()) app.loadLedger();
      }
      app.dividendData = null;
      if (app.currentDividendMode === 'estimated') app.loadDividends(app.currentOwner);
      app.loadActualDividends(app.currentOwner, app.selectedDividendYear);
      app.loadRealizedPnl(app.currentOwner, app.selectedPnlYear, app.currentPnlTradeType);
      app.updateOverviewCardsAllTime(app.currentOwner);
    }

    async function updateOverviewCardsAllTime(owner = app.currentOwner) {
      if (globalThis.WealthStartup?.visible('summaryRealizedPnl') === false) { globalThis.WealthStartup.count('inactive_skipped'); return; }
      const generation = app.updateOverviewCardsAllTime.generation = (app.updateOverviewCardsAllTime.generation || 0) + 1;
      const [pnlResult, dividendResult] = await Promise.allSettled([
        app.api(`/api/realized-pnl?owner=${encodeURIComponent(owner)}&year=all&trade_type=all`),
        app.api(`/api/actual-dividends?owner=${encodeURIComponent(owner)}&year=all&include_tax_evidence=false`),
      ]);
      if (generation !== app.updateOverviewCardsAllTime.generation || owner !== app.currentOwner
          || globalThis.WealthStartup?.visible('summaryRealizedPnl') === false) { globalThis.WealthStartup?.count('stale_ignored'); return; }
      let totalPnl = 0;
      try {
        if (pnlResult.status === 'rejected') throw pnlResult.reason;
        const pnlRes = pnlResult.value;
        if (pnlRes) {
          const pnlView = app.dashboardOwnerModel.buildRealizedPnlDisplaySummary(pnlRes, [], true);
          totalPnl = pnlView.totalPnlKrw;

          const summaryPnlEl = app.$("#summaryRealizedPnl");
          if (summaryPnlEl) {
            summaryPnlEl.textContent = `${totalPnl > 0 ? '+' : ''}${app.money(totalPnl)}`;
            summaryPnlEl.className = `${totalPnl > 0 ? 'gain up' : (totalPnl < 0 ? 'loss down' : '')}`;
          }
          app.investmentSummaryView.renderRealizedPnlCaption(pnlView);
        }
      } catch (err) {
        console.error("핵심 요약 실현손익 갱신 실패:", err);
      }

      try {
        if (dividendResult.status === 'rejected') throw dividendResult.reason;
        const divRes = dividendResult.value;
        if (divRes) {
          const totalActual = Number(divRes.total_actual_dividend_krw || 0) + Number(divRes.total_actual_interest_krw || 0);
          const actualEl = app.$("#summaryActualDividend");
          if (actualEl) {
            actualEl.textContent = app.money(totalActual);
          }

        }
      } catch (err) {
        console.error("핵심 요약 실제 배당금 갱신 실패:", err);
      }
    }

    function renderWithOwner(data, owner) {
      let targetOwner = owner;
      let targetData = data;
      if (typeof data === 'string' && owner === undefined) {
        targetOwner = data;
        targetData = app.rawDashboard || app.dashboard;
      }
      const effectiveOwner = targetOwner || app.currentOwner || '모두';
      const src = app.rawDashboard || targetData || app.dashboard;
      if (!src) return;

      const filteredData = app.dashboardOwnerModel.buildOwnerDashboard(src, effectiveOwner, app.dashboardInputs);
      app.render(filteredData);
      if (!showingSavedDashboard) {
        app.loadAssetRecords(effectiveOwner);
        if (app.isLedgerViewActive()) app.loadLedger();
      }
    }

    function renderSummary(data) {
      const owner = app.currentOwner || '모두';
      const { card, home } = app.dashboardOwnerModel.buildDashboardSummary(data, owner, app.dashboardInputs, app.getKstYearMonth, window.WealthDateHelper.getKstIsoDate);
      app.investmentSummaryView.renderSummary(card);
      if (!ownsDashboard()) return;
      if (showingSavedDashboard) {
        // Prefer the exact saved home summary when it is available.
        const savedSummary = window.WealthHomePreview?.read('summary', owner);
        if (savedSummary?.owner === owner && Number.isFinite(savedSummary.netWorth)
            && Array.isArray(savedSummary.classifications)) return;
        window.dispatchEvent(new CustomEvent('wealth:summary', { detail: {
          ...home, savedPreview: true,
          insuranceReturn: window.WealthInsuranceReturnDisplay?.(data.insurance_accounts || app.dashboardInputs.rawInsuranceAccounts || [], owner),
        }}));
        return;
      }
      const {s, realizedView, ...values} = card;
      window.WealthHomePreview?.write('investment', owner, {...values,
        s: {profit_krw:s.profit_krw, return_rate:s.return_rate},
        realizedView: {winRate:realizedView.winRate, recordCount:realizedView.recordCount,
          completenessNote:realizedView.completenessNote}});
      window.dispatchEvent(new CustomEvent('wealth:summary', { detail: {
        ...home,
        insuranceReturn: window.WealthInsuranceReturnDisplay?.(data.insurance_accounts || app.dashboardInputs.rawInsuranceAccounts || [], owner),
      }}));
    }

    function render(data) {
      globalThis.WealthStartup?.count('render');
      app.dashboard = data;
      app.renderSummary(data);
      const owner = app.currentOwner;
      app.retainDashboardData(data);
      if (ownsDashboard() && !showingSavedDashboard) {
        const holdings = window.WealthHoldingsRowView?.project(data);
        const previous = window.WealthHomePreview?.read('heatmap', owner)?.holdings
          || window.WealthHomePreview?.read('tax-accounts', owner)?.data?.holdings || [];
        if (holdings && window.WealthHeatmapModel) {
          const areas = window.WealthHeatmapModel.withPreviousAreas(holdings.holdings, previous);
          window.WealthHomePreview?.write('heatmap', owner, {holdings:areas, at:Date.now()});
        }
        if (holdings) window.WealthHomePreview?.write('holdings', owner, {data: holdings, at: Date.now()});
        const tax = window.WealthHoldingsRowView?.projectTaxAccounts(data);
        if (tax) window.WealthHomePreview?.write('tax-accounts', owner, {data: tax, at: Date.now()});
        const snapshot = dataState.commit(app.rawDashboard || data, data, owner);
        window.dispatchEvent(new CustomEvent('wealth:dashboard-data', {detail: snapshot}));
      }
      const paintPanel = (id, paint) => pendingPanels.update(id, paint);
      paintPanel('catPanelSecurities', () => app.renderAccounts(data.accounts));
      paintPanel('catPanelBanking', () => app.paintBanking(owner));
      paintPanel('catPanelInsurance', () => app.paintInsurance(owner));
      paintPanel('catPanelRealEstate', () => app.paintRealEstate(owner));
      paintPanel('catPanelTax', () => app.renderAssetTaxInformation());
      window.WealthSectorView?.registerCategories(data.sector_classifications || []);
      app.renderInvestmentView(data);
      if (!ownsDashboard() || showingSavedDashboard) return;
      window.dispatchEvent(new CustomEvent('wealth:portfolio', { detail: {
        accounts: data.accounts || [], holdings: data.holdings || [],
        owner: app.currentOwner, fxRates: data.fx_rates || {},
      }}));
    }

    async function loadDashboard(recordSnapshots = false) {
      const generation = app.loadDashboard.generation = (app.loadDashboard.generation || 0) + 1;
      const suffix = recordSnapshots ? "?record_snapshots=true" : "";
      const session = window.WealthAuthSession;
      const owner = session?.capture();
      if (session && !owner) return;
      let data;
      try {
        data = await app.api(`/api/dashboard${suffix}`, { signal: owner?.signal });
      } catch (error) {
        if (session && !session.isCurrent(owner)) return;
        if (generation === app.loadDashboard.generation) window.dispatchEvent(new Event('wealth:dashboard-error'));
        throw error;
      }
      if (generation !== app.loadDashboard.generation || (session && !session.isCurrent(owner))) {
        globalThis.WealthStartup?.count('stale_ignored'); return;
      }
      dashboardOwner = owner;
      showingSavedDashboard = false;
      // Owner and period summaries also use the records in this response.
      window.WealthHomePreview?.write('dashboard-source', '모두', {at:Date.now(), data});
      app.rawDashboard = data;
      app.dashboard = data;
      app.renderWithOwner(data, app.currentOwner);
      globalThis.WealthStartup?.dashboardRendered(data);
    }

    return Object.freeze({ selectOwner, updateOverviewCardsAllTime, renderWithOwner, renderSummary, render, loadDashboard });
  }

  window.WealthDashboardController = Object.freeze({ create });
})();
