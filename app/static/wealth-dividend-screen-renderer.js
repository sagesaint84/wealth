(() => {
  'use strict';
  function create({app, state, forecastSchedule, syncDividendMonthNavUI, loadForecastActualTotal,
    selectDividendBar, sortIncomeDetailRows, resetActualRead}) {
    let forecastDrawGeneration = 0;
    function renderDividends(data) {
      const generation = ++forecastDrawGeneration;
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
      const breakdown = window.WealthDividendScreenModel.forecastBreakdown(
        schedule, data.dividend_intelligence?.instruments || []);
      const totalAnnual = schedule.reduce((sum, row) => sum + row.total_krw, 0);
      const totalAnnualUsd = fxUsd > 0 ? totalAnnual / fxUsd : 0;
      const evaluation = Number(data.total_evaluation_krw || 0);
      const yieldRate = evaluation > 0 ? totalAnnual / evaluation * 100 : 0;
      window.WealthDividendSummaryView.renderTexts({
        divCardLabel1:'향후 12개월 예상 배당금', divCardLabel2:`${state.year === 'all' ? '전체 기간' : state.year + '년'} 실제 배당금`,
        divCardLabel3:'분리과세 대상 예상', divCardLabel4:'일반 예상 배당금',
        divMonthlyAvg:app.money(breakdown.high), divMonthlyAvgSub:'공시 기준 · 신청 가정',
        divPayingCount:app.money(breakdown.general), divTotalHoldings:breakdown.pending > 0
          ? `공시 확인 대기 ${app.money(breakdown.pending)} 제외` : '향후 12개월 · 원화 환산',
        divYieldSub:'선택 연도 실제 입금 기준',
      });
      app.$("#divTotalAnnual").textContent = app.money(totalAnnual);
      app.$("#divTotalAnnualUsd").textContent = `$${app.number(totalAnnualUsd, 2)} 환산 포함`;
      loadForecastActualTotal();
      // 핵심 요약 패널의 예상 연간 배당금 갱신
      app.$("#summaryEstimatedDividend") && (app.$("#summaryEstimatedDividend").textContent = `향후 12개월 예상 배당금 ${app.money(totalAnnual)} (${app.number(yieldRate, 2)}%)`);

      const drawForecast = () => {
        if (state.mode !== 'estimated' || generation !== forecastDrawGeneration) return;
        window.WealthUnifiedTimeseries?.renderForecast(
          app.$('#dividendBarChartWrap'), schedule, state.month,
          month => selectDividendBar({dataset:{month:String(month)}})
        );
      };
      if (window.WealthUnifiedTimeseries) drawForecast();
      else window.addEventListener('wealth:unified-ready', drawForecast, {once:true});

      renderMonthlyDividendDetail(state.month, data);
    }

    function attachEstimatedDividendTooltip(data = state.estimated) {
      if (state.mode !== 'estimated' || !data) return;
      const host = document.getElementById('dividendBarChartWrap');
      if (!host) return;
      window.WealthUnifiedTimeseries?.installAmountTooltip(host,
        forecastSchedule(data).map(item => ({key:item.period, total:item.total_krw})),
        bucket => [['예상 배당', bucket.total]]);
    }

    function renderMonthlyDividendDetail(month = null, data = state.estimated) {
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
      resetActualRead();
      const preview = document.getElementById('tossIncomeForecastDetail');
      if (preview && preview.dataset.owner !== app.currentOwner) {
        preview.hidden = true;
        preview.replaceChildren();
      }
      globalThis.WealthStartup?.count('render');
      if (!data) return;
      syncDividendMonthNavUI();
      const isAllYears = (state.year === "all" || state.year === "전체");

      const scope = window.WealthDateScope?.get('dividend');
      const allRecords = window.WealthDividendSummaryView.selectDividendRecords(
        data.records, state.year, app.currentOwner);
      let filteredRecords = scope ? allRecords.filter(r => window.WealthDateScope.contains(scope,r.date)) : allRecords;
      if (!scope && !isAllYears && state.month) {
        filteredRecords = allRecords.filter(r => String(r.date || '').startsWith(`${state.year}-${String(state.month).padStart(2, '0')}`));
      }
      const periodLabel = scope ? window.WealthDateScope.label(scope) : isAllYears ? '전체 기간' : `${state.year}년`;
      const monthLabel = !scope && !isAllYears && state.month ? `${state.month}월` : '';
      const texts = window.WealthDividendScreenModel.actualSummary({
        records: allRecords, filteredRecords, periodLabel, monthLabel, money: app.money,
        yearLabel: isAllYears ? '전체 기간' : `${state.year}년`,
      });
      window.WealthDividendSummaryView.renderActual({ $: app.$, texts, periodLabel });

      renderActualDividendDetail(state.month, window.WealthUnifiedTimeseries?.getDetail('dividend') || null);
    }

    function renderActualDividendDetail(month = null, bucketDetail = null) {
      const container = app.$("#dividendMonthlyDetail");
      if (!container || (!state.actual && !bucketDetail)) return;
      const detailMoney = window.WealthFormat.createCurrencyFormatter('KRW', app.money);
      const scope = window.WealthDateScope?.get('dividend');
      const prepared = window.WealthActualDividendDetailView.actualRows(state.actual, bucketDetail,
        month, state.year, scope, window.WealthDateScope);
      const {items, dividendCount, interestCount, sumKrw} = prepared;
      const enriched = new Map((state.actual?.records || []).map(r => [String(r.id), r]));
      for (let i = 0; i < items.length; i++) {
        const record = enriched.get(String(items[i].id));
        if (record) items[i] = {...items[i], tax_estimate:record.tax_estimate,
          high_dividend_status:record.high_dividend_status, high_dividend_reason:record.high_dividend_reason};
      }
      month = prepared.month;
      bucketDetail = prepared.bucketDetail;
      const period = bucketDetail?.scopeLabel || (bucketDetail?.key ? window.WealthUnifiedTimeseries.bucketHeading(bucketDetail.key, bucketDetail.mode)
        : month ? `${state.year && state.year !== 'all' ? `${state.year}년 ` : ''}${month}월` : '전체');
      const title = `📅 ${period} 실제 배당·이자 내역 (배당 ${dividendCount}건 · 이자 ${interestCount}건 · 합계 ${detailMoney(sumKrw)})`;
      sortIncomeDetailRows(items, state.sortField, state.sortOrder, (a, b, ascending) => {
        if (state.sortField !== 'amount' && state.sortField !== 'amount_krw') return 0;
        const delta = Number(a[state.sortField] || 0) - Number(b[state.sortField] || 0);
        return ascending ? delta : -delta;
      });
      window.WealthActualDividendDetailView.render({
        container, title, items, month, hasBucketDetail: Boolean(bucketDetail),
        currentDivSortField:state.sortField, currentDivSortOrder:state.sortOrder, html: app.html, money: detailMoney, number: app.number,
      });
    }

    return Object.freeze({renderDividends, attachEstimatedDividendTooltip, renderMonthlyDividendDetail,
      renderActualDividends, renderActualDividendDetail});
  }
  window.WealthDividendScreenRenderer = Object.freeze({create});
})();
