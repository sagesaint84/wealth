(() => {
  "use strict";

  function create(app, shared) {
    const {
      bindMonthNavigation,
      beginIncomeRead,
      fetchHistoricalFxRate,
      isCurrentIncomeRead,
      refreshClearedIncome,
      syncIncomeMonthNavUI,
    } = shared;

    let currentDivSortField = 'date';
    let currentDivSortOrder = 'desc';

    let isSubmittingDividend = false;
    async function saveActualDividendRecord() {
      if (isSubmittingDividend) return;
      const form = document.getElementById("dividendRecordForm");
      if (!form) return;
      const rId = form.dataset.recordId;
      const dateVal = (form.querySelector("[name='date']")?.value || "").trim();
      const ownerVal = (form.querySelector("[name='owner']")?.value || "모두").trim();
      const brokerVal = (form.querySelector("[name='broker']")?.value || "").trim();
      const accountNameVal = (form.querySelector("[name='account_name']")?.value || "").trim();
      let codeVal = (form.querySelector("[name='code']")?.value || "").trim().toUpperCase();
      const nameVal = (form.querySelector("[name='name']")?.value || "").trim();
      let currVal = (form.querySelector("[name='currency']")?.value || "KRW").toUpperCase();
      const amtInput = form.querySelector("[name='amount']");
      const amtVal = Number(amtInput?.value || 0);
      const fxVal = Number(form.querySelector("[name='fx_rate']")?.value || 1385.0);
      let amtKrwVal = Number(form.querySelector("[name='amount_krw']")?.value || 0);
      if (!amtKrwVal && amtVal) {
        amtKrwVal = currVal === "USD" ? Math.round(amtVal * fxVal) : Math.round(amtVal);
      }
      const memoVal = (form.querySelector("[name='memo']")?.value || "").trim();

      if (!dateVal) {
        app.toast("입금일을 선택해 주세요.", true);
        return;
      }
      if (!nameVal && !codeVal) {
        app.toast("종목명 또는 종목코드를 입력해 주세요.", true);
        return;
      }
      if (!codeVal && nameVal) {
        try {
          const searchRes = await app.api(`/api/stock-search?q=${encodeURIComponent(nameVal)}`);
          if (searchRes && searchRes.code) {
            codeVal = searchRes.code;
            if (form.querySelector("[name='code']")) form.querySelector("[name='code']").value = codeVal;
            if (searchRes.currency && form.querySelector("[name='currency']")) {
              form.querySelector("[name='currency']").value = searchRes.currency;
              currVal = searchRes.currency;
            }
          }
        } catch (e) {}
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

      // 현재 스크롤 위치 저장
      const savedScrollY = window.scrollY || window.pageYOffset || 0;
      const divDetailWrap = document.querySelector("#dividendMonthlyDetail .div-detail-grid, #dividendMonthlyDetail .detail-table-wrap");
      const savedTableScroll = divDetailWrap ? divDetailWrap.scrollTop : 0;

      isSubmittingDividend = true;
      try {
        const url = rId ? `/api/actual-dividends/${rId}` : "/api/actual-dividends";
        const method = rId ? "PUT" : "POST";
        const res = await app.api(url, {
          method,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        });
        document.getElementById("dividendRecordDialog")?.close();
        app.toast(res.message || "배당금이 저장되었습니다.");
        await window.loadActualDividends(app.currentOwner, selectedDividendYear);
        await app.updateOverviewCardsAllTime(app.currentOwner);
        if (typeof loadDividends === 'function') await loadDividends(app.currentOwner);

        // 스크롤 위치 복원
        window.scrollTo({ top: savedScrollY, behavior: "instant" });
        requestAnimationFrame(() => {
          window.scrollTo({ top: savedScrollY, behavior: "instant" });
          const newWrap = document.querySelector("#dividendMonthlyDetail .div-detail-grid, #dividendMonthlyDetail .detail-table-wrap");
          if (newWrap && savedTableScroll > 0) newWrap.scrollTop = savedTableScroll;
        });
      } catch (err) {
        app.toast(err.message, true);
      } finally {
        isSubmittingDividend = false;
      }
    }

    let currentDividendMode = 'actual'; // 'estimated' | 'actual'
    let dividendData = null;
    let dividendDataOwner = null;
    let dividendDataEpoch = -1;
    let actualDividendData = null;
    const _initDivKst = getKstYearMonth();
    let selectedDividendMonth = _initDivKst.month;
    let selectedDividendYear = String(_initDivKst.year);

    function syncDividendMonthNavUI() {
      syncIncomeMonthNavUI('dividend', selectedDividendYear, selectedDividendMonth);
    }

    function setSelectedDividendPeriod(year, month) {
      window.WealthUnifiedTimeseries?.clearDetail('dividend', {render:false});
      selectedDividendYear = String(year);
      selectedDividendMonth = month !== null && month !== undefined ? Number(month) : null;
      syncDividendMonthNavUI();
    }

    function normalizeMonthlyDividendSchedule(monthlySchedule) {
      if (Array.isArray(monthlySchedule)) return monthlySchedule;
      if (!monthlySchedule || typeof monthlySchedule !== "object") return [];

      return Object.entries(monthlySchedule)
        .map(([key, value]) => {
          const item = value && typeof value === "object" && !Array.isArray(value) ? value : {};
          const itemMonth = Number(item.month);
          const keyMonth = Number(key);
          return {
            ...item,
            month: Number.isFinite(itemMonth) ? itemMonth : (Number.isFinite(keyMonth) ? keyMonth : 0),
            items: Array.isArray(item.items) ? item.items : [],
          };
        })
        .sort((left, right) => left.month - right.month);
    }

    async function loadDividends(owner = app.currentOwner, {reuse = false} = {}) {
      if (currentDividendMode !== 'estimated') return;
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
        const res = await app.api(`/api/dividends?owner=${encodeURIComponent(owner)}`);
        if (!isCurrentIncomeRead(loadDividends, generation, owner, 'dividendPanel',
          () => readEpoch === app.startupReadEpoch && currentDividendMode === 'estimated')) return;
        dividendData = res;
        dividendDataOwner = owner;
        dividendDataEpoch = readEpoch;
        if (currentDividendMode === 'estimated') {
          window.renderDividends(res);
        }
      } catch (err) {
        console.error("배당 정보를 불러오지 못했습니다.", err);
      }
    }

    // A navigation hands its freshly fetched full-history response to the visible
    // summary/filter consumer. Ordinary reloads never consult this transient value.
    function preparedActualDividendResponse(prepared, owner, year) {
      if (!prepared || prepared.error || !prepared.response || prepared.owner !== owner
          || owner !== app.currentOwner || year !== selectedDividendYear || currentDividendMode !== 'actual'
          || prepared.readEpoch !== app.startupReadEpoch
          || prepared.scope !== window.WealthUnifiedTimeseries?.dividendScopeKey()) return null;
      return prepared.response;
    }

    async function loadActualDividends(owner = app.currentOwner, year = selectedDividendYear, preparedDividend = null) {
      if (currentDividendMode !== 'actual') return;
      const generation = beginIncomeRead(loadActualDividends, 'dividendPanel');
      if (generation === null) return;
      loadActualDividends.generation = generation;
      try {
        const res = preparedActualDividendResponse(preparedDividend, owner, year)
          ?? await app.api(`/api/actual-dividends?owner=${encodeURIComponent(owner)}&year=${encodeURIComponent(year || '')}`);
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

      const opts = allYears.map(y => `<option value="${y}">${y}년</option>`);
      opts.push('<option value="all">전체 기간</option>');
      sel.innerHTML = opts.join('');
      if (allYears.includes(currentVal) || currentVal === 'all') {
        sel.value = currentVal;
      }
    }

    function renderDividends(data) {
      if (document.getElementById('divMonthlyAvgSub')) document.getElementById('divMonthlyAvgSub').textContent = '연간 배당금 ÷ 12개월';
      if (!data) return;
      syncDividendMonthNavUI();
      const fxUsd = (app.dashboard?.fx_rates?.USD) || 1385.0;

      window.WealthDividendSummaryView.renderTexts({
        divCardLabel1: "연간 예상 배당금",
        divCardLabel2: "포트폴리오 배당수익률",
        divCardLabel3: "월평균 예상 배당금",
        divCardLabel4: "배당 지급 종목 수",
        dividendChartTitle: "📊 1월 ~ 12월 월별 예상 배당금 추이",
      });

      // 1. 상단 4대 요약 카드
      const schedule = normalizeMonthlyDividendSchedule(data.monthly_schedule);
      const scheduleTotal = schedule.reduce((sum, item) => sum + Number(item.total_krw || 0), 0);
      const totalAnnual = Number(data.total_annual_dividend_krw ?? scheduleTotal ?? 0) || scheduleTotal;
      const totalAnnualUsd = fxUsd > 0 ? (totalAnnual / fxUsd) : 0;
      const yieldRate = Number(data.portfolio_yield || 0);
      const monthlyAvg = Number(data.monthly_avg_dividend_krw ?? (totalAnnual / 12)) || (totalAnnual / 12);
      const payingCount = Number(data.dividend_paying_count ?? (data.holding_dividends || []).filter(item => Number(item.annual_payout_krw || 0) > 0).length) || 0;
      let totalHoldings = (app.dashboard?.holdings || []).length;
      if (app.currentOwner !== '모두') {
        totalHoldings = (app.dashboard?.holdings || []).filter(h => (h.owner || '모두') === app.currentOwner).length;
      }

      app.$("#divTotalAnnual") && (app.$("#divTotalAnnual").textContent = app.money(totalAnnual));
      app.$("#divTotalAnnualUsd") && (app.$("#divTotalAnnualUsd").textContent = `$${app.number(totalAnnualUsd, 2)} 환산 포함`);
      app.$("#divYield") && (app.$("#divYield").textContent = `${app.number(yieldRate, 2)}%`);
      app.$("#divYieldSub") && (app.$("#divYieldSub").textContent = "총 평가금액 대비");
      app.$("#divMonthlyAvg") && (app.$("#divMonthlyAvg").textContent = app.money(monthlyAvg));
      app.$("#divPayingCount") && (app.$("#divPayingCount").textContent = `${payingCount}개`);
      app.$("#divTotalHoldings") && (app.$("#divTotalHoldings").textContent = `전체 ${totalHoldings}개 종목 중`);

      // 핵심 요약 패널의 예상 연간 배당금 갱신
      app.$("#summaryEstimatedDividend") && (app.$("#summaryEstimatedDividend").textContent = `예상 연간 배당금 ${app.money(totalAnnual)} (${app.number(yieldRate, 2)}%)`);

      // 2. 1월~12월 월별 막대그래프 (SVG Bar Chart)
      const maxMonthly = Math.max(...schedule.map(s => Number(s.total_krw || 0)), 1);

      const w = 900, h = 240, pad = 30;
      const hBarArea = 170;
      const barWidth = 44;

      const chartBars = schedule.map((item, idx) => {
        const m = item.month;
        const val = Number(item.total_krw || 0);
        const x = pad + ((w - pad * 2) * (idx + 0.5)) / 12 - barWidth / 2;
        const barH = val > 0 ? Math.max(8, (val / maxMonthly) * (hBarArea - 25)) : 2;
        const y = hBarArea - barH;
        const isSelected = selectedDividendMonth === m;

        const itemCount = (item.items || []).length;
        return {
          m, idx, val, x, y, barH, isSelected, itemCount,
          labelX: x + barWidth / 2, valueLabelY: y - 6,
        };
      });

      window.WealthDividendSummaryView.renderEstimatedChart({
        $: app.$, html: app.html, money: app.money, chartBars, w, h, pad, hBarArea, barWidth,
        axisEndX: w - pad, monthLabelY: hBarArea + 16, countLabelY: hBarArea + 28,
      });

      attachEstimatedDividendTooltip(data);

      renderMonthlyDividendDetail(selectedDividendMonth);
    }

    function attachEstimatedDividendTooltip(data = dividendData) {
      if (currentDividendMode !== 'estimated' || !data) return;
      const host = document.getElementById('dividendBarChartWrap');
      if (!host) return;
      const year = selectedDividendYear && !['all', '전체'].includes(selectedDividendYear) ? selectedDividendYear : getKstYearMonth().year;
      window.WealthUnifiedTimeseries?.installAmountTooltip(host,
        normalizeMonthlyDividendSchedule(data.monthly_schedule).map(item => ({key:`${year}-${String(item.month).padStart(2, '0')}`, total:item.total_krw})),
        bucket => [['예상 배당', bucket.total]]);
    }

    function renderMonthlyDividendDetail(month = null) {
      const container = app.$("#dividendMonthlyDetail");
      if (!container || !dividendData) return;
      const detailMoney = window.WealthFormat.createCurrencyFormatter('KRW', app.money);

      const schedule = normalizeMonthlyDividendSchedule(dividendData.monthly_schedule);
      let title = "전체 배당 지급 종목 (연간 기준)";
      let items = [];

      if (month && month >= 1 && month <= 12) {
        const monthData = schedule.find(s => s.month === month);
        title = `📅 ${month}월 예상 배당 지급 종목 (${(monthData?.items || []).length}개 종목 · 합계 ${detailMoney(monthData?.total_krw || 0)})`;
        items = monthData?.items || [];
      } else {
        title = `📅 전체 배당 지급 종목 (${(dividendData.holding_dividends || []).filter(h => h.annual_payout_krw > 0).length}개 종목 · 연간 합계 ${detailMoney(dividendData.total_annual_dividend_krw || 0)})`;
        items = (dividendData.holding_dividends || []).filter(h => h.annual_payout_krw > 0).map(h => ({
          code: h.code,
          name: h.name,
          quantity: h.quantity,
          currency: h.currency,
          payout_krw: h.annual_payout_krw,
          payout_orig: h.annual_payout_orig,
          div_yield: h.div_yield,
          months: h.payout_months,
        }));
      }

      window.WealthActualDividendDetailView.renderEstimated({ container, title, items, month, html: app.html, money: detailMoney, number: app.number });
    }

    function renderActualDividends(data) {
      globalThis.WealthStartup?.count('render');
      if (!data) return;
      syncDividendMonthNavUI();
      const isAllYears = (selectedDividendYear === "all" || selectedDividendYear === "전체");

      const allRecords = (data.records || []).filter(r =>
        (isAllYears || String(r.date || '').startsWith(`${selectedDividendYear}-`))
        && (app.currentOwner === '모두' || (r.owner || '모두') === app.currentOwner)
        && r.income_type !== 'account_interest' && r.income_kind !== 'interest');
      let filteredRecords = allRecords;
      if (!isAllYears && selectedDividendMonth) {
        filteredRecords = allRecords.filter(r => String(r.date || '').startsWith(`${selectedDividendYear}-${String(selectedDividendMonth).padStart(2, '0')}`));
      }
      const periodLabel = isAllYears ? '전체 기간' : `${selectedDividendYear}년`;
      const monthLabel = !isAllYears && selectedDividendMonth ? `${selectedDividendMonth}월` : '';
      const totalActual = filteredRecords.reduce((sum, r) => sum + Number(r.amount_krw || 0), 0);
      const annualActual = allRecords.reduce((sum, r) => sum + Number(r.amount_krw || 0), 0);
      const grossAnnual = allRecords.reduce((sum, r) => sum + Number(r.tax_estimate?.gross_amount_krw ?? r.amount_krw ?? 0), 0);
      const hasEstimates = allRecords.some(r => !r.tax_estimate || r.tax_estimate.estimated);
      const texts = {
        divCardLabel1: `${periodLabel} ${monthLabel} 실제 수령 배당금`,
        divCardLabel2: `${periodLabel} 총 세전 배당금`,
        divCardLabel3: `${periodLabel} 누적 실제 수령 배당금`,
        divCardLabel4: `${monthLabel || periodLabel} 수령 종목 / 건수`,
        divTotalAnnual: app.money(totalActual), divTotalAnnualUsd: '실제 입금액 기준',
        divYield: app.money(grossAnnual), divYieldSub: hasEstimates ? '일부 예상값 포함' : '저장된 세전 금액 기준',
        divMonthlyAvg: app.money(annualActual), divMonthlyAvgSub: `${periodLabel} 전체 입금 합계`,
        divPayingCount: `${new Set(filteredRecords.map(r => r.code || r.name).filter(Boolean)).size}종목`,
        divTotalHoldings: `총 ${filteredRecords.length}건 입금`,
      };
      window.WealthDividendSummaryView.renderActual({ $: app.$, texts, periodLabel });

      renderActualDividendDetail(selectedDividendMonth, window.WealthUnifiedTimeseries?.getDetail('dividend') || null);
    }

    function renderActualDividendDetail(month = null, bucketDetail = null) {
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
        title = `📅 ${yrPrefix}${month}월 실제 배당금 입금 내역 (${items.length}건 · 합계 <span style="color:#f43f5e;">${detailMoney(sumKrw)}</span>)`;
      } else {
        items = [...records];
        const sumKrw = items.reduce((acc, cur) => acc + Number(cur.amount_krw || 0), 0);
        title = `📅 전체 실제 배당금 입금 내역 (${items.length}건 · 합계 <span style="color:#f43f5e;">${detailMoney(sumKrw)}</span>)`;
      }

      const dividendCount = items.filter(item => item.income_kind !== 'interest').length;
      const interestCount = items.length - dividendCount;
      const sumKrw = items.reduce((sum, item) => sum + Number(item.amount_krw || 0), 0);
      const period = bucketDetail?.key ? window.WealthUnifiedTimeseries.bucketHeading(bucketDetail.key, bucketDetail.mode)
        : month ? `${selectedDividendYear && selectedDividendYear !== 'all' ? `${selectedDividendYear}년 ` : ''}${month}월` : '전체';
      title = `📅 ${period} 실제 배당·이자 내역 (배당 ${dividendCount}건 · 이자 ${interestCount}건 · 합계 ${detailMoney(sumKrw)})`;

      // 배당금 내역 컬럼 정렬 (보유종목과 동일 UX)
      items.sort((a, b) => {
        let valA, valB;
        if (currentDivSortField === 'date') {
          valA = a.date || '';
          valB = b.date || '';
          return currentDivSortOrder === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
        } else if (currentDivSortField === 'owner') {
          valA = a.owner || '모두';
          valB = b.owner || '모두';
          return currentDivSortOrder === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
        } else if (currentDivSortField === 'name') {
          valA = a.name || a.code || '';
          valB = b.name || b.code || '';
          return currentDivSortOrder === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
        } else if (currentDivSortField === 'amount') {
          valA = Number(a.amount || 0);
          valB = Number(b.amount || 0);
          return currentDivSortOrder === 'asc' ? valA - valB : valB - valA;
        } else if (currentDivSortField === 'amount_krw') {
          valA = Number(a.amount_krw || 0);
          valB = Number(b.amount_krw || 0);
          return currentDivSortOrder === 'asc' ? valA - valB : valB - valA;
        }
        return 0;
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

      // ACCOUNTS 섹션의 등록된 계좌 목록 드롭다운 및 데이터리스트 채우기
      const accounts = app.dashboard?.accounts || [];
      const acctSel = app.$("#dividendAccountSelect");
      if (acctSel) {
        acctSel.innerHTML = '<option value="">-- 직접 입력 또는 등록된 계좌 선택 --</option>' +
          accounts.map(a => `
        <option value="${app.html(a.id)}" data-broker="${app.html(a.broker)}" data-name="${app.html(a.name)}" data-owner="${app.html(a.owner || '모두')}">
          [${app.html(a.broker)}] ${app.html(a.name)} (${app.html(a.owner || '모두')})
        </option>
      `).join('');

        const matchedAcct = accounts.find(a => record?.account_id && a.id === record.account_id)
          || accounts.find(a => record?.destination_account_id && a.id === record.destination_account_id)
          || accounts.find(a => record?.broker && a.broker === record.broker && record?.account_name && a.name === record.account_name);
        acctSel.value = matchedAcct ? matchedAcct.id : "";
      }

      const acctDatalist = app.$("#divAccountDatalist");
      if (acctDatalist) {
        const uniqueNames = [...new Set(accounts.map(a => a.name).filter(Boolean))];
        acctDatalist.innerHTML = uniqueNames.map(name => `<option value="${app.html(name)}"></option>`).join('');
      }

      app.populateStockDatalists();
      app.attachStockAutoFill("dividendRecordForm", updateDivFormFields);
      app.setupAutoAdvancingDateInput("#divSplitDateWrap");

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
      ++dividendTaxPreviewRevision;
      if (!form.dataset.taxEstimateBound) {
        form.dataset.taxEstimateBound = 'true';
        form.addEventListener('input', scheduleDividendTaxPreview);
        form.addEventListener('change', scheduleDividendTaxPreview);
      }

      if (record && record.fx_rate) {
        if (fxEl) fxEl.value = record.fx_rate;
      } else {
        const historicalFx = await fetchHistoricalFxRate(targetDate);
        if (fxEl) fxEl.value = historicalFx;
      }

      // 날짜 변경 시 해당 일자의 과거 환율 자동 조회
      if (dateEl && !dateEl.dataset.fxBound) {
        dateEl.dataset.fxBound = "true";
        dateEl.addEventListener("change", async () => {
          if (form.currency.value === "USD") {
            const rate = await fetchHistoricalFxRate(dateEl.value);
            if (form.fx_rate) form.fx_rate.value = rate;
            updateDivFormFields();
          }
        });
      }

      updateDivFormFields();
      dlg.showModal();
      scheduleDividendTaxPreview();
    }

    let dividendTaxPreviewTimer = null;
    let dividendTaxPreviewRevision = 0;
    function dividendRecordTaxInputs(form) {
      const selected = form.elements.namedItem('capital_dividend_mode')?.value || 'AUTO';
      const values = {capital_dividend_mode: selected === 'HIGH_DIVIDEND' ? 'MANUAL_OFF' : selected,
        high_dividend_mode: selected === 'HIGH_DIVIDEND' ? 'MANUAL_ON' : 'MANUAL_OFF'};
      for (const key of ['gross_amount', 'tax', 'estimated_tax_rate', 'capital_exempt_amount', 'high_dividend_amount']) {
        const value = form.elements.namedItem(key)?.value;
        values[key] = value == null || value === '' ? null : Number(value) / (key === 'estimated_tax_rate' ? 100 : 1);
      }
      return values;
    }
    function scheduleDividendTaxPreview() {
      clearTimeout(dividendTaxPreviewTimer);
      const revision = ++dividendTaxPreviewRevision;
      const form = document.getElementById('dividendRecordForm');
      const output = document.getElementById('divRecordTaxPreview');
      if (!form || !output) return;
      output.textContent = '예상 금액 계산 중…';
      dividendTaxPreviewTimer = setTimeout(async () => {
        const values = Object.fromEntries(new FormData(form));
        const payload = {...values, ...dividendRecordTaxInputs(form), amount: Number(values.amount || 0),
          fee: form._taxRecord?.fee ?? 0, fx_rate: Number(values.fx_rate || 1),
          ...(form._taxRecord?.event_identity ? {event_identity: form._taxRecord.event_identity} : {})};
        try {
          const result = await app.api('/api/actual-dividends/estimate', {method:'POST',
            headers:{'Content-Type':'application/json'}, body:JSON.stringify(payload)});
          if (revision !== dividendTaxPreviewRevision || !form.closest('dialog')?.open) return;
          const fmt = value => Number(value).toLocaleString('ko-KR', {maximumFractionDigits:values.currency === 'USD' ? 2 : 0});
          output.textContent = `${result.tax_type_label} · ${result.estimated ? '예상 ' : ''}세전 ${fmt(result.gross_amount)} / 세금 ${fmt(result.tax)} ${values.currency} · 자산관리용 추정${result.high_dividend_qualification?.status === 'official_qualified' ? ` · 공식 고배당기업 근거 (${result.high_dividend_qualification.business_year ?? '연도 미확인'} 사업연도)` : result.high_dividend_selected ? ' · 공식 자격 미확인' : ''}`;
        } catch (_) {
          if (revision === dividendTaxPreviewRevision) output.textContent = '예상 계산을 불러오지 못했습니다. 실제 입금액은 그대로 저장할 수 있습니다.';
        }
      }, 350);
    }

    function updateDivFormFields() {
      const form = document.getElementById("dividendRecordForm");
      if (!form) return;
      const isUsd = form.currency.value === "USD";
      const fxField = document.getElementById("fxRateField");
      const krwField = document.getElementById("amountKrwField");
      if (fxField) fxField.style.display = isUsd ? "flex" : "none";
      if (krwField) krwField.style.display = isUsd ? "flex" : "none";

      const amt = Number(form.amount.value || 0);
      const fx = Number(form.fx_rate.value || (app.dashboard?.fx_rates?.USD) || 1385.0);
      const original = form._taxRecord;
      if (original && Number(original.amount) === amt && original.currency === form.currency.value
          && (!isUsd || Number(original.fx_rate) === fx)) {
        form.amount_krw.value = original.amount_krw;
        return;
      }
      if (isUsd) {
        form.amount_krw.value = Math.round(amt * fx);
      } else {
        form.amount_krw.value = Math.round(amt);
      }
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
      if (currentDivSortField === sortField) {
        currentDivSortOrder = currentDivSortOrder === 'asc' ? 'desc' : 'asc';
      } else {
        currentDivSortField = sortField;
        currentDivSortOrder = (sortField === 'name' || sortField === 'owner') ? 'asc' : 'desc';
      }
      renderActualDividendDetail(selectedDividendMonth, window.WealthUnifiedTimeseries?.getDetail('dividend') || null);
    }

    function refreshDividends(divRefreshBtn) {
      app.action(divRefreshBtn, () => app.api("/api/refresh-prices", { method: "POST" }), async () => {
        await app.loadDashboard();
        await app.loadMarkets();
        await loadDividends(app.currentOwner);
      });
    }

    function switchDividendMode(divModeTab) {
      document.querySelectorAll('#dividendModeTabs .heatmap-tab').forEach(t => t.classList.remove('active'));
      divModeTab.classList.add('active');
      currentDividendMode = divModeTab.dataset.divMode || 'actual';
      const refreshBtn = app.$("#refreshDividendBtn");
      const addBtn = app.$("#addDividendBtn");
      const importBtn = app.$("#importDividendBtn");
      const clearBtn = app.$("#clearAllDividendBtn");
      const incomeSection = app.$("#tossWtsIncomeSection");
      if (incomeSection) {
        incomeSection.style.display = currentDividendMode === 'actual' ? 'flex' : 'none';
      }
      // A mode change supersedes an in-flight actual-chart navigation, too.
      // Estimated mode can activate immediately; actual mode keeps its controls
      // available while preparing a scoped unified frame.
      void app.setIncomeTab('dividend', {updateHash:false});

      if (currentDividendMode === 'estimated') {
        if (refreshBtn) refreshBtn.style.display = 'inline-block';
        if (addBtn) addBtn.style.display = 'none';
        if (importBtn) importBtn.style.display = 'none';
        if (clearBtn) clearBtn.style.display = 'none';
        void loadDividends(app.currentOwner, {reuse:true});
      } else {
        if (refreshBtn) refreshBtn.style.display = 'none';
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
      if (confirm("정말로 모든 실제 배당금 기록을 일괄 삭제하시겠습니까?\n삭제된 내역은 복구할 수 없습니다.")) {
        const btn = app.$("#clearAllDividendBtn");
        app.action(btn, () => app.api("/api/actual-dividends/clear", { method: "POST" }),
          () => refreshClearedIncome('dividend'));
      }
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
      if (!confirm(`'${label}' 배당 내역을 삭제할까요?`)) return;
      const savedScrollY = window.scrollY || window.pageYOffset || 0;
      const divDetailWrap = document.querySelector("#dividendMonthlyDetail .div-detail-grid, #dividendMonthlyDetail .detail-table-wrap");
      const savedTableScroll = divDetailWrap ? divDetailWrap.scrollTop : 0;
      try {
        const res = await app.api(`/api/actual-dividends/${rId}`, { method: 'DELETE' });
        app.toast(res.message || '삭제되었습니다.');
        await window.loadActualDividends(app.currentOwner);
        await app.updateOverviewCardsAllTime(app.currentOwner);
        window.scrollTo({ top: savedScrollY, behavior: "instant" });
        requestAnimationFrame(() => {
          window.scrollTo({ top: savedScrollY, behavior: "instant" });
          const newWrap = document.querySelector("#dividendMonthlyDetail .div-detail-grid, #dividendMonthlyDetail .detail-table-wrap");
          if (newWrap && savedTableScroll > 0) newWrap.scrollTop = savedTableScroll;
        });
      } catch (err) {
        app.toast(err.message, true);
      }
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
      const divImportForm = document.getElementById("dividendImportForm");
      if (divImportForm) {
        divImportForm.addEventListener("submit", async (e) => {
          e.preventDefault();
          const fileInput = document.getElementById("divImportFileInput");
          if (!fileInput || !fileInput.files.length) {
            app.toast("가져올 엑셀 또는 CSV 파일을 선택하세요.", true);
            return;
          }
          const formData = new FormData();
          formData.append("file", fileInput.files[0]);

          try {
            const res = await app.api("/api/import-dividends", {
              method: "POST",
              body: formData,
            });
            divImportForm.closest("dialog")?.close();
            fileInput.value = "";
            app.toast(res.message || "배당금 내역을 성공적으로 가져왔습니다.");
            await window.loadActualDividends(app.currentOwner);
            await app.updateOverviewCardsAllTime(app.currentOwner);
          } catch (err) {
            app.toast(err.message || "배당 파일 처리 실패", true);
          }
        });
      }
    }

    function bindEstimatedTooltip() {
      window.addEventListener('wealth:unified-ready', () => attachEstimatedDividendTooltip());
    }

    function bindDividendYearSelect() {
      // 배당 연도 셀렉트 변경 이벤트
      document.getElementById("dividendYearSelect")?.addEventListener("change", (e) => {
        window.WealthUnifiedTimeseries?.clearDetail('dividend', {render:false});
        selectedDividendYear = e.target.value;
        selectedDividendMonth = null;
        window.loadActualDividends(app.currentOwner, selectedDividendYear);
      });
    }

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
