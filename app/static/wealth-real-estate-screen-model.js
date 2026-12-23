(() => {
  'use strict';
  function buildScreen({owner, currentOwner, rawRealEstates, rawSoldRealEstates, loans, currentRealEstateSubtab}) {
      const o = owner || currentOwner || '모두';
      const filtered = [];

      rawRealEstates.forEach(r => {
        const ownerships = (r.ownerships && r.ownerships.length)
          ? r.ownerships
          : [{ owner: r.owner || '모두', ratio: 100 }];

        let share = 1.0;
        if (o !== '모두') {
          let matched = ownerships.find(x => x.owner === o);
          if (!matched && r.owner && r.owner.includes(o)) {
            const m = r.owner.match(new RegExp(`${o}\\s*([0-9.]+)%`));
            if (m) {
              share = parseFloat(m[1]) / 100;
            } else {
              share = 0.5;
            }
          } else if (matched && matched.ratio > 0) {
            share = (matched.ratio || 100) / 100;
          } else {
            return;
          }
        }
        const clone = Object.assign({}, r, { _shareRatio: share });
        filtered.push(clone);
      });

      // 매도 부동산 목록 소유자 필터링
      const filteredSold = [];
      rawSoldRealEstates.forEach(s => {
        let share = 1.0;
        if (o !== '모두') {
          const ownerships = (s.ownerships && s.ownerships.length)
            ? s.ownerships
            : [{ owner: s.owner || '모두', ratio: 100 }];
          let matched = ownerships.find(x => x.owner === o);
          if (!matched && s.owner && s.owner.includes(o)) {
            const m = s.owner.match(new RegExp(`${o}\\s*([0-9.]+)%`));
            if (m) {
              share = parseFloat(m[1]) / 100;
            } else {
              share = 0.5;
            }
          } else if (matched && matched.ratio > 0) {
            share = (matched.ratio || 100) / 100;
          } else if (s.owner === o) {
            share = 1.0;
          } else {
            return;
          }
        }
        const clone = Object.assign({}, s, { _shareRatio: share });
        filteredSold.push(clone);
      });

      const ownList = filtered.filter(r => (r.property_type || 'own') === 'own');
      const rentalList = filtered.filter(r => r.property_type === 'rental');
      const leaseList = filtered.filter(r => r.property_type === 'lease');

      const totalREVal = ownList.concat(rentalList).reduce((sum, r) => sum + ((Number(r.current_price) || 0) * (r._shareRatio || 1.0)), 0);
      const totalPurchaseVal = ownList.concat(rentalList).reduce((sum, r) => sum + ((Number(r.purchase_price) || 0) * (r._shareRatio || 1.0)), 0);
      const totalProfit = totalPurchaseVal > 0 ? (totalREVal - totalPurchaseVal) : 0;
      const totalProfitRate = totalPurchaseVal > 0 ? ((totalProfit / totalPurchaseVal) * 100).toFixed(1) : "0.0";

      const totalTenantDeposit = leaseList.reduce((sum, r) => sum + ((Number(r.deposit_amount) || 0) * (r._shareRatio || 1.0)), 0);
      const totalLandlordDeposit = rentalList.reduce((sum, r) => sum + ((Number(r.deposit_amount) || 0) * (r._shareRatio || 1.0)), 0);

      let totalLinkedLoanBalance = 0;
      const loanMap = new Map();
      loans.forEach(l => loanMap.set(l.id, l));

      filtered.forEach(r => {
        (r.linked_loan_ids || []).forEach(lid => {
          const l = loanMap.get(lid);
          if (l) totalLinkedLoanBalance += ((Number(l.current_balance) || 0) * (r._shareRatio || 1.0));
        });
      });

      const totalREDebt = totalLandlordDeposit + totalLinkedLoanBalance;

      // 매도 부동산 총 실현손익, 양도가, 취득가 계산
      const totalSoldPnl = filteredSold.reduce((sum, s) => sum + ((Number(s.pnl_krw != null ? s.pnl_krw : s.pnl) || 0) * (s._shareRatio || 1.0)), 0);
      const totalSoldPurch = filteredSold.reduce((sum, s) => sum + ((Number(s.purchase_price) || 0) * (s._shareRatio || 1.0)), 0);
      const totalSoldSell = filteredSold.reduce((sum, s) => sum + ((Number(s.sell_price) || 0) * (s._shareRatio || 1.0)), 0);
      const soldProfitRate = totalSoldPurch > 0 ? ((totalSoldPnl / totalSoldPurch) * 100).toFixed(1) : "0.0";

      const summary = {o, totalREVal, ownList, rentalList, totalPurchaseVal, totalTenantDeposit,
        totalProfit, totalProfitRate, totalREDebt, totalLinkedLoanBalance, totalLandlordDeposit,
        totalSoldPnl, totalSoldPurch, soldProfitRate, filteredSold, filtered, leaseList, currentRealEstateSubtab};
      let displayList = filtered;
      if (currentRealEstateSubtab === 'own') {
        displayList = ownList;
      } else if (currentRealEstateSubtab === 'rental') {
        displayList = rentalList;
      } else if (currentRealEstateSubtab === 'lease') {
        displayList = leaseList;
      } else if (currentRealEstateSubtab === 'sold') {
        displayList = filteredSold;
      }

      return {summary, displayList, filteredSold, loanMap, o};
  }
  window.WealthRealEstateScreenModel = {buildScreen};
})();
