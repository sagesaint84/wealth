(() => {
  "use strict";

  function create(app, shared) {
    const {
      bindMonthNavigation,
      beginIncomeRead,
      bindIncomeImport,
      captureIncomeRecordScroll,
      clearIncomeRecords,
      fetchHistoricalFxRate,
      getIncomeDetailSortOrder,
      isCurrentIncomeRead,
      prepareRecordControls,
      readIncomeRecordFields,
      resolveIncomeRecordStock,
      sortIncomeDetailRows,
      syncIncomeMonthNavUI,
      updateIncomePeriod,
    } = shared;

    let currentDivSortField = 'date';
    let currentDivSortOrder = 'desc';

    const dividendRecordTaxInputs=form=>window.WealthDividendRecordFields.dividendRecordTaxInputs(form);
    const dividendForm=window.WealthDividendRecordForm.create(app);
    const {scheduleDividendTaxPreview,updateDivFormFields}=dividendForm;
    const saveGuard = window.WealthOperationFeedback.createSaveGuard(app);
    async function refreshAfterDividendWrite(year = selectedDividendYear) {
      const owner = app.currentOwner;
      await window.loadActualDividends(owner, year);
      if (owner !== app.currentOwner) return;
      await app.updateOverviewCardsAllTime(owner);
      if (owner === app.currentOwner) await loadDividends(owner);
    }
    async function saveActualDividendRecord() {
      if (saveGuard.pending) return;
      const form = document.getElementById("dividendRecordForm");
      if (!form) return;
      const rId = form.dataset.recordId;
      const fields = readIncomeRecordFields(form);
      const {dateVal, ownerVal, brokerVal, accountNameVal, nameVal, fxVal, memoVal} = fields;
      let {codeVal, currVal} = fields;
      const amtInput = form.querySelector("[name='amount']");
      const amtVal = Number(amtInput?.value || 0);
      let amtKrwVal = Number(form.querySelector("[name='amount_krw']")?.value || 0);
      if (!amtKrwVal && amtVal) {
        amtKrwVal = currVal === "USD" ? Math.round(amtVal * fxVal) : Math.round(amtVal);
      }

      if (!dateVal) {
        app.toast("입금일을 선택해 주세요.", true);
        return;
      }
      if (!nameVal && !codeVal) {
        app.toast("종목명 또는 종목코드를 입력해 주세요.", true);
        return;
      }
      if (!codeVal && nameVal) {
        const applyStock = await resolveIncomeRecordStock(form, rId, nameVal, currVal);
        const stock = applyStock();
        if (!stock) return;
        ({codeVal, currVal} = stock);
      }
      if (!amtVal && (amtInput?.value === '' || amtInput?.value == null)) {
        app.toast("배당금(입금액)을 입력해 주세요.", true);
        return;
      }

      const payload = {
        date: dateVal,
        owner: ownerVal,
        broker: brokerVal,
        account_name: accountNameVal,
        code: codeVal,
        name: nameVal || codeVal,
        currency: currVal,
        amount: amtVal,
        fx_rate: fxVal,
        amount_krw: amtKrwVal,
        memo: memoVal,
      };

      Object.assign(payload, dividendRecordTaxInputs(form));

      // A second submit can reach this point after its own stock lookup.
      if (saveGuard.pending) return;
      const restoreScroll = captureIncomeRecordScroll("#dividendMonthlyDetail .div-detail-grid, #dividendMonthlyDetail .detail-table-wrap");

      saveGuard.start();
      try {
        const url = rId ? `/api/actual-dividends/${rId}` : "/api/actual-dividends";
        const method = rId ? "PUT" : "POST";
        const res = await window.WealthOperationFeedback.requestJson(app, url, method, payload);
        document.getElementById("dividendRecordDialog")?.close();
        app.toast(res.message || "배당금이 저장되었습니다.");
        await refreshAfterDividendWrite();

        restoreScroll();
      } catch (err) {
        app.toast(err.message, true);
      } finally {
        saveGuard.finish();
      }
    }

    let currentDividendMode = 'actual'; // 'estimated' | 'actual'
    let dividendData = null;
    let dividendDataOwner = null;
    let dividendDataEpoch = -1;
    let actualDividendData = null;
    const _initDivKst = getKstYearMonth();
    let selectedDividendMonth = null;
    let wtsAnnualRead = 0;
    let lastWtsRefresh = null;
    const dividendReads = window.WealthDividendReadState.create({
      getOwner: () => app.currentOwner,
      getEpoch: () => app.startupReadEpoch,
      today: () => window.WealthDividendForecastModel.kstToday(),
      api: (url, options) => app.api(url, options),
      ensureWtsReady: () => window.WealthTossWtsReadiness.ensureRuntimeReady(),
      onChange: () => {
        if (currentDividendMode === 'estimated' && dividendDataOwner === app.currentOwner && dividendData)
          window.renderDividends(dividendData);
      },
    });
    const loadWtsReports = options => dividendReads.loadReports(options);
    const {loadTossIncome} = window.WealthDividendApiComparison.create(app, () => currentDividendMode);
    const incomeSources = window.WealthBrokerUI.create({document, html:app.html});
    incomeSources.bindSourceTabs([
      {key:'wts', tabId:'btnTabIncomeToss', cardId:'tossWtsIncomeSection', display:'flex'},
      {key:'api', tabId:'btnTabIncomeTossApi', cardId:'tossIncomeApiCard'}
    ], 'wts');
    document.getElementById('btnRefreshIncomeTossApi')?.addEventListener('click',
      () => void loadTossIncome({show:true, force:true}));
    const forecastSchedule = data => {
      const today = window.WealthDividendForecastModel.kstToday();
      const schedule = window.WealthDividendForecastModel.futureSchedule(data, today, {includeEstimates:true});
      const owner = app.currentOwner;
      return window.WealthTossDividendReconciliation.composeForecast(schedule, {
        owner, today, fx:Number(app.dashboard?.fx_rates?.USD) || 1385,
        accounts:app.dashboard?.accounts || [], holdings:app.dashboard?.holdings || [],
        reports:dividendReads.reportsFor(owner), receipts:dividendReads.receiptsFor(owner),
      });
    };

    let selectedDividendYear = String(_initDivKst.year);

    function syncDividendMonthNavUI() {
      syncIncomeMonthNavUI('dividend', selectedDividendYear, selectedDividendMonth);
      const legacy=document.querySelector('.dividend-month-control');
      const shared=legacy?.previousElementSibling;
      if (shared?.classList.contains('wealth-date-scope')) {
        const estimated=currentDividendMode==='estimated';
        shared.hidden=estimated;
        legacy.classList.toggle('wealth-date-scope-legacy',!estimated);
        document.getElementById('dividendYearSelect')?.classList.toggle('wealth-date-scope-legacy',!estimated);
      }
    }

    function setSelectedDividendPeriod(year, month) {
      updateIncomePeriod({
        prefix: 'dividend', year, month, sync: syncDividendMonthNavUI,
        setSelection: (year, month) => {
          selectedDividendYear = year;
          selectedDividendMonth = month;
        },
      });
    }

    const normalizeMonthlyDividendSchedule = window.WealthDividendSummaryView.normalizeMonthlyDividendSchedule;

    async function loadDividends(owner = app.currentOwner, {reuse = false, forceRefresh = false, fullScan = false} = {}) {
      if (currentDividendMode !== 'estimated') return;
      if (forceRefresh || fullScan) lastWtsRefresh = null;
      await dividendReads.loadReceipts({force:true});
      const generation = beginIncomeRead(loadDividends, 'dividendPanel');
      if (generation === null || owner !== app.currentOwner) return;
      if (reuse && dividendData && dividendDataOwner === owner && dividendDataEpoch === app.startupReadEpoch) {
        window.renderDividends(dividendData);
        return dividendData;
      }
      // A failed explicit refresh must not leave an older success marked reusable.
      if (!reuse) dividendDataEpoch = -1;
      const readEpoch = app.startupReadEpoch;
      loadDividends.generation = generation;
      try {
        const res = await app.api(`/api/dividends?owner=${encodeURIComponent(owner)}${fullScan ? "&full_scan=true" : forceRefresh ? "&refresh=true" : ""}`, {cache:"no-store"});
        if (!isCurrentIncomeRead(loadDividends, generation, owner, 'dividendPanel',
          () => readEpoch === app.startupReadEpoch && currentDividendMode === 'estimated')) return;
        dividendData = res;
        dividendDataOwner = owner;
        dividendDataEpoch = readEpoch;
        if (currentDividendMode === 'estimated') {
          window.renderDividends(res);
          if (forceRefresh || fullScan) {
            lastWtsRefresh = await loadWtsReports({force:true});
          } else {
            void loadWtsReports();
          }
        }
        return res;
      } catch (err) {
        console.error("배당 정보를 불러오지 못했습니다.", err);
        if (forceRefresh || fullScan) throw err;
      }
    }

    function preparedActualDividendResponse(prepared, owner, year) {
      return window.WealthDividendRead.preparedResponse(prepared, {
        owner, year, currentOwner: app.currentOwner, selectedYear: selectedDividendYear,
        mode: currentDividendMode, epoch: app.startupReadEpoch,
        scope: window.WealthUnifiedTimeseries?.dividendScopeKey()
      });
    }

    async function loadActualDividends(owner = app.currentOwner, year = selectedDividendYear, preparedDividend = null) {
      if (currentDividendMode !== 'actual') return;
      const generation = beginIncomeRead(loadActualDividends, 'dividendPanel');
      if (generation === null) return;
      loadActualDividends.generation = generation;
      try {
        const res = preparedActualDividendResponse(preparedDividend, owner, year)
          ?? await app.api(`/api/actual-dividends?owner=${encodeURIComponent(owner)}&year=${encodeURIComponent(year || '')}&include_tax_evidence=false`);
        if (!isCurrentIncomeRead(loadActualDividends, generation, owner, 'dividendPanel',
          () => year === selectedDividendYear && currentDividendMode === 'actual')) return;
        actualDividendData = res;
        if (currentDividendMode === 'actual') {
          renderActualDividends(res);
        }
        updateDividendYearOptions(res?.available_years || []);
      } catch (err) {
        console.error("실제 배당 정보를 불러오지 못했습니다.", err);
      }
    }

    function updateDividendYearOptions(years) {
      const sel = document.getElementById("dividendYearSelect");
      if (!sel) return;
      const currentVal = selectedDividendYear;
      const allYears = Array.from(new Set([new Date().getFullYear().toString(), ...years])).sort().reverse();

      window.WealthSelectOptionsView.renderYears(sel, allYears, { includeAll: true });
      if (allYears.includes(currentVal) || currentVal === 'all') {
        sel.value = currentVal;
      }
    }

    function renderTaxBreakdown(totals, mode) {
      const host = document.getElementById('dividendTaxBreakdown');
      if (!host) return;
      host.hidden = false;
      const pending = document.getElementById('divTaxPendingCard');
      if (pending) pending.hidden = !(totals.pending > 0);
      host.classList.toggle('has-pending', totals.pending > 0);
      const set = (id, value) => { const node = document.getElementById(id); if (node) node.textContent = value; };
      const actual = mode === 'actual';
      set('divTaxHighLabel', actual ? '분리과세 대상 수령액' : '고배당 공시 해당 예상');
      set('divTaxHighNote', actual ? '입금액 기준 · 분리과세 신청 가정' : '기업 공시 기준 · 신청 여부 별도');
      set('divTaxGeneralLabel', actual ? '일반 배당 수령액' : '일반 예상 배당금');
      set('divTaxGeneralNote', actual ? '선택 기간 입금액 기준' : '향후 12개월 · 원화 환산');
      set('divTaxHighAmount', app.money(totals.high));
      set('divTaxGeneralAmount', app.money(totals.general));
      set('divTaxPendingAmount', app.money(totals.pending));
    }

    function renderDividends(data) {
      const preview = document.getElementById('tossIncomeForecastDetail');
      if (preview && preview.dataset.owner !== app.currentOwner) {
        preview.hidden = true;
        preview.replaceChildren();
      }
      if (document.getElementById('divMonthlyAvgSub')) document.getElementById('divMonthlyAvgSub').textContent = '향후 12개월 합계 ÷ 12개월';
      if (!data) return;
      syncDividendMonthNavUI();
      const fxUsd = (app.dashboard?.fx_rates?.USD) || 1385.0;

      window.WealthDividendSummaryView.renderTexts({
        divCardLabel1: "연간 예상 배당금",
        divCardLabel2: "포트폴리오 배당수익률",
        divCardLabel3: "월평균 예상 배당금",
        divCardLabel4: "배당 지급 종목 수",
        dividendChartTitle: "향후 12개월 예상 배당금 추이",
      });

      // 1. 상단 4대 요약 카드
      const refreshButton = document.getElementById('dividendRefreshBtn');
      if (refreshButton) refreshButton.title = data.forecast_cache?.checked_at
        ? `마지막 조회 ${data.forecast_cache.checked_at} · 누르면 외부 자료 갱신` : '외부 배당 자료 조회';
      const schedule = forecastSchedule(data);
      renderTaxBreakdown(window.WealthDividendScreenModel.forecastBreakdown(
        schedule, data.dividend_intelligence?.instruments || []), 'estimated');
      const totalAnnual = schedule.reduce((sum, row) => sum + row.total_krw, 0);
      const totalAnnualUsd = fxUsd > 0 ? totalAnnual / fxUsd : 0;
      const evaluation = Number(data.total_evaluation_krw || 0);
      const yieldRate = evaluation > 0 ? totalAnnual / evaluation * 100 : 0;
      const monthlyAvg = totalAnnual / 12;
      const payingCount = new Set(schedule.flatMap(row => row.items.map(item => String(item.code) + '|' + String(item.currency)))).size;
      const totalHoldings = app.currentOwner === '모두' ? (app.dashboard?.holdings || []).length :
        (app.dashboard?.holdings || []).filter(h => (h.owner || '모두') === app.currentOwner).length;
      const label = document.getElementById('divCardLabel1');
      if (label) label.textContent = '향후 12개월 예상 배당금';
      const yieldLabel = document.getElementById('divCardLabel2');
      if (yieldLabel) yieldLabel.textContent = '예상 배당수익률';
      const avgLabel = document.getElementById('divCardLabel3');
      if (avgLabel) avgLabel.textContent = '월평균 예상 배당금';
      app.$("#divTotalAnnual").textContent = app.money(totalAnnual);
      app.$("#divTotalAnnualUsd").textContent = `$${app.number(totalAnnualUsd, 2)} 환산 포함`;
      app.$("#divYield").textContent = `${app.number(yieldRate, 2)}%`;
      app.$("#divYieldSub").textContent = "총 평가금액 대비 · 향후 예상";
      app.$("#divMonthlyAvg").textContent = app.money(monthlyAvg);
      app.$("#divPayingCount").textContent = `${payingCount}개`;
      app.$("#divTotalHoldings").textContent = `전체 ${totalHoldings}개 종목 중`;
      // 핵심 요약 패널의 예상 연간 배당금 갱신
      app.$("#summaryEstimatedDividend") && (app.$("#summaryEstimatedDividend").textContent = `향후 12개월 예상 배당금 ${app.money(totalAnnual)} (${app.number(yieldRate, 2)}%)`);

      const drawForecast = () => {
        if (currentDividendMode !== 'estimated') return;
        window.WealthUnifiedTimeseries?.renderForecast(
          app.$('#dividendBarChartWrap'), schedule, selectedDividendMonth,
          month => selectDividendBar({dataset:{month:String(month)}})
        );
      };
      if (window.WealthUnifiedTimeseries) drawForecast();
      else window.addEventListener('wealth:unified-ready', drawForecast, {once:true});

      renderMonthlyDividendDetail(selectedDividendMonth, data);
    }

    function attachEstimatedDividendTooltip(data = dividendData) {
      if (currentDividendMode !== 'estimated' || !data) return;
      const host = document.getElementById('dividendBarChartWrap');
      if (!host) return;
      window.WealthUnifiedTimeseries?.installAmountTooltip(host,
        forecastSchedule(data).map(item => ({key:item.period, total:item.total_krw})),
        bucket => [['예상 배당', bucket.total]]);
    }

    function disclosureStatus(policy) {
      const labels = { timeout:'응답 시간 초과', network_error:'네트워크 연결 실패',
        response_error:'응답 처리 실패' };
      const describe = reason => labels[reason] || (reason === 'http_403' ? 'HTTP 403 접근 거부' : /^http_\d+$/.test(reason) ? `HTTP ${reason.slice(5)}`
        : /^dart_\d+$/.test(reason) ? `OpenDART 코드 ${reason.slice(5)}` : '조회 실패');
      const issues = [];
      if (policy.status === 'missing_api_key') issues.push('OpenDART API 키 미설정');
      if (policy.status === 'network_disabled') issues.push('외부 조회 비활성화');
      const dart = policy.opendart_failure_reasons || [];
      if (policy.status === 'opendart_unavailable' || policy.opendart_failed_code_count > 0)
        issues.push(`OpenDART ${[...dart, policy.failure_reason].filter(Boolean).map(describe).join(', ') || '조회 실패'}`);
      if (policy.stock_rights_status === 'unavailable' || policy.stock_rights_status === 'partial')
        issues.push('공공데이터 권리일정 조회 실패');
      if (policy.status === 'official_enrichment_failed') issues.push('공시 자료 처리 실패');
      return issues.join(' · ');
    }

    function renderMonthlyDividendDetail(month = null, data = dividendData) {
      const container = app.$("#dividendMonthlyDetail");
      if (!container || !data) return;
      const detailMoney = window.WealthFormat.createCurrencyFormatter('KRW', app.money);

      const schedule = forecastSchedule(data);
      const selectedMonth = Number(month);
      const hasMonth = Number.isInteger(selectedMonth) && selectedMonth >= 1 && selectedMonth <= 12;
      const buckets = hasMonth ? schedule.filter(row => row.month === selectedMonth) : schedule;
      const qualifications = new Map((data.dividend_intelligence?.instruments || [])
        .map(row => [String(row.code || '').toUpperCase(), row.high_dividend_qualification]));
      const autoEvents = new Set((data.monthly_schedule || []).flatMap(b => b.items || [])
        .filter(i => i.high_dividend_auto).map(i => JSON.stringify([i.account_id, i.code, i.payment_date])));
      const items = buckets.flatMap(row => row.items).map(item => ({
        ...item, high_dividend_qualification: qualifications.get(String(item.code || '').toUpperCase()),
        high_dividend_auto: autoEvents.has(JSON.stringify([item.account_id, item.code, item.payment_date]))
      }));
      const title = hasMonth && buckets.length ? `${buckets[0].period} 배당 근거` : '향후 12개월 배당 근거';
      const policy = data.forecast_source_policy || {};
      const emptyMessage = data.forecast_cache?.status === 'not_cached'
        ? '저장된 예상 배당이 없습니다. 조회를 눌러 자료를 갱신하세요.'
        : '해당 기간에 표시할 배당 예상이 없습니다.';
      if (!items.length && policy.stock_rights_status === 'ok') container.replaceChildren();
      else window.WealthActualDividendDetailView.renderEstimated({ container, title, items, month:hasMonth ? selectedMonth : null, html: app.html, money: detailMoney, number: app.number, emptyMessage });
      const excluded = buckets.flatMap(bucket => bucket.received_excluded || []);
      if (excluded.length) {
        const details = document.createElement('details');
        const summary = document.createElement('summary');
        summary.textContent = `입금 완료로 제외 ${excluded.length}건 · ${detailMoney(excluded.reduce((n, row) => n + Number(row.payout_krw || 0), 0))}`;
        details.append(summary);
        for (const row of excluded) {
          const line = document.createElement('div');
          line.textContent = `${row.name || row.code} · ${row.period} · ${detailMoney(row.payout_krw)}`;
          details.append(line);
        }
        container.append(details);
      }
      if (buckets.some(bucket => bucket.wts_unallocated_krw > 0)) {
        container.title = '종목별 금액을 확인할 수 없는 일부 예상액은 그래프 합계에만 반영됩니다.';
      } else {
        container.removeAttribute('title');
      }
      const rights = (data.holding_dividends || []).flatMap(holding =>
        (holding.forecast_source?.stock_rights_events || []).map(event => ({holding, event})))
        .filter(({event}) => buckets.some(bucket => bucket.period === event.start_date?.slice(0, 7)));
      if (rights.length) {
        const section = document.createElement('details');
        section.className = 'muted';
        const heading = document.createElement('summary');
        heading.textContent = '주식권리일정 · 지급액·지급일 미확인 · 합계 제외';
        section.append(heading);
        const list = document.createElement('ul');
        for (const {holding, event} of rights) {
          const item = document.createElement('li');
          item.textContent = [holding.name || holding.code, event.label, event.rights_reason,
            event.start_date, event.end_date && event.end_date !== event.start_date ? '~ ' + event.end_date : '',
            '예탁결제원 연계 공공데이터'].filter(Boolean).join(' · ');
          list.append(item);
        }
        section.append(list);
        container.append(section);
      }
    }

    function renderActualDividends(data) {
      const preview = document.getElementById('tossIncomeForecastDetail');
      if (preview && preview.dataset.owner !== app.currentOwner) {
        preview.hidden = true;
        preview.replaceChildren();
      }
      globalThis.WealthStartup?.count('render');
      if (!data) return;
      syncDividendMonthNavUI();
      const isAllYears = (selectedDividendYear === "all" || selectedDividendYear === "전체");

      const scope = window.WealthDateScope?.get('dividend');
      const allRecords = window.WealthDividendSummaryView.selectDividendRecords(
        data.records, selectedDividendYear, app.currentOwner);
      let filteredRecords = scope ? allRecords.filter(r => window.WealthDateScope.contains(scope,r.date)) : allRecords;
      if (!scope && !isAllYears && selectedDividendMonth) {
        filteredRecords = allRecords.filter(r => String(r.date || '').startsWith(`${selectedDividendYear}-${String(selectedDividendMonth).padStart(2, '0')}`));
      }
      const periodLabel = scope ? window.WealthDateScope.label(scope) : isAllYears ? '전체 기간' : `${selectedDividendYear}년`;
      const monthLabel = !scope && !isAllYears && selectedDividendMonth ? `${selectedDividendMonth}월` : '';
      const texts = window.WealthDividendScreenModel.actualSummary({
        records: allRecords, filteredRecords, periodLabel, monthLabel, money: app.money,
      });
      renderTaxBreakdown(window.WealthDividendScreenModel.actualBreakdown(filteredRecords), 'actual');
      window.WealthDividendSummaryView.renderActual({ $: app.$, texts, periodLabel });

      renderActualDividendDetail(selectedDividendMonth, window.WealthUnifiedTimeseries?.getDetail('dividend') || null);
    }

    function renderActualDividendDetail(month = null, bucketDetail = null) {
      const container = app.$("#dividendMonthlyDetail");
      if (!container || (!actualDividendData && !bucketDetail)) return;
      const detailMoney = window.WealthFormat.createCurrencyFormatter('KRW', app.money);
      const scope = window.WealthDateScope?.get('dividend');
      const prepared = window.WealthActualDividendDetailView.actualRows(actualDividendData, bucketDetail,
        month, selectedDividendYear, scope, window.WealthDateScope);
      const {items, dividendCount, interestCount, sumKrw} = prepared;
      const enriched = new Map((actualDividendData?.records || []).map(r => [String(r.id), r]));
      for (let i = 0; i < items.length; i++) {
        const record = enriched.get(String(items[i].id));
        if (record) items[i] = {...items[i], tax_estimate:record.tax_estimate,
          high_dividend_status:record.high_dividend_status, high_dividend_reason:record.high_dividend_reason};
      }
      month = prepared.month;
      bucketDetail = prepared.bucketDetail;
      const period = bucketDetail?.scopeLabel || (bucketDetail?.key ? window.WealthUnifiedTimeseries.bucketHeading(bucketDetail.key, bucketDetail.mode)
        : month ? `${selectedDividendYear && selectedDividendYear !== 'all' ? `${selectedDividendYear}년 ` : ''}${month}월` : '전체');
      const title = `📅 ${period} 실제 배당·이자 내역 (배당 ${dividendCount}건 · 이자 ${interestCount}건 · 합계 ${detailMoney(sumKrw)})`;
      sortIncomeDetailRows(items, currentDivSortField, currentDivSortOrder, (a, b, ascending) => {
        if (currentDivSortField !== 'amount' && currentDivSortField !== 'amount_krw') return 0;
        const delta = Number(a[currentDivSortField] || 0) - Number(b[currentDivSortField] || 0);
        return ascending ? delta : -delta;
      });
      window.WealthActualDividendDetailView.render({
        container, title, items, month, hasBucketDetail: Boolean(bucketDetail),
        currentDivSortField, currentDivSortOrder, html: app.html, money: detailMoney, number: app.number,
      });
    }

    const openDividendRecordDialog = record => dividendForm.openDialog(record, {prepareRecordControls, fetchHistoricalFxRate});

    function initDividendMonthNavListeners() {
      bindMonthNavigation({
        prefix: 'dividend',
        getYear: () => selectedDividendYear,
        getMonth: () => selectedDividendMonth,
        setPeriod: (year, month) => { selectedDividendYear = year; selectedDividendMonth = month; },
        sync: syncDividendMonthNavUI,
        beforePeriodChange: () => window.WealthUnifiedTimeseries?.clearDetail('dividend', {render:false}),
        refresh: async yearChanged => {
          if (currentDividendMode === 'actual') {
            if (yearChanged || !actualDividendData) {
              await window.loadActualDividends(app.currentOwner, selectedDividendYear);
            } else {
              renderActualDividends(actualDividendData);
            }
          } else {
            await loadDividends(app.currentOwner, {reuse:true});
          }
        },
      });
    }

    function sortDividendDetail(divTh) {
      const sortField = divTh.dataset.divSort;
      currentDivSortOrder = getIncomeDetailSortOrder(sortField, currentDivSortField, currentDivSortOrder);
      currentDivSortField = sortField;
      renderActualDividendDetail(selectedDividendMonth, window.WealthUnifiedTimeseries?.getDetail('dividend') || null);
    }

    function refreshDividends(divRefreshBtn, fullScan = false) {
      return app.action(divRefreshBtn, async () => {
        const result = await loadDividends(app.currentOwner, {forceRefresh:true, fullScan});
        if (!result) throw new Error('배당 공시를 조회하지 못했습니다.');
        const policy = result.forecast_source_policy || {};
        const count = window.WealthDividendForecastModel.futureSchedule(result).reduce((n, row) => n + row.items.filter(item => item.dated).length, 0);
        const estimateCount = window.WealthDividendForecastModel.futureSchedule(result, undefined, {includeEstimates:true})
          .reduce((n, row) => n + row.items.length, 0) - count;
        const windowCount = window.WealthDividendForecastModel.paymentWindowItems(result).length;
        const issues = disclosureStatus(policy);
        const cacheStatus = result.forecast_cache?.status;
        const saveLabel = cacheStatus === 'refreshed' ? '예상 자료 저장 완료'
          : cacheStatus === 'save_failed' ? '예상 자료 저장 실패'
          : cacheStatus === 'refresh_failed' ? '조회 실패 · 기존 자료 유지' : '저장 상태 확인 필요';
        const wtsFailed = !lastWtsRefresh || lastWtsRefresh.some(r => r.status !== 'ok' || r.cache_status === 'save_failed');
        const message = `${saveLabel} · WTS ${wtsFailed ? '갱신 확인 필요' : '저장 완료'} · 지급일 확인 ${count}건 · 추정 ${estimateCount}건` +
          (issues ? ` · ${issues}` : ` · 지급기한 공시 ${windowCount}건`);
        return {message};
      });
    }

    function switchDividendMode(divModeTab) {
      document.querySelectorAll('#dividendModeTabs .heatmap-tab').forEach(t => t.classList.remove('active'));
      divModeTab.classList.add('active');
      currentDividendMode = divModeTab.dataset.divMode || 'actual';
      const tossPanel = document.getElementById('tossIncomeForecastDetail');
      if (tossPanel) { tossPanel.hidden = true; tossPanel.replaceChildren(); }
      if (currentDividendMode === 'estimated') void loadWtsReports();
      if (currentDividendMode === 'estimated') selectedDividendMonth = null;
      syncDividendMonthNavUI();
      const taxRefreshBtn = app.$('#dividendTaxRefreshBtn');
      if (taxRefreshBtn) taxRefreshBtn.style.display = currentDividendMode === 'actual' ? 'inline-block' : 'none';
      const refreshBtn = app.$('#dividendRefreshBtn');
      if (refreshBtn) refreshBtn.style.display = currentDividendMode === 'estimated' ? 'inline-block' : 'none';
      const wtsAnnualBtn = app.$('#tossWtsAnnualBtn');
      if (wtsAnnualBtn) wtsAnnualBtn.style.display = currentDividendMode === 'estimated' ? 'inline-block' : 'none';
      const addBtn = app.$("#addDividendBtn");
      const importBtn = app.$("#importDividendBtn");
      const clearBtn = app.$("#clearAllDividendBtn");
      const incomeSection = app.$("#tossIncomeSources");
      if (incomeSection) {
        incomeSection.style.display = currentDividendMode === 'actual' ? 'block' : 'none';
      }
      // A mode change supersedes an in-flight actual-chart navigation, too.
      // Estimated mode can activate immediately; actual mode keeps its controls
      // available while preparing a scoped unified frame.
      void app.setIncomeTab('dividend', {updateHash:false});

      if (currentDividendMode === 'estimated') {
        if (addBtn) addBtn.style.display = 'none';
        if (importBtn) importBtn.style.display = 'none';
        if (clearBtn) clearBtn.style.display = 'none';
        void loadDividends(app.currentOwner, {reuse:true});
      } else {
        if (addBtn) addBtn.style.display = 'inline-block';
        if (importBtn) importBtn.style.display = 'inline-block';
        if (clearBtn) clearBtn.style.display = 'inline-block';
        if (actualDividendData) {
          renderActualDividends(actualDividendData);
          void window.WealthUnifiedTimeseries?.renderDividend?.();
        } else {
          window.loadActualDividends(app.currentOwner);
        }
      }
    }

    function submitDividend(e) {
      e.preventDefault();
      if (typeof saveActualDividendRecord === 'function') {
        saveActualDividendRecord();
      }
    }

    function addDividend() {
      window.openDividendRecordDialog();
    }

    function openDividendImport() {
      const dlg = document.getElementById("dividendImportDialog");
      if (dlg) dlg.showModal();
    }

    function clearDividends() {
      clearIncomeRecords('dividend', {
        confirmMessage: "정말로 모든 실제 배당금 기록을 일괄 삭제하시겠습니까?\n삭제된 내역은 복구할 수 없습니다.",
        buttonSelector: "#clearAllDividendBtn",
        endpoint: "/api/actual-dividends/clear",
      });
    }

    function editDividend(editActualDivBtn) {
      const rId = editActualDivBtn.dataset.id;
      const rec = (window.WealthUnifiedTimeseries?.getDetail('dividend')?.items || actualDividendData?.records || []).find(r => r.id === rId && r.income_kind !== 'interest');
      if (rec) window.openDividendRecordDialog(rec);
    }

    async function deleteDividend(delActualDivBtn) {
      const rId = delActualDivBtn.dataset.id;
      const rec = (window.WealthUnifiedTimeseries?.getDetail('dividend')?.items || actualDividendData?.records || []).find(r => r.id === rId && r.income_kind !== 'interest');
      const label = rec ? `${rec.date} ${rec.name} (${app.money(rec.amount_krw)})` : '배당 기록';
      let restoreScroll;
      await window.WealthOperationFeedback.confirmAndDelete(app, {
        confirmMessage: `'${label}' 배당 내역을 삭제할까요?`,
        request: () => {
          restoreScroll = captureIncomeRecordScroll("#dividendMonthlyDetail .div-detail-grid, #dividendMonthlyDetail .detail-table-wrap");
          return app.api(`/api/actual-dividends/${rId}`, { method: 'DELETE' });
        },
        successMessage: res => res.message || '삭제되었습니다.',
        reloadDashboard: false,
        errorFallback: null,
        afterSuccess: async () => {
          await refreshAfterDividendWrite();
          restoreScroll();
        },
      });
    }

    function selectDividendBar(divBar) {
      window.WealthUnifiedTimeseries?.clearDetail('dividend', {render:false});
      if (divBar.dataset.year) {
        const yr = divBar.dataset.year;
        selectedDividendYear = yr;
        selectedDividendMonth = null;
        const yearSelect = app.$("#dividendYearSelect");
        if (yearSelect) yearSelect.value = yr;
        window.loadActualDividends(app.currentOwner, yr);
        return true;
      }
      if (divBar.dataset.month) {
        const m = Number(divBar.dataset.month);
        selectedDividendMonth = m;
        syncDividendMonthNavUI();
        if (currentDividendMode === 'estimated') {
          if (dividendData) window.renderDividends(dividendData);
        } else {
          if (actualDividendData) renderActualDividends(actualDividendData);
        }
        return true;
      }
    }

    function clearDividendMonth() {
      if (window.WealthUnifiedTimeseries?.getDetail('dividend')) {
        window.WealthUnifiedTimeseries.clearDetail('dividend');
        return;
      }
      selectedDividendMonth = null;
      if (currentDividendMode === 'estimated') {
        if (dividendData) window.renderDividends(dividendData);
      } else {
        if (actualDividendData) renderActualDividends(actualDividendData);
      }
    }

    function bindDividendImport() {
      bindIncomeImport({
        formId: "dividendImportForm",
        inputId: "divImportFileInput",
        endpoint: "/api/import-dividends",
        successMessage: "배당금 내역을 성공적으로 가져왔습니다.",
        errorMessage: "배당 파일 처리 실패",
        reload: () => window.loadActualDividends(app.currentOwner),
      });
    }

    function bindEstimatedTooltip() {
      window.addEventListener('wealth:unified-ready', () => attachEstimatedDividendTooltip());
    }

    window.addEventListener('wealth:income-view', () => {
      if (typeof currentIncomeTab !== 'undefined' && currentIncomeTab === 'dividend' && currentDividendMode === 'estimated') {
        void loadWtsReports();
      }
    });

    app.$('#dividendTaxRefreshBtn')?.addEventListener('click', event => {
      const button = event.currentTarget;
      void app.action(button, async () => {
        const result = await app.api('/api/dividend-tax-evidence/refresh?owner=' + encodeURIComponent(app.currentOwner) + '&year=2026', {method:'POST'});
        if (result.status !== 'ok') throw new Error('KIND 공시 조회 실패 · ' + (result.status || '응답 확인 필요'));
        await loadActualDividends(app.currentOwner, selectedDividendYear);
        button.title = '공시 갱신 ' + (result.checked_at || '') + ' · ' + result.count + '종목';
        return {message:'KIND 공시 확인 · 해당 ' + (result.qualified ?? 0) + '종목'
          + (result.snapshot_count ? ' · 최근 공식 자료 ' + result.snapshot_count + '종목' : '')
          + (result.failed ? ' · 실시간 조회 실패 ' + result.failed + '종목' : '')};
      });
    });

    app.$('#dividendRefreshBtn')?.addEventListener('click', event => {
      void refreshDividends(event.currentTarget);
    });

    app.$('#tossWtsAnnualBtn')?.addEventListener('click', async event => {
      if (currentDividendMode !== 'estimated') return;
      const button = event.currentTarget;
      const read = ++wtsAnnualRead;
      const owner = app.currentOwner;
      button.disabled = true;
      button.title = '토스 WTS 연간 예상 조회 중';
      try {
        const reports = await loadWtsReports({force:true});
        if (read !== wtsAnnualRead || owner !== app.currentOwner || currentDividendMode !== 'estimated') return;
        if (!reports || reports.some(report => report.status !== 'ok')) throw new Error('토스 WTS 조회를 완료하지 못했습니다. 연결 상태를 확인해 주세요.');
        button.title = '토스 WTS 올해·내년 예상 조회 완료';
        app.toast('토스 WTS 예상 조회 완료');
      } catch (error) {
        button.title = error.message || '토스 WTS 조회에 실패했습니다.';
        app.toast(button.title, true);
      } finally {
        button.disabled = false;
      }
    });

    function bindDividendYearSelect() {
      // 배당 연도 셀렉트 변경 이벤트
      document.getElementById("dividendYearSelect")?.addEventListener("change", (e) => {
        window.WealthUnifiedTimeseries?.clearDetail('dividend', {render:false});
        selectedDividendYear = e.target.value;
        selectedDividendMonth = null;
        window.loadActualDividends(app.currentOwner, selectedDividendYear);
      });
    }

    window.WealthDateScope?.register('dividend',document.querySelector('.dividend-month-control'),scope=>{
      const year = window.WealthDividendScreenModel.scopeYear(scope);
      const {changed, action} = window.WealthDividendScreenModel.scopeAction({
        year, selectedYear: selectedDividendYear, mode: currentDividendMode,
        hasActual: Boolean(actualDividendData), hasEstimated: Boolean(dividendData),
      });
      selectedDividendYear = year;
      selectedDividendMonth = null;
      if (changed) actualDividendData = null;
      window.WealthUnifiedTimeseries?.clearDetail('dividend', {render:false});
      if (action === 'renderEstimated') window.renderDividends(dividendData);
      else if (action === 'loadActual') void loadActualDividends(app.currentOwner, year);
      else if (action === 'renderActual') renderActualDividends(actualDividendData);
    });
    if (window.WealthDateScope?.get('dividend')) syncDividendMonthNavUI();

    return {
      publicActions: {
        saveActualDividendRecord,
        syncDividendMonthNavUI,
        normalizeMonthlyDividendSchedule,
        loadDividends,
        preparedActualDividendResponse,
        loadActualDividends,
        updateDividendYearOptions,
        renderDividends,
        attachEstimatedDividendTooltip,
        renderMonthlyDividendDetail,
        renderActualDividends,
        renderActualDividendDetail,
        openDividendRecordDialog,
        dividendRecordTaxInputs,
        scheduleDividendTaxPreview,
        updateDivFormFields,
        initDividendMonthNavListeners,
        setSelectedDividendPeriod,
      },
      actions: {
        sortDividendDetail,
        refreshDividends,
        switchDividendMode,
        submitDividend,
        addDividend,
        openDividendImport,
        clearDividends,
        editDividend,
        deleteDividend,
        selectDividendBar,
        clearDividendMonth,
        bindDividendImport,
        bindEstimatedTooltip,
      },
      legacyState: {
        get actualDividendData() { return actualDividendData; },
        set actualDividendData(value) { actualDividendData = value; },
        get currentDividendMode() { return currentDividendMode; },
        set currentDividendMode(value) { currentDividendMode = value; },
        get dividendData() { return dividendData; },
        set dividendData(value) { dividendData = value; },
        get selectedDividendMonth() { return selectedDividendMonth; },
        set selectedDividendMonth(value) { selectedDividendMonth = value; },
        get selectedDividendYear() { return selectedDividendYear; },
        set selectedDividendYear(value) { selectedDividendYear = value; },
      },
      bindDividendYearSelect,
      reloadAfterClear: () => window.loadActualDividends(app.currentOwner, selectedDividendYear),
    };
  }

  window.WealthDividendFeatureController = { create };
})();
