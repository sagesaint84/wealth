(() => {
  'use strict';

  function create({ app, assetRecordsScreenController, taxAccountsView, getFilter, setFilter, getSort }) {
    function renderTaxAccountHoldings(owner = app.currentOwner, previewData = null) {
      let currentTaxAccountFilter = getFilter();
      const { taxHoldingSortField, taxHoldingSortOrder } = getSort();
      assetRecordsScreenController.enterTaxMode();
      const o = owner || app.currentOwner || '모두';
      const curData = previewData || app.dashboard || app.rawDashboard || {};
      const allAccounts = curData.accounts || [];
      const allHoldings = curData.holdings || [];

      // 1. IRP, 연금저축, ISA 계좌 필터링
      const taxAccounts = allAccounts.filter(a => {
        if (!app.isTaxAdvantagedAccount(a)) return false;
        if (o !== '모두' && (a.owner || '모두') !== o) return false;
        return true;
      });

      const taxAccountIds = new Set(taxAccounts.map(a => a.id));
      const taxAccountMap = new Map(taxAccounts.map(a => [a.id, a]));

      // 2. 해당 계좌들에 속한 보유종목 필터링 및 메타데이터 연결
      const taxHoldings = [];
      allHoldings.forEach(h => {
        let matchedAccount = null;
        if (h.account_id && taxAccountIds.has(h.account_id)) {
          matchedAccount = taxAccountMap.get(h.account_id);
        } else {
          matchedAccount = taxAccounts.find(a =>
            a.name === h.account_name &&
            (a.broker === h.broker || !h.broker) &&
            (a.owner || '모두') === (h.owner || '모두')
          );
        }
        if (!matchedAccount) return;
        if (o !== '모두' && (h.owner || matchedAccount.owner || '모두') !== o) return;

        h._matchedAccountId = matchedAccount.id;
        h._matchedAccount = matchedAccount;
        h._taxCategory = app.getTaxCategory(matchedAccount);
        taxHoldings.push(h);
      });

      // 카테고리별 분리
      const isaAccounts = taxAccounts.filter(a => app.getTaxCategory(a) === 'isa');
      const irpAccounts = taxAccounts.filter(a => app.getTaxCategory(a) === 'irp');
      const pensionAccounts = taxAccounts.filter(a => app.getTaxCategory(a) === 'pension_savings');

      const isaHoldings = taxHoldings.filter(h => h._taxCategory === 'isa');
      const irpHoldings = taxHoldings.filter(h => h._taxCategory === 'irp');
      const pensionHoldings = taxHoldings.filter(h => h._taxCategory === 'pension_savings');

      // 통계 및 예수금 계산 헬퍼
      const calcHoldingStats = (list) => {
        const market = list.reduce((sum, h) => sum + (Number(h.market_value_krw) || ((Number(h.quantity) || 0) * (Number(h.current_price) || 0))), 0);
        const cost = list.reduce((sum, h) => sum + (Number(h.cost_value_krw) || ((Number(h.quantity) || 0) * (Number(h.avg_price) || 0))), 0);
        const profit = market - cost;
        const profitRate = cost > 0 ? (profit / cost) * 100 : 0;
        return { market, cost, profit, profitRate };
      };

      const getAccountCash = (acct) => {
        return window.WealthDashboardOwnerModel.accountCashKrw(
          acct, curData.fx_rates || {}
        ) ?? 0;
      };

      // 전체 통계
      const allStats = calcHoldingStats(taxHoldings);
      const allCash = taxAccounts.reduce((sum, a) => sum + getAccountCash(a), 0);
      const allTotalMarket = allStats.market + allCash;
      const pensionTaxBenefits = app.calculateOwnerYearPensionTaxBenefits(taxAccounts);
      const allCumulativeTaxSaved = pensionTaxBenefits.cumulative.taxSaved;

      // 카테고리별 통계
      const isaStats = calcHoldingStats(isaHoldings);
      const isaCash = isaAccounts.reduce((sum, a) => sum + getAccountCash(a), 0);
      const isaTotalMarket = isaStats.market + isaCash;

      const irpStats = calcHoldingStats(irpHoldings);
      const irpCash = irpAccounts.reduce((sum, a) => sum + getAccountCash(a), 0);
      const irpTotalMarket = irpStats.market + irpCash;
      const irpCumulativeTaxSaved = pensionTaxBenefits.cumulative.irpTaxSaved;

      const pensionStats = calcHoldingStats(pensionHoldings);
      const pensionCash = pensionAccounts.reduce((sum, a) => sum + getAccountCash(a), 0);
      const pensionTotalMarket = pensionStats.market + pensionCash;
      const pensionCumulativeTaxSaved = pensionTaxBenefits.cumulative.pensionTaxSaved;

      // 현재 필터 유효성 검사 (계좌 ID가 현재 가족 구성원 계좌에 없는 경우 'all'로 리셋)
      if (currentTaxAccountFilter.startsWith('acc_')) {
        const accId = currentTaxAccountFilter.replace('acc_', '');
        if (!taxAccountIds.has(accId)) {
          currentTaxAccountFilter = 'all';
          setFilter(currentTaxAccountFilter);
        }
      }

      // 선택된 필터에 따른 표시 대상 보유종목 및 예수금 결정
      let filteredHoldings = [];
      let filterAccountCount;
      let targetAcc;
      let currentFilterCash = 0;

      if (currentTaxAccountFilter === 'isa') {
        filteredHoldings = isaHoldings;
        filterAccountCount = isaAccounts.length;
        currentFilterCash = isaCash;
      } else if (currentTaxAccountFilter === 'irp') {
        filteredHoldings = irpHoldings;
        filterAccountCount = irpAccounts.length;
        currentFilterCash = irpCash;
      } else if (currentTaxAccountFilter === 'pension_savings') {
        filteredHoldings = pensionHoldings;
        filterAccountCount = pensionAccounts.length;
        currentFilterCash = pensionCash;
      } else if (currentTaxAccountFilter.startsWith('acc_')) {
        const accId = currentTaxAccountFilter.replace('acc_', '');
        targetAcc = taxAccountMap.get(accId);
        filteredHoldings = taxHoldings.filter(h => h._matchedAccountId === accId);
        if (targetAcc) currentFilterCash = getAccountCash(targetAcc);
      } else {
        currentTaxAccountFilter = 'all';
        setFilter(currentTaxAccountFilter);
        filteredHoldings = taxHoldings;
        currentFilterCash = allCash;
      }

      // 종목 단위 그룹화 (동일 종목을 보유한 계좌들을 하위에 나열)
      const groups = new Map();
      filteredHoldings.forEach((h) => {
        const key = `${h.code || ''}|${h.currency || 'KRW'}|${h.name || ''}`;
        const group = groups.get(key) || {
          code: h.code || '',
          name: h.name || '',
          market: h.market || '',
          currency: h.currency || 'KRW',
          sector: h.sector || '기타',
          current_price: Number(h.current_price || 0),
          day_change_rate: Number(h.day_change_rate || 0),
          quantity: 0,
          market_value_krw: 0,
          cost_value_krw: 0,
          profit_krw: 0,
          items: [],
        };
        const qty = Number(h.quantity || 0);
        const curPrice = Number(h.current_price || 0);
        const avgPrice = Number(h.avg_price || 0);
        const marketVal = Number(h.market_value_krw) || (qty * curPrice);
        const costVal = Number(h.cost_value_krw) || (qty * avgPrice);
        const profitVal = Number(h.profit_krw) || (marketVal - costVal);

        group.quantity += qty;
        group.market_value_krw += marketVal;
        group.cost_value_krw += costVal;
        group.profit_krw += profitVal;
        group.items.push(h);
        groups.set(key, group);
      });

      let sortedGroups = [...groups.values()].map((item) => {
        const rate = item.cost_value_krw ? (item.profit_krw / item.cost_value_krw) * 100 : 0;
        return { ...item, return_rate: rate };
      });

      // 정렬 적용 (종목명, 섹터, 수량, 평가금액, 손익, 수익률, 등락률)
      sortedGroups.sort((a, b) => {
        let valA = a[taxHoldingSortField];
        let valB = b[taxHoldingSortField];

        if (taxHoldingSortField === 'name' || taxHoldingSortField === 'sector') {
          valA = String(valA || '').toLowerCase();
          valB = String(valB || '').toLowerCase();
          return taxHoldingSortOrder === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
        }
        valA = Number(valA || 0);
        valB = Number(valB || 0);
        return taxHoldingSortOrder === 'asc' ? valA - valB : valB - valA;
      });

      const filteredStats = calcHoldingStats(filteredHoldings);
      const filteredTotalMarket = filteredStats.market + currentFilterCash;

      const filterLabels = taxAccountsView.describeFilter(currentTaxAccountFilter, filterAccountCount, targetAcc);
      assetRecordsScreenController.updateTaxToolbar(sortedGroups.length, filterLabels.filterBadgeName);
      const chartWrap = taxAccountsView.prepareScreen(app.$, {
        o, empty: !taxHoldings.length && allCash === 0,
      });
      if (!chartWrap) {
        document.querySelector('#recordsPanel .wealth-tax-projection-host')?.replaceChildren();
        return;
      }

      let holdingRowsData;
      if (!(!sortedGroups.length && currentFilterCash <= 0)) {
        holdingRowsData = sortedGroups.map(item => ({
          item,
          accounts: item.items.map(detail => {
            const account = detail._matchedAccount || taxAccountMap.get(detail.account_id) || {};
            return taxAccountsView.describeHoldingAccount(detail, account, o);
          }),
        }));
      }

      // 현재 필터(전체 / 카테고리 / 개별 계좌)의 누적 절세액 산출
      let taxBenefit = null;
      if (currentTaxAccountFilter === 'all') {
        taxBenefit = { kind: 'all', amount: allCumulativeTaxSaved };
      } else if (currentTaxAccountFilter === 'irp') {
        taxBenefit = { kind: 'irp', amount: irpCumulativeTaxSaved };
      } else if (currentTaxAccountFilter === 'pension_savings') {
        taxBenefit = { kind: 'pension', amount: pensionCumulativeTaxSaved };
      } else if (currentTaxAccountFilter === 'isa') {
        taxBenefit = { kind: 'isa' };
      } else if (currentTaxAccountFilter.startsWith('acc_')) {
        if (targetAcc) {
          const cat = app.getTaxCategory(targetAcc);
          const isDed = app.isAccountTaxDeductible(targetAcc);
          const targetTaxSaved = app.calcAccountCumulativeTaxSaved(targetAcc, taxAccounts);

          if (cat === 'isa') {
            taxBenefit = { kind: 'accountIsa' };
          } else if (isDed && targetTaxSaved > 0) {
            taxBenefit = { kind: 'account', amount: targetTaxSaved };
          } else if (!isDed) {
            taxBenefit = { kind: 'nonDeductible' };
          } else {
            taxBenefit = { kind: 'zero' };
          }
        }
      }

      taxAccountsView.renderChart(chartWrap, {
        ...filterLabels, sortedGroups, filteredTotalMarket, filteredStats, currentFilterCash, taxBenefit,
        taxHoldingSortField, taxHoldingSortOrder, holdingRowsData,
      });

      const taxBenefits = app.calculateOwnerYearPensionTaxBenefits(taxAccounts);
      const projectedBenefits = taxBenefits.current.byAccount;
      const projectionAccounts = taxAccounts.map(a => ({
        id: a.id, name: [a.broker, a.name, a.owner].filter(Boolean).join(' · '),
        owner: a.owner || '',
        isaTransferAmount: Number(a.isa_transfer_amount) || 0,
        isaTransferYear: Number(a.isa_transfer_year) || 0,
        annualDeposit: Number(a.annual_deposit) || 0,
        currentTaxSaved: projectedBenefits[String(a.id)]?.taxSaved || 0,
        nonDeductedPrincipal: (() => {
          const rows = Array.isArray(a.yearly_contributions) ? a.yearly_contributions : [];
          const deposited = rows.reduce((sum, row) => sum + Math.max(0, Number(row.deposit) || 0), 0);
          const eligible = taxBenefits.cumulative.byAccount[String(a.id)]?.eligibleContribution || 0;
          return Math.max(0, deposited - eligible);
        })(),
        kind: app.getTaxCategory(a), deductible: app.isAccountTaxDeductible(a),
        balance: calcHoldingStats(taxHoldings.filter(h => h._matchedAccountId === a.id)).market + getAccountCash(a)
      }));
      const recordsPanel = chartWrap.closest('#recordsPanel');
      let projectionHost = recordsPanel.querySelector('.wealth-tax-projection-host');
      if (!projectionHost) {
        projectionHost = document.createElement('div');
        projectionHost.className = 'wealth-tax-projection-host';
        recordsPanel.querySelector('.records-grid').after(projectionHost);
      }
      projectionHost.replaceChildren();
      window.WealthTaxProjection.mount(projectionHost, projectionAccounts);

      // 3. 좌측 사이드 패널: 절세계좌 카드 목록 렌더링
      taxAccountsView.renderCards(app.$, () => {
        const accountCards = taxAccounts.map(acct => {
          const acctHoldings = taxHoldings.filter(h => h._matchedAccountId === acct.id);
          const acctStats = calcHoldingStats(acctHoldings);
          const acctCash = getAccountCash(acct);
          const acctTotalMarket = acctStats.market + acctCash;
          const cat = app.getTaxCategory(acct);
          const isDed = app.isAccountTaxDeductible(acct);
          const isAcctActive = currentTaxAccountFilter === `acc_${acct.id}`;
          const acctSavedTax = app.calcAccountCumulativeTaxSaved(acct, taxAccounts);

          const taxRow = cat === 'isa' ? 'isa'
            : !isDed ? 'nonDeductible' : acctSavedTax > 0 ? 'deductible' : 'zero';

          return { isAcctActive, acct, cat, isDed, acctTotalMarket, acctStats, acctHoldings, acctCash, acctSavedTax, taxRow };
        });

        return {
          all: { isAllActive: currentTaxAccountFilter === 'all', taxHoldings, taxAccounts, allTotalMarket, allStats, allCash, allCumulativeTaxSaved },
          isa: { isIsaActive: currentTaxAccountFilter === 'isa', isaHoldings, isaAccounts, isaTotalMarket, isaStats, isaCash },
          irp: { isIrpActive: currentTaxAccountFilter === 'irp', irpHoldings, irpAccounts, irpTotalMarket, irpStats, irpCash, irpCumulativeTaxSaved },
          pension: { isPensionActive: currentTaxAccountFilter === 'pension_savings', pensionHoldings, pensionAccounts, pensionTotalMarket, pensionStats, pensionCash, pensionCumulativeTaxSaved },
          accountCards,
        };
      });
    }

    return Object.freeze({ renderTaxAccountHoldings });
  }

  window.WealthTaxAccountHoldingsController = Object.freeze({ create });
})();
