(() => {
  'use strict';
  function renderCards({app, realEstateView, PROPERTY_TYPE_LABELS, currentRealEstateSubtab,
    displayList, filteredSold, loanMap, o}) {
      const grid = app.$("#realEstateGrid");
      if (!grid) return;

      if (currentRealEstateSubtab === 'sold') {
        if (!filteredSold.length) {
          grid.innerHTML = realEstateView.emptySold();
          return;
        }

        grid.innerHTML = filteredSold.map(sold => {
          const shareRatio = sold._shareRatio || 1.0;
          const isPartial = shareRatio < 0.999;
          const rawPurch = Number(sold.purchase_price) || 0;
          const rawSell = Number(sold.sell_price) || 0;
          const rawExp = Number(sold.expenses) || 0;
          const rawPnl = Number(sold.pnl_krw != null ? sold.pnl_krw : sold.pnl) || 0;

          const purch = isPartial ? rawPurch * shareRatio : rawPurch;
          const sell = isPartial ? rawSell * shareRatio : rawSell;
          const exp = isPartial ? rawExp * shareRatio : rawExp;
          const pnl = isPartial ? rawPnl * shareRatio : rawPnl;

          const profitSign = pnl >= 0 ? "+" : "";
          const profitColor = pnl > 0 ? "#42d5a3" : (pnl < 0 ? "#f43f5e" : "#94a3b8");
          const profitRate = purch > 0 ? ((pnl / purch) * 100).toFixed(1) : null;

          const titleName = sold.clean_name || (sold.name || '부동산').replace('[부동산]', '').trim() || '부동산 매도';
          const ownerBadgeText = sold.is_joint_ownership
            ? (isPartial ? `🤝 ${o} ${(shareRatio * 100).toFixed(0)}% (공동명의)` : `🤝 ${sold.owner}`)
            : (sold.owner || '모두');

          return realEstateView.soldCard({ sold, ownerBadgeText, titleName, purch, isPartial, rawPurch, sell, rawSell, exp, rawExp, profitColor, profitSign, pnl, profitRate });
        }).join("");
        return;
      }

      if (!displayList.length) {
        grid.innerHTML = realEstateView.emptyProperties();
        return;
      }

      const today = new Date();
      today.setHours(0, 0, 0, 0);

      grid.innerHTML = displayList.map(re => {
        const pType = re.property_type || 'own';
        const typeLabel = PROPERTY_TYPE_LABELS[pType] || "부동산";
        const typeBadgeClass = pType === 'own' ? 'badge-own' : (pType === 'rental' ? 'badge-rental' : 'badge-lease');
        const shareRatio = re._shareRatio || 1.0;
        const isPartial = shareRatio < 0.999;

        const rawPurch = Number(re.purchase_price || 0);
        const rawCurr = Number(re.current_price || 0);
        const rawDep = Number(re.deposit_amount || 0);
        const rawRent = Number(re.monthly_rent || 0);

        const purch = isPartial ? rawPurch * shareRatio : rawPurch;
        const curr = isPartial ? rawCurr * shareRatio : rawCurr;
        const dep = isPartial ? rawDep * shareRatio : rawDep;
        const rent = isPartial ? rawRent * shareRatio : rawRent;

        const profit = (pType !== 'lease' && purch > 0) ? (curr - purch) : 0;
        const profitRate = (pType !== 'lease' && purch > 0) ? ((profit / purch) * 100).toFixed(1) : "0.0";
        const profitSign = profit >= 0 ? "+" : "";
        const profitColor = profit >= 0 ? "#42d5a3" : "#f43f5e";

        let dDayText = "";
        if (re.expiry_date) {
          try {
            const expDt = new Date(re.expiry_date.substring(0, 10));
            const diffDays = Math.round((expDt - today) / (1000 * 60 * 60 * 24));
            dDayText = diffDays <= 0 ? "만기 경과" : `만기 D-${diffDays}`;
          } catch (e) {}
        }

        const connectedLoanItems = (re.linked_loan_ids || []).map(lid => loanMap.get(lid)).filter(Boolean);
        const linkedLoanTotalBal = connectedLoanItems.reduce((acc, l) => acc + Number(l.current_balance || 0) * shareRatio, 0);
        const linkedLoanTotalInterest = connectedLoanItems.reduce((acc, l) => acc + (Number(l.monthly_interest) || Number(l.calc?.monthly_interest) || 0) * shareRatio, 0);

        let netEquity = 0;
        if (pType === 'own') {
          netEquity = curr - linkedLoanTotalBal;
        } else if (pType === 'rental') {
          netEquity = curr - (dep + linkedLoanTotalBal);
        } else {
          netEquity = dep - linkedLoanTotalBal;
        }

        const pyungText = re.exclusive_area > 0 ? ` (약 ${(re.exclusive_area / 3.3058).toFixed(1)}평)` : '';

        // 네이버 부동산 검색 링크: 동·호수를 제외한 깨끗한 단지명으로 검색
        const cleanSearchKeyword = (re.name || '').replace(/\s*\d+[-~_동호].*$/i, '').trim() || re.name || re.address || '';
        const naverLandUrl = `https://m.land.naver.com/search/result/${encodeURIComponent(cleanSearchKeyword)}`;

        // 카드 타이틀에 동·호수 결합 표시
        const titleHtml = realEstateView.title({ re });

        // 소유자 배지 라벨
        const ownerBadgeText = re.is_joint_ownership
          ? (isPartial ? `🤝 ${o} ${(shareRatio * 100).toFixed(0)}% (공동명의)` : `🤝 ${re.owner}`)
          : (re.owner || '모두');

        return realEstateView.propertyCard({ re, typeBadgeClass, typeLabel, ownerBadgeText, dDayText, titleHtml, pType, naverLandUrl, cleanSearchKeyword, isPartial, o, purch, rawPurch, curr, rawCurr, profitColor, profitSign, profit, profitRate, dep, rawDep, rent, pyungText, connectedLoanItems, linkedLoanTotalBal, linkedLoanTotalInterest, netEquity });
      }).join("");
  }
  window.WealthRealEstateCardRenderer = {renderCards};
})();
