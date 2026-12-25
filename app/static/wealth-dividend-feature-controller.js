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
        await window.loadActualDividends(app.currentOwner, selectedDividendYear);
        await app.updateOverviewCardsAllTime(app.currentOwner);
        if (typeof loadDividends === 'function') await loadDividends(app.currentOwner);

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
    let includeDividendEstimates = true;
    // Browsers may restore an unchecked form control after a navigation.
    // Keep the visible control and the initial planning mode in sync.
    const estimateCheckbox = app.$('#dividendIncludeEstimates');
    if (estimateCheckbox) estimateCheckbox.checked = includeDividendEstimates;
    let tossForecast = null;
    let wtsAnnual = null;
    let wtsAnnualRead = 0;
    let wtsReports = null;
    let wtsReportRead = null;
    let tossRead = null;
    let receivedRead = null;
    let receivedIncome = null;
    const incomeSources = window.WealthBrokerUI.create({document, html:app.html});
    incomeSources.bindSourceTabs([
      {key:'wts', tabId:'btnTabIncomeToss', cardId:'tossWtsIncomeSection', display:'flex'},
      {key:'api', tabId:'btnTabIncomeTossApi', cardId:'tossIncomeApiCard'}
    ], 'wts');
    document.getElementById('btnRefreshIncomeTossApi')?.addEventListener('click',
      () => void loadTossIncome({show:true, force:true}));
    const forecastSchedule = data => {
      const schedule = window.WealthDividendForecastModel.futureSchedule(data, undefined, {includeEstimates:includeDividendEstimates});
      const fx = Number(app.dashboard?.fx_rates?.USD) || 1385;
      const accounts = app.dashboard?.accounts || [], holdings = app.dashboard?.holdings || [];
      const reports = wtsReports?.owner === app.currentOwner ? wtsReports.reports : [];
      const merged = includeDividendEstimates
        ? window.WealthTossDividendReconciliation.mergeWts(schedule, reports, accounts, holdings, app.currentOwner, fx)
        : schedule;
      const receipts = receivedIncome?.owner === app.currentOwner ? [...receivedIncome.records] : [];
      return window.WealthTossDividendReconciliation.excludeReceived(merged, receipts, accounts, holdings,
        app.currentOwner, window.WealthDividendForecastModel.kstToday());
    };

    async function loadReceivedIncome() {
      const owner = app.currentOwner, epoch = app.startupReadEpoch;
      const year = window.WealthDividendForecastModel.kstToday().slice(0, 4);
      if (receivedRead?.owner === owner && receivedRead.epoch === epoch && receivedRead.year === year) return;
      const read = {owner, epoch, year};
      receivedRead = read;
      try {
        const data = await app.api(`/api/actual-dividends?owner=${encodeURIComponent(owner)}&year=${year}&include_tax_evidence=false`, {cache:'no-store'});
        if (receivedRead !== read || owner !== app.currentOwner || epoch !== app.startupReadEpoch) return;
        receivedIncome = {owner, records:data.records || []};
        if (currentDividendMode === 'estimated' && dividendDataOwner === owner && dividendData) window.renderDividends(dividendData);
      } catch {
        if (receivedRead === read) receivedRead = null;
      }
    }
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
      if (forceRefresh || fullScan) receivedRead = null;
      void loadReceivedIncome();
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
          void loadWtsReports({force:forceRefresh || fullScan});
        }
        return res;
      } catch (err) {
        console.error("배당 정보를 불러오지 못했습니다.", err);
        if (forceRefresh) throw err;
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

    function renderDividends(data) {
      const annualPanel = document.getElementById('tossWtsAnnualDetail');
      if (annualPanel && annualPanel.dataset.owner && annualPanel.dataset.owner !== app.currentOwner) {
        annualPanel.hidden = true;
        annualPanel.replaceChildren();
      }
      if (wtsAnnual && wtsAnnual.owner !== app.currentOwner) {
        wtsAnnual = null;
        const annual = document.getElementById('tossWtsAnnualDetail');
        if (annual) { annual.hidden = true; annual.replaceChildren(); }
      }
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
        dividendChartTitle: includeDividendEstimates ? "향후 12개월 예상 배당금 추이" : "향후 12개월 공시·지급기한 기준 배당금",
      });

      // 1. 상단 4대 요약 카드
      const schedule = forecastSchedule(data);
      const totalAnnual = schedule.reduce((sum, row) => sum + row.total_krw, 0);
      const totalAnnualUsd = fxUsd > 0 ? totalAnnual / fxUsd : 0;
      const evaluation = Number(data.total_evaluation_krw || 0);
      const yieldRate = evaluation > 0 ? totalAnnual / evaluation * 100 : 0;
      const monthlyAvg = totalAnnual / 12;
      const payingCount = new Set(schedule.flatMap(row => row.items.map(item => String(item.code) + '|' + String(item.currency)))).size;
      const totalHoldings = app.currentOwner === '모두' ? (app.dashboard?.holdings || []).length :
        (app.dashboard?.holdings || []).filter(h => (h.owner || '모두') === app.currentOwner).length;
      const label = document.getElementById('divCardLabel1');
      if (label) label.textContent = includeDividendEstimates ? '향후 12개월 예상 배당금' : '향후 12개월 공시·지급기한 기준';
      const yieldLabel = document.getElementById('divCardLabel2');
      if (yieldLabel) yieldLabel.textContent = includeDividendEstimates ? '예상 배당수익률' : '공시·지급기한 기준 수익률';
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
      const items = buckets.flatMap(row => row.items);
      const title = hasMonth && buckets.length ? `${buckets[0].period} 배당 근거` : includeDividendEstimates ? '향후 12개월 배당 근거' : '향후 12개월 공시·지급기한 기준 배당';
      const policy = data.forecast_source_policy || {};
      let emptyMessage;
      if (!includeDividendEstimates && !items.length) {
        if (policy.network_allowed === false) emptyMessage = '외부 공시 조회가 비활성화되어 있습니다.';
        else if (policy.stock_rights_status === 'ok') {
          emptyMessage = '';
          const issues = disclosureStatus(policy);
          if (issues) emptyMessage += ' · ' + issues;
        }
        else if (disclosureStatus(policy)) emptyMessage = `공시 조회 상태 · ${disclosureStatus(policy)}`;
      else emptyMessage = '해당 기간에 금액과 지급일이 확인된 향후 공시가 없습니다.';
      }
      if (!items.length && policy.stock_rights_status === 'ok') container.replaceChildren();
      else window.WealthActualDividendDetailView.renderEstimated({ container, title, items, month:hasMonth ? selectedMonth : null, html: app.html, money: detailMoney, number: app.number, emptyMessage });
      if (buckets.some(bucket => bucket.wts_unallocated_krw > 0)) {
        const note = document.createElement('p');
        note.textContent = '일부 WTS 예상액은 종목별 금액을 확인할 수 없어 그래프 합계에만 반영했습니다.';
        container.append(note);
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
      if (!includeDividendEstimates && items.length && disclosureStatus(policy)) {
        const status = document.createElement('p');
        status.className = 'muted';
        status.textContent = `일부 공시 조회 상태 · ${disclosureStatus(policy)}`;
        container.prepend(status);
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
      window.WealthDividendSummaryView.renderActual({ $: app.$, texts, periodLabel });

      renderActualDividendDetail(selectedDividendMonth, window.WealthUnifiedTimeseries?.getDetail('dividend') || null);
    }

    function renderActualDividendDetail(month = null, bucketDetail = null) {
      const scope = window.WealthDateScope?.get('dividend');
      if (scope && actualDividendData) {
        const rows=[...(actualDividendData.records || []).map(r=>({...r,income_kind:'dividend'})),
          ...(actualDividendData.interest_records || []).map(r=>({...r,income_kind:'interest'}))];
        bucketDetail={items:rows.filter(r=>window.WealthDateScope.contains(scope,r.date)),
          key:scope.from,mode:'1D',scopeLabel:window.WealthDateScope.label(scope)};
      }
      if (bucketDetail) month = bucketDetail.key;
      const container = app.$("#dividendMonthlyDetail");
      if (!container || (!actualDividendData && !bucketDetail)) return;
      const detailMoney = window.WealthFormat.createCurrencyFormatter('KRW', app.money);

      const records = bucketDetail?.items || [
        ...(actualDividendData?.records || []).map(record => ({...record, income_kind: 'dividend'})),
        ...(actualDividendData?.interest_records || []).map(record => ({...record, income_kind: 'interest'})),
      ];
      let title = "전체 실제 배당금 입금 내역";
      let items = [];

      if (bucketDetail) {
        items = [...records];
      } else if (month && month >= 1 && month <= 12) {
        const monthStr = String(month).padStart(2, '0');
        items = records.filter(r => {
          if (!r.date) return false;
          const parts = r.date.split('-');
          if (parts.length < 2) return false;
          const rYear = parts[0];
          const rMonth = parts[1];
          if (selectedDividendYear && selectedDividendYear !== 'all') {
            return rYear === String(selectedDividendYear) && rMonth === monthStr;
          }
          return rMonth === monthStr;
        });
        const sumKrw = items.reduce((acc, cur) => acc + Number(cur.amount_krw || 0), 0);
        const yrPrefix = (selectedDividendYear && selectedDividendYear !== 'all') ? `${selectedDividendYear}년 ` : '';
        title = `📅 ${yrPrefix}${month}월 실제 배당금 입금 내역 (${window.WealthFormat.formatRecordCount(items.length)} · 합계 <span style="color:#f43f5e;">${detailMoney(sumKrw)}</span>)`;
      } else {
        items = [...records];
        const sumKrw = items.reduce((acc, cur) => acc + Number(cur.amount_krw || 0), 0);
        title = `📅 전체 실제 배당금 입금 내역 (${window.WealthFormat.formatRecordCount(items.length)} · 합계 <span style="color:#f43f5e;">${detailMoney(sumKrw)}</span>)`;
      }

      const dividendCount = items.filter(item => item.income_kind !== 'interest').length;
      const interestCount = items.length - dividendCount;
      const sumKrw = items.reduce((sum, item) => sum + Number(item.amount_krw || 0), 0);
      const period = bucketDetail?.scopeLabel || (bucketDetail?.key ? window.WealthUnifiedTimeseries.bucketHeading(bucketDetail.key, bucketDetail.mode)
        : month ? `${selectedDividendYear && selectedDividendYear !== 'all' ? `${selectedDividendYear}년 ` : ''}${month}월` : '전체');
      title = `📅 ${period} 실제 배당·이자 내역 (배당 ${dividendCount}건 · 이자 ${interestCount}건 · 합계 ${detailMoney(sumKrw)})`;

      sortIncomeDetailRows(items, currentDivSortField, currentDivSortOrder, (a, b, ascending) => {
        if (currentDivSortField !== 'amount' && currentDivSortField !== 'amount_krw') return 0;
        const valA = Number(a[currentDivSortField] || 0);
        const valB = Number(b[currentDivSortField] || 0);
        return ascending ? valA - valB : valB - valA;
      });

      window.WealthActualDividendDetailView.render({
        container, title, items, month, hasBucketDetail: Boolean(bucketDetail),
        currentDivSortField, currentDivSortOrder, html: app.html, money: detailMoney, number: app.number,
      });
    }

    async function openDividendRecordDialog(record = null) {
      const dlg = document.getElementById("dividendRecordDialog");
      const form = document.getElementById("dividendRecordForm");
      if (!dlg || !form) return;

      form.reset();
      form.dataset.recordId = record ? record.id : "";
      app.$("#dividendDialogTitle") && (app.$("#dividendDialogTitle").textContent = record ? "실제 배당금 수정" : "실제 배당금 추가");

      prepareRecordControls(record, {
        selectSelector: "#dividendAccountSelect", datalistSelector: "#divAccountDatalist",
        formId: "dividendRecordForm", dateSelector: "#divSplitDateWrap", updateFields: updateDivFormFields,
      });

      const today = new Date().toISOString().slice(0, 10);
      const targetDate = record ? record.date : today;

      const dateEl = form.querySelector("[name='date']");
      const ownerEl = form.querySelector("[name='owner']");
      const brokerEl = form.querySelector("[name='broker']");
      const accEl = form.querySelector("[name='account_name']");
      const codeEl = form.querySelector("[name='code']");
      const nameEl = form.querySelector("[name='name']");
      const currEl = form.querySelector("[name='currency']");
      const amtEl = form.querySelector("[name='amount']");
      const fxEl = form.querySelector("[name='fx_rate']");
      const amtKrwEl = form.querySelector("[name='amount_krw']");
      const memoEl = form.querySelector("[name='memo']");

      if (dateEl) dateEl.value = targetDate;
      document.getElementById("divSplitDateWrap")?._syncFromNative?.();
      if (ownerEl) ownerEl.value = record ? (record.owner || "모두") : (app.currentOwner !== "모두" ? app.currentOwner : "모두");
      if (brokerEl) brokerEl.value = record ? (record.broker || "") : "";
      if (accEl) accEl.value = record ? (record.account_name || "") : "";
      if (codeEl) codeEl.value = record ? record.code : "";
      if (nameEl) nameEl.value = record ? record.name : "";
      if (currEl) currEl.value = record ? record.currency : "KRW";
      if (amtEl) amtEl.value = record ? record.amount : "";
      if (amtKrwEl) amtKrwEl.value = record ? record.amount_krw : "";
      if (memoEl) memoEl.value = record ? (record.memo || "") : "";

      for (const field of ['capital_dividend_mode', 'gross_amount', 'tax', 'estimated_tax_rate', 'capital_exempt_amount', 'high_dividend_amount']) {
        const input = form.elements.namedItem(field);
        if (input) input.value = field === 'capital_dividend_mode' ? (record?.high_dividend_mode === 'MANUAL_ON' ? 'HIGH_DIVIDEND' : record?.[field] || 'AUTO')
          : record?.[field] == null ? '' : field === 'estimated_tax_rate' ? record[field] * 100 : record[field];
      }
      form._taxRecord = record;
      dividendForm.invalidate();
      if (!form.dataset.taxEstimateBound) {
        form.dataset.taxEstimateBound = 'true';
        form.addEventListener('input', scheduleDividendTaxPreview);
        form.addEventListener('change', scheduleDividendTaxPreview);
      }

      if (record && record.fx_rate) {
        if (fxEl) fxEl.value = record.fx_rate;
      } else {
        const historicalFx = await fetchHistoricalFxRate(targetDate, fxEl);
        if (fxEl && dateEl?.value === targetDate) fxEl.value = historicalFx;
      }

      // 날짜 변경 시 해당 일자의 과거 환율 자동 조회
      if (dateEl && !dateEl.dataset.fxBound) {
        dateEl.dataset.fxBound = "true";
        dateEl.addEventListener("change", async () => {
          if (form.currency.value === "USD") {
            const requestedDate = dateEl.value;
            const rate = await fetchHistoricalFxRate(requestedDate, form.fx_rate);
            if (dateEl.value !== requestedDate || form.currency.value !== "USD") return;
            if (form.fx_rate) form.fx_rate.value = rate;
            updateDivFormFields();
          }
        });
      }

      updateDivFormFields();
      dlg.showModal();
      scheduleDividendTaxPreview();
    }




    // ── 16. 주식 매도 실현손익 관리 (Realized PnL) ──────────────────────────────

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
        const message = `배당 조회 완료 · 지급일 확인 ${count}건 · 추정 ${estimateCount}건` +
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
      if (currentDividendMode !== 'estimated') {
        const annual = document.getElementById('tossWtsAnnualDetail');
        if (annual) annual.hidden = true;
      }
      if (currentDividendMode === 'estimated') void loadWtsReports();
      if (currentDividendMode === 'estimated') selectedDividendMonth = null;
      syncDividendMonthNavUI();
      const estimateOption = app.$('#dividendForecastEstimateOption');
      if (estimateOption) estimateOption.style.display = currentDividendMode === 'estimated' ? 'inline-flex' : 'none';
      const refreshBtn = app.$("#refreshDividendBtn");
      const fullRefreshBtn = app.$("#fullRefreshDividendBtn");
      const tossForecastBtn = app.$('#tossIncomeForecastBtn');
      const wtsAnnualBtn = app.$('#tossWtsAnnualBtn');
      if (wtsAnnualBtn) wtsAnnualBtn.style.display = currentDividendMode === 'estimated' ? 'inline-block' : 'none';
      if (tossForecastBtn) tossForecastBtn.style.display = 'none';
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
        if (refreshBtn) refreshBtn.style.display = 'inline-block';
        if (fullRefreshBtn) fullRefreshBtn.style.display = 'inline-block';
        if (addBtn) addBtn.style.display = 'none';
        if (importBtn) importBtn.style.display = 'none';
        if (clearBtn) clearBtn.style.display = 'none';
        void loadDividends(app.currentOwner, {reuse:true});
      } else {
        if (refreshBtn) refreshBtn.style.display = 'none';
        if (fullRefreshBtn) fullRefreshBtn.style.display = 'none';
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
          await window.loadActualDividends(app.currentOwner);
          await app.updateOverviewCardsAllTime(app.currentOwner);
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

    app.$('#dividendIncludeEstimates')?.addEventListener('change', event => {
      includeDividendEstimates = event.target.checked;
      selectedDividendMonth = null;
      if (currentDividendMode === 'estimated' && dividendData) window.renderDividends(dividendData);
    });

    async function loadWtsReports({force = false} = {}) {
      const owner = app.currentOwner, epoch = app.startupReadEpoch;
      if (!force && wtsReportRead?.owner === owner && wtsReportRead.epoch === epoch) return;
      const read = {owner, epoch};
      wtsReportRead = read;
      try {
        const readiness = await window.WealthTossWtsReadiness.ensureRuntimeReady();
        if (!readiness.confirmed) throw new Error('WTS unavailable');
        const year = Number(window.WealthDividendForecastModel.kstToday().slice(0, 4));
        const reports = await Promise.all([year, year + 1].map(y =>
          app.api(`/api/toss/wts-dividend-report?year=${y}`, {cache:'no-store'})
            .catch(() => ({status:'lookup_failed', year:y}))));
        if (wtsReportRead !== read || owner !== app.currentOwner) return;
        wtsReports = {owner, reports};
      } catch {
        if (wtsReportRead !== read || owner !== app.currentOwner) return;
        wtsReports = null;
      }
      if (currentDividendMode === 'estimated' && dividendDataOwner === owner && dividendData)
        window.renderDividends(dividendData);
    }

    function tossIncomePanel(data) {
      const panel = document.getElementById('tossIncomeForecastDetail');
      if (!panel) return;
      panel.dataset.owner = app.currentOwner;
      panel.hidden = false;
      panel.replaceChildren();
      const add = (tag, text, parent = panel) => {
        const node = document.createElement(tag);
        node.textContent = text;
        parent.append(node);
        return node;
      };
      if (data.status !== 'ok') {
        add('p', ({config_required:'토스 OpenAPI 설정이 필요합니다.',
          account_mapping_required:'토스 API 계좌를 먼저 동기화하세요.'})[data.status] || '토스 입금 조회에 실패했습니다.');
        return;
      }
      if (currentDividendMode !== 'actual') {
        add('p', '기존 예상이 없는 종목·월에만 토스 입금 이력을 반영합니다.');
        return;
      }
      const c = data.live_wts_comparison;
      if (!c) {
        add('p', data.live_wts_status === 'runtime_confirmation_required'
          ? 'WTS 상태 확인 후 다시 조회하세요.' : 'WTS 실시간 조회에 실패했습니다.');
        return;
      }
      add('p', `${c.from_date} ~ ${c.to_date} · 일치 후보 ${c.candidate_matches}건 · API만 ${c.api_only}건 · WTS만 ${c.wts_only}건 · WTS 계좌 범위 미검증`);
      const wrap = add('div', '');
      wrap.className = 'toss-wts-table-wrap';
      const table = document.createElement('table');
      wrap.append(table);
      table.className = 'toss-wts-table';
      table.dataset.ui = 'table';
      const head = document.createElement('thead');
      const header = document.createElement('tr');
      for (const title of ['입금일','종목','유형','세후 금액','대조 상태']) add('th', title, header);
      head.append(header); table.append(head);
      const body = document.createElement('tbody'); table.append(body);
      for (const row of c.rows || []) {
        const tr = document.createElement('tr');
        const holding = (app.dashboard?.holdings || []).find(h =>
          window.WealthTossDividendReconciliation.code(h.code, row.currency) ===
          window.WealthTossDividendReconciliation.code(row.code, row.currency) && h.currency === row.currency);
        for (const value of [row.date, row.name || holding?.name || row.code || '계좌 이자',
          row.type === 'DIVIDEND' ? '배당' : '이자', row.currency + ' ' + row.amount,
          row.status + (row.count > 1 ? ' · ' + row.count + '건' : '')]) add('td', String(value), tr);
        body.append(tr);
      }
      if (!body.childElementCount) add('p', '최근 30일 대조 내역이 없습니다.');
      if (c.row_count > 100) add('p', '최근 100개 항목까지 표시합니다.');
    }

    async function loadTossIncome({show = false, force = false} = {}) {
      const owner = app.currentOwner;
      if (currentDividendMode === 'estimated' && wtsAnnual?.owner === owner) return;
      const panel = document.getElementById('tossIncomeForecastDetail');
      if (show && panel) {
        panel.dataset.owner = owner;
        panel.hidden = false;
        panel.textContent = '토스 API·WTS 대조 중…';
      }
      if (force || !tossRead || tossRead.owner !== owner || tossRead.epoch !== app.startupReadEpoch) {
        const promise = app.api(`/api/toss/income-forecast?owner=${encodeURIComponent(owner)}`, {cache:'no-store'});
        tossRead = {owner, epoch:app.startupReadEpoch, promise};
      }
      const read = tossRead;
      try {
        const data = await read.promise;
        if (owner !== app.currentOwner || read !== tossRead) return;
        if (data.status === 'ok') {
          tossForecast = {owner, items:data.items || []};
          if (currentDividendMode === 'estimated' && dividendData) window.renderDividends(dividendData);
        }
        if (panel && (currentDividendMode === 'actual' || show)) tossIncomePanel(data);
      } catch {
        if (read === tossRead) tossRead = null;
        if ((show || currentDividendMode === 'actual') && panel && owner === app.currentOwner) {
          panel.hidden = false;
          panel.textContent = '토스 API·WTS 대조에 실패했습니다.';
        }
      }
    }

    window.addEventListener('wealth:income-view', () => {
      if (typeof currentIncomeTab !== 'undefined' && currentIncomeTab === 'dividend' && currentDividendMode === 'estimated') {
        void loadWtsReports();
      }
    });

    app.$('#tossIncomeForecastBtn')?.addEventListener('click', () => void loadTossIncome({force:true}));
    app.$('#tossWtsAnnualBtn')?.addEventListener('click', async () => {
      const panel = document.getElementById('tossWtsAnnualDetail');
      if (!panel) return;
      if (currentDividendMode !== 'estimated') return;
      const read = ++wtsAnnualRead;
      wtsAnnual = null;
      if (dividendData) window.renderDividends(dividendData);
      panel.hidden = false;
      panel.textContent = '토스 WTS 연간 예상 조회 중…';
      panel.scrollIntoView({block:'nearest', behavior:'smooth'});
      const owner = app.currentOwner;
      panel.dataset.owner = owner;
      const year = Number(new Intl.DateTimeFormat('en', {timeZone:'Asia/Seoul', year:'numeric'}).format(new Date())) + 1;
      try {
        const readiness = await window.WealthTossWtsReadiness.ensureRuntimeReady();
        if (!readiness.confirmed) {
          if (owner === app.currentOwner) panel.textContent = readiness.code === 'STATIC_AUTHORIZATION_FAILED'
            ? '토스 WTS 조회 권한이 없습니다.'
            : '토스 WTS 런타임을 확인할 수 없습니다. 연결 설정과 세션을 확인해 주세요.';
          return;
        }
        if (read !== wtsAnnualRead || owner !== app.currentOwner || !panel.isConnected || currentDividendMode !== 'estimated') return;
        const data = await app.api(`/api/toss/wts-dividend-report?year=${year}`, {cache:'no-store'});
        if (read !== wtsAnnualRead) return;
        if (owner !== app.currentOwner || !panel.isConnected || currentDividendMode !== 'estimated') { panel.hidden = true; return; }
        panel.replaceChildren();
        const add = (tag, text, parent = panel) => {
          const el = document.createElement(tag); el.textContent = text; parent.append(el); return el;
        };
        if (data.status !== 'ok') {
          add('p', data.status === 'runtime_confirmation_required' ? '토스 WTS 세션 상태가 변경되었습니다. 다시 조회해 주세요.' : `토스 WTS 연간 예상 조회 실패 · ${data.reason || data.status || '응답 오류'}`);
          return;
        }
        const hasEstimates = (data.monthly || []).some(m => m.estimated.krw || m.estimated.usd);
        if (hasEstimates) wtsAnnual = {owner, year:data.year, data};
        const reports = wtsReports?.owner === owner ? wtsReports.reports : [];
        wtsReports = {owner, reports:[...reports.filter(r => Number(r.year) !== Number(data.year)), data]};
        const heading = add('h3', `${data.year}년 토스 WTS 배당 예상`);
        heading.className = 'div-detail-title';
        add('p', hasEstimates
          ? 'WTS 기본 계좌 기준 · Wealth 계좌 귀속 미확인 · 모두 보기에서 WTS 예상과 다른 계좌의 확인된 예상만 합산합니다.'
          : 'WTS 예상이 없어 기존 배당 추정을 유지합니다.');
        const fx = Number(app.dashboard?.fx_rates?.USD) || 1385;
        for (const m of data.monthly || []) {
          if (!(m.estimated.krw || m.estimated.usd)) continue;
          const section = add('div', '');
          if (m.paid.krw || m.paid.usd) add('p', '수령분이 포함된 월입니다. 종목 카드는 월 전체 금액입니다.', section);
          const {entries, unallocated} = window.WealthTossDividendReconciliation.stockEntries(m);
          const items = entries.map(({stock, amount, currency}) => {
            const quantity = Number(stock.quantity);
            const validQuantity = Number.isFinite(quantity) && quantity > 0;
            return {name:stock.name || stock.code || '종목 정보 미제공', code:stock.code || '',
              quantity:validQuantity ? quantity : 0, currency,
              payout_orig:amount,
              payout_krw:currency === 'USD' ? Math.round(amount * fx) : Math.round(amount),
              period:`${data.year}-${String(m.month).padStart(2,'0')}`, timing_label:'토스 WTS · 월 기준'};
          });
          window.WealthActualDividendDetailView.renderEstimated({container:section,
            title:`${m.month}월 예상 합계 · ${app.money(Math.round(Number(m.estimated.krw || 0) + Number(m.estimated.usd || 0) * fx))}`,
            items, month:null, html:app.html, money:app.money, number:app.number, clearable:false, originalCurrencyOnly:true});
          if (Object.keys(unallocated).length) add('p', '일부 예상액의 종목별 금액을 확인할 수 없습니다.', section);
        }
        if (!(data.monthly || []).some(m => m.estimated.krw || m.estimated.usd)) add('p', 'WTS에서 반환한 예상 배당이 없습니다.');
        if (data.missing_identity_count) add('p', `WTS 조회 결과에 종목명과 코드가 없는 항목이 ${data.missing_identity_count}건 있습니다.`);
        if (dividendData && currentDividendMode === 'estimated') window.renderDividends(dividendData);
      } catch { panel.textContent = '토스 WTS 연간 예상 조회에 실패했습니다.'; }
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
