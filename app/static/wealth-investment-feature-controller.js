(() => {
  "use strict";

  function create(app) {
    const {holdingEligibleAccounts,fillHoldingAccountOptions,resolveHoldingDialogAccountSelection}=window.WealthHoldingAccountModel.create(app);
    const holdingFormController = window.WealthHoldingFormController.create({app, fillHoldingAccountOptions});
    let allAssetRecords = [];
    let assetRecords = [];
    let currentRecordPeriod = 'ALL';
    let currentRecordView = window.WealthInvestTabState?.current() === 'tax_accounts' ? 'tax_accounts' : 'combo';
    let currentTaxAccountFilter = 'all'; // 'all' | 'isa' | 'irp' | 'pension_savings' | acc_<id>
    // Stock page is intentionally stock-focused; the former asset/stock UI toggle
    // is no longer user-facing. Asset overview remains on the home page.
    let holdingSortField = 'market_value_krw';
    let holdingSortOrder = 'desc'; // 'asc' | 'desc'
    let taxHoldingSortField = 'market_value_krw';
    let taxHoldingSortOrder = 'desc'; // 'asc' | 'desc'
     // 'asc' | 'desc'
    let heatmapViewMode = localStorage.getItem("heatmap_view_mode") || "treemap"; // 'treemap' | 'cards'
    let heatmapPeriod = localStorage.getItem("heatmap_period") || "1D";
    let heatmapTheme = localStorage.getItem("heatmap_theme") || "kr";
    let heatmapMaxCap = localStorage.getItem("heatmap_max_cap") || "auto";

    let currentMarketPeriod = '1D';
    let currentMarketAllSub = '3Y';

    // Keep the unified chart default until a dashboard period has been selected.
    let recordPeriodSelected = false;

    function syncUnifiedStockPeriod() {
      const modes = window.WealthUnifiedTimeseries?.modes;
      if (recordPeriodSelected && modes) modes.stock = currentRecordPeriod;
    }

    const { setDashboardPeriod, bindMarketPeriod, bindPeriodTabList } = window.WealthDashboardPeriodControls.create({
      document,
      market: {
        setPeriod(period) { currentMarketPeriod = period; },
        getAllSub: () => currentMarketAllSub,
        setAllSub(period) { currentMarketAllSub = period; },
        setRange(scope) {
          currentMarketPeriod='RANGE';
          void app.loadMarketRange(scope);
        },
        render() {
          if (app.marketView.hasData()) app.renderMarkets(app.marketView.getData());
        },
      },
      records: {
        setPeriod(period) {
          currentRecordPeriod = period;
          recordPeriodSelected = true;
          syncUnifiedStockPeriod();
        },
        render() {
          if (assetRecords) renderAssetRecords(assetRecords);
        },
      },
      heatmap: {
        setPeriod(period) {
          heatmapPeriod = period;
          localStorage.setItem('heatmap_period', heatmapPeriod);
        },
        render() {
          renderCurrentHeatmaps();
        },
      },
    });

    const sectorView = window.WealthSectorView.create({
      $: app.$, html: app.html, money: app.money, number: app.number, signClass: app.signClass, document, window, renderHoldings,
      getDashboard: () => app.dashboard, getRawDashboard: () => app.rawDashboard,
    });
    function renderClassifications() { return sectorView.renderClassifications(); }
    function filterHoldingsByClassification(name) { return sectorView.filterHoldingsByClassification(name); }

    const PERIOD_LABELS = {
      "1D": "일간 (전일 대비)",
      "1W": "주간 (7일 전 대비)",
      "1M": "월간 (1개월 전 대비)",
      "1Y": "연간 (1년 전 대비)",
      "TOTAL": "전체 (매입단가 대비)",
    };

    const selectedRate = window.WealthHeatmapModel.selectedRate;

    function getEffectiveCap(period, capSetting, items = []) { return window.WealthHeatmapModel.getEffectiveCap(period, capSetting, items); }

    function getHeatmapColor(rate, maxRate = 15, theme = "kr") { return window.WealthHeatmapModel.getHeatmapColor(rate, maxRate, theme); }

    function updateHeatmapLegendUI(period, theme, maxCap, items = []) {
      heatmapView.renderLegend({
        cap: getEffectiveCap(period, maxCap, items), theme, maxCap,
        periodLabel: PERIOD_LABELS[period] || period,
      });
    }

    // ── 정통 Squarify 트리맵 알고리즘 ──
    function squarify(items, x, y, width, height) { return window.WealthHeatmapModel.squarify(items, x, y, width, height); }

    const heatmapView = window.WealthHeatmapView.create({
      document, $: app.$, html: app.html, number: app.number, money: app.money,
    });

    const renderTreemapContainer = heatmapView.createTreemapRenderer({
      getEffectiveCap, getHeatmapColor, squarify, selectedRate, updateHeatmapLegendUI, bindHeatmapInteractions
    });

    function renderHeatmaps(data, areaOnly = false) {
      const previous = window.WealthHomePreview?.read('heatmap', app.currentOwner)?.holdings || [];
      const holdings = window.WealthHeatmapModel.withPreviousAreas(data?.holdings || [], previous)
        .map(row => areaOnly ? {...row, heatmap_area_only:true} : row);
      const container = app.$("#assetHeatmapContainer");
      if (!container) return;
      if (container.closest('[data-wealth-page="invest"]')?.hidden) return;

      let notice = document.getElementById('heatmapAreaNotice');
      if (!notice) {
        notice = document.createElement('p');
        notice.id = 'heatmapAreaNotice'; notice.className = 'wealth-help';
        notice.setAttribute('role', 'status'); container.after(notice);
      }
      notice.hidden = true;

      if (!holdings.length) {
        heatmapView.renderNoHoldings(container);
        return;
      }

      const items = window.WealthHeatmapModel.groupHoldings(holdings);
      if (items.some(item => selectedRate(item, heatmapPeriod) == null)) {
        notice.textContent = '등락률 미확인 종목은 중립색으로 표시합니다. 면적은 마지막 확인된 평가금액 기준입니다.';
        notice.hidden = false;
      }

      if (heatmapViewMode === 'cards') {
        const maxCap = getEffectiveCap(heatmapPeriod, heatmapMaxCap, items);
        updateHeatmapLegendUI(heatmapPeriod, heatmapTheme, heatmapMaxCap, items);

        const cards = items.map((it) => {
          const rate = selectedRate(it, heatmapPeriod);

          return {
            name: it.name,
            sector: it.sector,
            weight: it.weight,
            value: it.value,
            selectedRate:rate,
            backgroundColor: getHeatmapColor(rate, maxCap, heatmapTheme),
          };
        });
        heatmapView.renderHoldingCards(container, cards, openHeatmapHolding);
      } else {
        renderTreemapContainer(container, items, heatmapPeriod, heatmapTheme, heatmapMaxCap);
      }
    }
    function renderCurrentHeatmaps() {
      if (app.dashboard) return renderHeatmaps(app.dashboard);
      const areas = window.WealthHomePreview?.read('heatmap', app.currentOwner);
      if (areas?.holdings) return renderHeatmaps(areas, true);
      const saved = window.WealthHomePreview?.read('tax-accounts', app.currentOwner);
      if (saved?.data) renderHeatmaps(saved.data, true);
    }

    function openHeatmapHolding(symbol) {
      const query = String(symbol || '').trim();
      const tab = document.querySelector('.wealth-invest-tabs button[data-invest="holdings"]');
      const search = app.$("#searchInput");
      if (!query || !tab || !search) return;
      tab.click(); // Reuse the existing tab handler, state, aria and visibility updates.
      app.$('#holdingAccount').value = '';
      app.$('#holdingMarket').value = '';
      search.value = query;
      if (app.dashboard) renderHoldings(app.dashboard);
      heatmapView.renderTooltip(document.getElementById("heatmapTooltip"), null);
      search.focus();
    }

    // ── 히트맵 툴팁 바인딩 ──
    function bindHeatmapInteractions(container) {
      heatmapView.bindInteractions(container, {
        onSelect: openHeatmapHolding,
        getPeriod: () => heatmapPeriod,
        getSelectedRate: selectedRate,
        periodLabels: PERIOD_LABELS,
        money: value => app.money(value),
        number: (value, digits) => app.number(value, digits),
      });
    }

    // ── 6. 보유종목 테이블 (정렬 + 섹터 뱃지 + 인터랙티브 차트 모달) ─────────────
    const holdingRows = window.WealthHoldingsRowView.create({ html: app.html, number: app.number, money: app.money, signClass: app.signClass });
    let holdingsPreview = null;
    function renderHoldingsPreview(snapshot, state = 'loading') {
      holdingsPreview = snapshot?.data || null;
      const status = app.$('#holdingsPreviewStatus');
      if (status) {
        status.hidden = state === 'clear';
        status.textContent = state === 'clear' ? '' : holdingsPreview
          ? '저장된 보유종목 · ' + new Date(snapshot.at).toLocaleString('ko-KR') +
            (state === 'error' ? ' · 최신 자료 조회 실패' : ' · 갱신 중')
          : state === 'error' ? '보유종목을 불러오지 못했습니다. 갱신을 다시 시도하세요.' : '보유종목을 불러오는 중입니다.';
      }
      if (holdingsPreview) renderHoldings(holdingsPreview, true);
      else {
        renderHoldings({holdings: [], accounts: []}, true);
        const empty = app.$('#emptyHoldings');
        if (empty) empty.hidden = true;
      }
    }

    function renderHoldings(data, preview = false) {
      data = data || app.dashboard || app.rawDashboard || {};
      if (!preview) {
        holdingsPreview = null;
        const status = app.$('#holdingsPreviewStatus');
        if (status) status.hidden = true;
        syncHoldingSignalsContext();
      }
      const account = app.$('#holdingAccount'), market = app.$('#holdingMarket');
      window.WealthSelectOptionsView.renderStockScope(account, market,
        (data.accounts || []).map(a => ({id:a.id, label:[a.broker,a.name,a.owner].filter(Boolean).join(' · ')})));
      const items = app.prepareHoldingRows(data.holdings || [], {
        search: app.$("#searchInput")?.value ?? "",
        account: account.value, market: market.value,
        sortField: holdingSortField,
        sortOrder: holdingSortOrder,
      });
      const search = app.$('#searchInput')?.value.trim() || '';
      const filtered = Boolean(account.value || market.value || search);
      const filterStatus = app.$('#holdingsFilterStatus');
      const reset = app.$('#resetHoldingsFilters');
      const total = new Set((data.holdings || []).map(h => JSON.stringify([h.code,h.currency,h.name]))).size;
      if (filterStatus) filterStatus.textContent = filtered
        ? `필터 결과 ${items.length}종목 · 현재 소유자 범위 전체 ${total}종목`
        : `전체 ${items.length}종목`;
      if (reset) reset.hidden = !filtered;

      holdingRows.renderTable({
        document, $: app.$, items, sortField: holdingSortField, sortOrder: holdingSortOrder, preview,
        getAccountDetails: item => item.items.map(detail => ({
          broker: detail.broker, accountName: detail.account_name, quantity: detail.quantity, id: detail.id,
        })),
      });
      const empty = app.$('#emptyHoldings');
      if (empty) {
        empty.querySelector('strong').textContent = filtered ? '조건에 맞는 보유종목이 없습니다.' : '아직 불러온 보유종목이 없습니다.';
        empty.querySelector('p').textContent = filtered ? '계좌·시장·검색어를 확인하거나 필터를 초기화하세요.' : '각 증권사 동기화 또는 파일 가져오기로 시작하세요.';
        empty.querySelector('#demoButton').hidden = filtered;
      }
    }

    const holdingSignals = window.WealthHoldingSignals.create({
      $: app.$, api: app.api, html: app.html, number: app.number, document, window, globalThis, currentWealthView: app.currentWealthView,
      getDashboard: () => app.dashboard, getRawDashboard: () => app.rawDashboard,
      getCurrentOwner: () => app.currentOwner, getCurrentUserProfile: () => app.currentUserProfile,
    });
    function syncHoldingSignalsContext() { return holdingSignals.syncHoldingSignalsContext(); }
    async function loadHoldingSignals() { return holdingSignals.loadHoldingSignals(); }

    const stockChartView = window.WealthStockChartView.create({ $: app.$, api: app.api, money: app.money, number: app.number, signClass: app.signClass, document });
    async function openStockChart(code, name, price, currency = 'KRW') {
      return stockChartView.openStockChart(code, name, price, currency);
    }



    // ── 8. 주식기록 렌더링 (전체주식 콤보 차트 vs 절세계좌 뷰) ───────────────────────────
    const stockRecordsView = window.WealthStockRecordsView.create({ $: app.$, window, money: app.money, number: app.number, signClass: app.signClass, html: app.html });

    const assetRecordsScreenController = window.WealthAssetRecordsScreenController.create({ document, $: app.$, stockRecordsView, renderTaxAccountHoldings });

    function renderAssetRecords(records) {
      globalThis.WealthStartup?.count('render');
      assetRecords = records || [];
      if (currentRecordView !== 'tax_accounts') clearTaxPreview();

      assetRecordsScreenController.render(records, currentRecordPeriod, currentRecordView, app.currentOwner);
    }

    const taxAccountsView = window.WealthTaxAccountsView.create({ html: app.html, number: app.number, signClass: app.signClass, holdingRows });

    const taxAccountHoldingsController = window.WealthTaxAccountHoldingsController.create({
      app, assetRecordsScreenController, taxAccountsView,
      getFilter: () => currentTaxAccountFilter,
      setFilter: filter => { currentTaxAccountFilter = filter; },
      getSort: () => ({ taxHoldingSortField, taxHoldingSortOrder }),
    });

    function renderTaxAccountHoldings(owner = app.currentOwner) {
      const saved = !app.dashboard && !app.rawDashboard ? window.WealthHomePreview?.read('tax-accounts', owner) : null;
      clearTaxPreview();
      if (!app.dashboard && !app.rawDashboard) {
        if (saved?.data) taxAccountHoldingsController.renderTaxAccountHoldings(owner, saved.data);
        const chart = app.$('#assetChart'), list = app.$('#assetRecordList');
        if (!saved?.data) {
          if (chart) chart.replaceChildren();
          if (list) list.replaceChildren();
        }
        if (chart) chart.inert = !!saved?.data;
        if (list) list.inert = !!saved?.data;
        if (chart) {
          const status = document.createElement('p');
          status.id = 'taxAccountsPreviewStatus';
          status.className = 'wealth-help';
          status.setAttribute('role', 'status');
          status.textContent = saved?.data
            ? '저장된 절세계좌 · ' + new Date(saved.at).toLocaleString('ko-KR') + ' · 최신 자료 확인 중'
            : '절세계좌를 불러오는 중입니다.';
          chart.before(status);
        }
        return;
      }
      return taxAccountHoldingsController.renderTaxAccountHoldings(owner);
    }

    function clearTaxPreview() {
      app.$('#taxAccountsPreviewStatus')?.remove();
      for (const id of ['#assetChart','#assetRecordList']) {
        const node = app.$(id);
        if (node) node.inert = false;
      }
    }

    let investmentRenderedData = null;
    let classificationColorsDirty = false;
    function renderInvestmentView(data = app.dashboard) {
      if (app.currentWealthView() !== 'invest') return;
      if (currentRecordView === 'tax_accounts') renderTaxAccountHoldings(app.currentOwner);
      if (!data) {
        const saved = window.WealthHomePreview?.read('tax-accounts', app.currentOwner);
        if (saved?.data) {
          renderHeatmaps(saved.data, true);
          sectorView.renderClassifications(saved.data.sector_classifications || []);
        }
        return;
      }
      if (investmentRenderedData === data) {
        if (classificationColorsDirty) renderClassifications();
        classificationColorsDirty = false;
        return;
      }
      renderClassifications(data.classifications || []);
      renderHeatmaps(data);
      renderHoldings(data);
      investmentRenderedData = data;
      classificationColorsDirty = false;
    }

    const assetRecordsDataController = window.WealthAssetRecordsDataController.create({
      app, getAllRecords: () => allAssetRecords,
      setAllRecords: records => { allAssetRecords = records; }, renderAssetRecords,
    });
    const loadAssetRecords = assetRecordsDataController.loadAssetRecords;

    // ── 다이얼로그 열기 함수들 ───────────────────────────────────────────────────
    function openImport() { app.$("#importDialog")?.showModal(); }



    function openHoldingDialog(record = null) {
      window.WealthHoldingDialogController.open({
        $: app.$, record, resolveAccountSelection: resolveHoldingDialogAccountSelection,
        fillHoldingAccountOptions, populateStockDatalists: app.populateStockDatalists, attachStockAutoFill: app.attachStockAutoFill,
      });
    }

    function openAssetRecordDialog(record = null) {
      assetRecordsScreenController.openRecordDialog(record, {
        getNetWorth: () => record?.net_worth_krw ?? ((Number(record?.total_assets_krw ?? record?.total_value_krw) || 0) - (Number(record?.total_debt_krw) || 0)),
        getOwner: () => record?.owner || app.currentOwner || "모두",
      });
    }

    let heatmapResizeTimer = null;

    function selectSector(e, sectorItem) {
      e.preventDefault();
      filterHoldingsByClassification(sectorItem.dataset.sectorFilter);
    }

    const { nextSortOrder } = window.WealthSortableTableView;

    function sortTaxHoldings(taxTh) {
      const sortField = taxTh.dataset.taxSort;
      taxHoldingSortOrder = nextSortOrder(sortField, taxHoldingSortField, taxHoldingSortOrder);
      taxHoldingSortField = sortField;
      renderTaxAccountHoldings(app.currentOwner);
    }

    function editTaxHolding(taxEditBtn) {
      const item = (app.dashboard?.holdings || []).find(row => String(row.id) === String(taxEditBtn.dataset.id));
      if (item) openHoldingDialog(item);
    }

    async function deleteTaxHolding(taxDelBtn) {
      await app.action(taxDelBtn, () => app.api(`/api/holdings/${taxDelBtn.dataset.id}`, { method: "DELETE" }), () => app.loadDashboard());
    }

    function sortHoldings(th) {
      const sortField = th.dataset.sort;
      holdingSortOrder = nextSortOrder(sortField, holdingSortField, holdingSortOrder);
      holdingSortField = sortField;
      if (app.dashboard) renderHoldings(app.dashboard);
      else if (holdingsPreview) renderHoldings(holdingsPreview, true);
    }

    function openHoldingChart(chartBtn) {
      const code = chartBtn.dataset.code;
      const name = chartBtn.dataset.name;
      const price = chartBtn.dataset.price;
      const currency = chartBtn.dataset.currency;
      if (code) openStockChart(code, name, price, currency);
    }

    async function selectChartPeriod(chartTab) {
      await stockChartView.setPeriod(chartTab);
    }

    function bindSectorColors() {
      window.addEventListener('wealth:colors',()=>{
        classificationColorsDirty = true;
        if (app.currentWealthView() === 'invest' && (app.dashboard || app.rawDashboard)) {
          renderClassifications(); classificationColorsDirty = false;
        }
      });
    }

    function bindHoldingSignals() {
      window.addEventListener('wealth:view', syncHoldingSignalsContext);
      window.addEventListener('wealth:assets-ready', syncHoldingSignalsContext);
    }

    function bindInvestmentControls() {
      window.addEventListener('wealth:unified-ready', syncUnifiedStockPeriod);
      window.addEventListener('wealth:auth-session', ({ detail }) => {
        if (!detail.authenticated) {
          allAssetRecords = [];
          assetRecords = [];
          if (app.$('#taxAccountsPreviewStatus')) {
            clearTaxPreview();
            app.$('#assetChart').innerHTML = '';
            app.$('#assetRecordList').innerHTML = '';
          }
        }
      });
      window.addEventListener('wealth:dashboard-error', () => {
        const status = app.$('#taxAccountsPreviewStatus');
        if (status) status.textContent = '절세계좌 최신 자료 조회 실패 · 갱신을 다시 시도하세요.';
      });
      app.$("#addButton")?.addEventListener("click", () => openHoldingDialog());
      app.$("#importButton")?.addEventListener("click", openImport);
      app.$("#clearAllHoldingsBtn")?.addEventListener("click", (e) => {
        if (confirm("정말로 모든 보유종목을 일괄 삭제하시겠습니까?\n삭제된 내역은 복구할 수 없습니다.")) {
          app.action(e.currentTarget, () => app.api("/api/holdings/clear", { method: "POST" }), () => app.loadDashboard());
        }
      });
      app.$("#addRecordButton")?.addEventListener("click", () => openAssetRecordDialog());

      // 2. 오늘 주식기록 저장 — 서버 canonical 계산으로 모든 owner를 한 번에 기록
      app.$("#snapshotButton")?.addEventListener("click", (e) => app.action(e.currentTarget, async () => {
        return await app.api("/api/asset-records/snapshot", { method: "POST" });
      }, async () => {
        await loadAssetRecords(app.currentOwner);
      }));

      // 4. 자산기록 [콤보 차트] / [월별 자산] 뷰 모드 탭
      window.WealthIncomeTabsController.bindViewTabs(document.getElementById('recordViewTabs'), {
        key:'view', onSelect(value) {
          currentRecordView = value || 'combo';
          renderAssetRecords(assetRecords);
        }
      });

      // 5. 자산기록 기간 탭
      bindPeriodTabList('recordPeriodTabs');

      // 6. 히트맵 [면적형] / [카드형] 뷰 전환 탭
      window.WealthIncomeTabsController.bindViewTabs(document.getElementById('heatmapViewTabs'), {
        key:'view', onSelect(value) {
          heatmapViewMode = value || 'treemap';
          localStorage.setItem("heatmap_view_mode", heatmapViewMode);
          renderCurrentHeatmaps();
        }
      });

      // 7. 히트맵 기간 탭 & 셀렉트 박스
      bindPeriodTabList('heatmapPeriodTabs');

      document.getElementById('heatmapCapSelect')?.addEventListener('change', (e) => {
        heatmapMaxCap = e.target.value;
        localStorage.setItem("heatmap_max_cap", heatmapMaxCap);
        renderCurrentHeatmaps();
      });

      document.getElementById('heatmapThemeSelect')?.addEventListener('change', (e) => {
        heatmapTheme = e.target.value;
        localStorage.setItem("heatmap_theme", heatmapTheme);
        renderCurrentHeatmaps();
      });

      // 히트맵 인터랙션 바인딩
      bindHeatmapInteractions(app.$("#assetHeatmapContainer"));

      // 8. 검색창 및 종목 수정/삭제 리스너
      app.$("#searchInput")?.addEventListener("input", () => {
        if (app.dashboard) renderHoldings(app.dashboard);
        else if (holdingsPreview) renderHoldings(holdingsPreview, true);
      });
      app.$('#resetHoldingsFilters')?.addEventListener('click', () => {
        for (const id of ['#searchInput','#holdingAccount','#holdingMarket']) {
          const control = app.$(id);
          if (control) control.value = '';
        }
        if (app.dashboard) renderHoldings(app.dashboard);
        else if (holdingsPreview) renderHoldings(holdingsPreview, true);
      });
      const renderFilteredHoldings = () => {
        if (app.dashboard) renderHoldings(app.dashboard);
        else if (holdingsPreview) renderHoldings(holdingsPreview, true);
      };
      app.$('#holdingAccount')?.addEventListener('change', renderFilteredHoldings);
      app.$('#holdingMarket')?.addEventListener('change', () => {
        // A market change starts a new scope across accounts and search terms.
        for (const id of ['#holdingAccount', '#searchInput']) {
          const control = app.$(id);
          if (control) control.value = '';
        }
        renderFilteredHoldings();
      });
    }

    function bindHoldingsList() {
      app.$("#holdingsBody")?.addEventListener("click", (e) => {
        const edit = e.target.closest(".edit-button");
        const del = e.target.closest(".delete-button");
        if (edit) {
          const item = app.dashboard?.holdings.find(row => row.id === edit.dataset.id);
          if (item) openHoldingDialog(item);
          return;
        }
        if (del && confirm("이 보유종목을 삭제할까요?")) {
          app.action(del, () => app.api(`/api/holdings/${del.dataset.id}`, { method: "DELETE" }));
        }
      });
    }

    function bindRecordsAndAccountFields() {
      app.$("#assetRecordList")?.addEventListener("click", async (e) => {
        if (e.target.closest("[data-account-edit-id]")) {
          return;
        }
        if (currentRecordView === 'tax_accounts') {
          const taxCard = e.target.closest("[data-tax-filter]");
          if (taxCard) {
            const filter = taxCard.dataset.taxFilter;
            if (filter) {
              currentTaxAccountFilter = filter;
              renderTaxAccountHoldings(app.currentOwner);
            }
            return;
          }
        }
        const editButton = e.target.closest("[data-record-edit]");
        const deleteButton = e.target.closest("[data-record-delete]");
        if (editButton) {
          const record = assetRecords.find((item) => item.id === editButton.dataset.recordEdit);
          if (record) openAssetRecordDialog(record);
        }
        if (deleteButton && confirm("이 자산기록을 삭제할까요?")) {
          await app.action(deleteButton, () => app.api(`/api/asset-records/${deleteButton.dataset.recordDelete}`, { method: "DELETE" }), () => loadAssetRecords(app.currentOwner));
        }
      });

      holdingFormController.bindAccountFields();
    }

    function bindHoldingForms() { holdingFormController.bindForms(); }

    function bindAssetRecordForm() { assetRecordsDataController.bindAssetRecordForm(); }

    function bindHeatmapResize() {
      const visible = () => app.currentWealthView() === 'invest' &&
        window.WealthInvestTabState?.current() === 'heatmap';
      let frame = 0;
      const renderVisible = () => {
        if (!visible() || frame) return;
        frame = requestAnimationFrame(() => {
          frame = 0;
          if (visible()) renderCurrentHeatmaps();
        });
      };
      window.addEventListener('wealth:view', ({detail}) => {
        if (detail === 'invest') renderVisible();
      });
      window.addEventListener('resize', () => {
        clearTimeout(heatmapResizeTimer);
        heatmapResizeTimer = setTimeout(() => {
          heatmapResizeTimer = null;
          renderVisible();
        }, 200);
      });
      const container = app.$('#assetHeatmapContainer');
      if (container && typeof ResizeObserver !== 'undefined') {
        let previousWidth = 0;
        new ResizeObserver(() => {
          const width = container.clientWidth;
          if (width !== previousWidth) {
            previousWidth = width;
            if (width > 0) renderVisible();
          }
        }).observe(container);
      }
      renderVisible();
    }

    return {
      publicActions: {
        setDashboardPeriod,
        renderClassifications,
        filterHoldingsByClassification,
        getEffectiveCap,
        getHeatmapColor,
        updateHeatmapLegendUI,
        squarify,
        renderTreemapContainer,
        renderHeatmaps,
        openHeatmapHolding,
        bindHeatmapInteractions,
        renderHoldings,
        renderHoldingsPreview,
        syncHoldingSignalsContext,
        loadHoldingSignals,
        openStockChart,
        renderAssetRecords,
        renderTaxAccountHoldings,
        renderInvestmentView,
        loadAssetRecords,
        openImport,
        holdingEligibleAccounts,
        fillHoldingAccountOptions,
        resolveHoldingDialogAccountSelection,
        openHoldingDialog,
        openAssetRecordDialog,
      },
      actions: {
        selectSector,
        sortTaxHoldings,
        editTaxHolding,
        deleteTaxHolding,
        sortHoldings,
        openHoldingChart,
        selectChartPeriod,
        bindMarketPeriod,
        bindSectorColors,
        bindHoldingSignals,
        bindInvestmentControls,
        bindHoldingsList,
        bindRecordsAndAccountFields,
        bindHoldingForms,
        bindAssetRecordForm,
        bindHeatmapResize,
      },
      legacyState: {
        get currentRecordView() { return currentRecordView; },
        set currentRecordView(value) { currentRecordView = value; },
        get allAssetRecords() { return allAssetRecords; },
        set allAssetRecords(value) { allAssetRecords = value; },
        get assetRecords() { return assetRecords; },
        set assetRecords(value) { assetRecords = value; },
        get currentMarketAllSub() { return currentMarketAllSub; },
        set currentMarketAllSub(value) { currentMarketAllSub = value; },
        get currentMarketPeriod() { return currentMarketPeriod; },
        set currentMarketPeriod(value) { currentMarketPeriod = value; },
      },
    };
  }

  window.WealthInvestmentFeatureController = { create };
})();
