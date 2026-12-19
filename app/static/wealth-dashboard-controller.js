(() => {
  'use strict';

  function create(app) {
    let dashboardOwner = null;
    const ownsDashboard = () => !window.WealthAuthSession || window.WealthAuthSession.isCurrent(dashboardOwner);
    function selectOwner(owner) {
      if (app.currentOwner !== (owner || '모두') && typeof app.invalidateStartupReads === 'function') app.invalidateStartupReads();
      app.currentOwner = owner || '모두';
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
        app.api(`/api/actual-dividends?owner=${encodeURIComponent(owner)}&year=all`),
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
      app.loadAssetRecords(effectiveOwner);
      if (app.isLedgerViewActive()) app.loadLedger();
    }

    function renderSummary(data) {
      const owner = app.currentOwner || '모두';
      const { card, home } = app.dashboardOwnerModel.buildDashboardSummary(data, owner, app.dashboardInputs, app.getKstYearMonth);
      app.investmentSummaryView.renderSummary(card);
      if (!ownsDashboard()) return;
      window.dispatchEvent(new CustomEvent('wealth:summary', { detail: {
        ...home,
        insuranceReturn: window.WealthInsuranceReturnDisplay?.(data.insurance_accounts || app.dashboardInputs.rawInsuranceAccounts || [], owner),
      }}));
    }

    function render(data) {
      globalThis.WealthStartup?.count('render');
      app.dashboard = data;
      app.renderSummary(data);
      app.renderAccounts(data.accounts);
      app.renderSavings(data.savings_accounts || [], data.bank_accounts || [], data.loan_accounts || [], app.currentOwner);
      app.renderInsurance(data.insurance_accounts || [], app.currentOwner);
      app.renderRealEstate(data.real_estates || [], app.currentOwner, data.sold_real_estates);
      app.renderInvestmentView(data);
      if (!ownsDashboard()) return;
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
        throw error;
      }
      if (generation !== app.loadDashboard.generation || (session && !session.isCurrent(owner))) {
        globalThis.WealthStartup?.count('stale_ignored'); return;
      }
      dashboardOwner = owner;
      app.rawDashboard = data;
      app.dashboard = data;
      app.renderWithOwner(data, app.currentOwner);
      globalThis.WealthStartup?.dashboardRendered(data);
    }

    return Object.freeze({ selectOwner, updateOverviewCardsAllTime, renderWithOwner, renderSummary, render, loadDashboard });
  }

  window.WealthDashboardController = Object.freeze({ create });
})();
