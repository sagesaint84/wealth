(() => {
  "use strict";

  function prepareBankingLists({
    rawSavingsAccounts, rawBankAccounts, rawLoanAccounts, owner, currentSavingsSubtab,
  }) {
    const filteredSavings = window.WealthDashboardOwnerModel.selectOwnedAccounts(rawSavingsAccounts, owner);
    const filteredBanks = window.WealthDashboardOwnerModel.selectOwnedAccounts(rawBankAccounts, owner);
    const filteredLoans = window.WealthDashboardOwnerModel.selectOwnedAccounts(rawLoanAccounts, owner);

    // 1) 자유통장 잔고 분리
    const positiveBanks = filteredBanks.filter(b => (Number(b.balance) || 0) >= 0);
    const minusDebtBanks = filteredBanks.filter(b => (Number(b.balance) || 0) < 0);

    // 2) 대출 탭에 표시할 마통 계좌: 실제 음수 잔고이거나 약정 한도(limit_amount > 0)가 등록된 계좌
    const minusOrCreditLineBanks = filteredBanks.filter(b => (Number(b.balance) || 0) < 0 || (Number(b.limit_amount) || 0) > 0);

    const totalPositiveBank = positiveBanks.reduce((sum, b) => sum + (Number(b.balance) || 0), 0);
    const representedOverdraftBanks = new Set(filteredLoans
      .filter(l => l.loan_type === 'minus' && Number(l.current_balance) > 0 && l.overdraft_bank_account_id)
      .map(l => `${l.owner || '모두'}\u0000${l.overdraft_bank_account_id}`));
    const unrepresentedMinusBanks = minusDebtBanks.filter(b => !representedOverdraftBanks.has(`${b.owner || '모두'}\u0000${b.id}`));
    const totalMinusDebt = unrepresentedMinusBanks.reduce((sum, b) => sum + Math.abs(Number(b.balance) || 0), 0);

    const totalPaid = filteredSavings.reduce((sum, s) => sum + (Number(s.current_value) || Number(s.current_paid_amount) || 0), 0);
    const totalMaturity = filteredSavings.reduce((sum, s) => sum + (Number(s.calc?.maturity_total) || 0), 0);
    const totalPureLoan = filteredLoans.reduce((sum, l) => sum + (Number(l.current_balance) || 0), 0);
    const totalCombinedDebt = totalPureLoan + totalMinusDebt;

    // 순수 대출 이자 + 자유연동 마통 월 예상 이자 합산 (실제 음수 잔고일 때만 이자 발생)
    const totalMinusInterest = unrepresentedMinusBanks.reduce((sum, b) => {
      const debt = Math.abs(Number(b.balance || 0));
      const rate = Number(b.interest_rate || 0);
      return sum + (rate > 0 ? Math.round(debt * (rate / 100) / 12) : 0);
    }, 0);
    const totalPureLoanInterest = filteredLoans.reduce((sum, l) => sum + (Number(l.monthly_interest) || Number(l.calc?.monthly_interest) || 0), 0);
    const totalLoanInterest = totalPureLoanInterest + totalMinusInterest;

    const totalLoanListCount = filteredLoans.length + minusOrCreditLineBanks.length;
    const totalBankAllCount = filteredBanks.length + filteredSavings.length + totalLoanListCount;
    const summary = {
      totalPositiveBank, totalPaid, totalMaturity, totalCombinedDebt, totalLoanInterest,
      activeMinusCount: minusDebtBanks.length, totalBankAllCount,
      bankCount: filteredBanks.length, savingsCount: filteredSavings.length,
      totalLoanListCount, currentSavingsSubtab,
    };

    function prepareRows() {
      // 은행 계좌 매핑 사전 (출금/입금 통장 표시용)
      const bankMap = new Map();
      rawBankAccounts.forEach(b => bankMap.set(b.id, `${b.bank_name} ${b.account_name}`));

      function createSavingsRows() {
        return filteredSavings.map(s => {
          const isHousing = s.saving_type === 'housing' || !s.end_date;
          const calc = s.calc || {};
          const withdrawName = s.withdraw_account_id ? (bankMap.get(s.withdraw_account_id) || '연결통장') : '미설정';
          const depositName = s.deposit_account_id ? (bankMap.get(s.deposit_account_id) || '연결통장') : '미설정';

          const curVal = Number(s.current_value || s.current_paid_amount || 0);
          const progress = isHousing ? 100 : Math.min(100, Math.max(0, s.progress_percent || 0));
          const maturityValue = isHousing ? (curVal + (calc.after_tax_interest || 0)) : (calc.maturity_total || 0);
          return { s, withdrawName, depositName, curVal, progress, maturityValue };
        });
      }

      function createBankRows() {
        return filteredBanks.map(b => {
          const bal = Number(b.balance || 0);
          return { b, bal, isMinus: bal < 0 };
        });
      }

      function createLoanRows() {
        const allLoanItems = [...filteredLoans];
        // 자유입출금 계좌 중 음수 잔고 부채이거나 마통 약정한도(limit_amount > 0)가 있는 계좌도 대출 탭에 연동 표시
        minusOrCreditLineBanks.forEach(mb => {
          const rawBal = Number(mb.balance || 0);
          const isMinus = rawBal < 0;
          const curBal = isMinus ? Math.abs(rawBal) : 0;
          const limitAmt = Number(mb.limit_amount || 0);
          const rate = Number(mb.interest_rate || 0);
          const monthlyInt = (curBal > 0 && rate > 0) ? Math.round(curBal * (rate / 100) / 12) : 0;
          let dDay = null;
          if (mb.maturity_date) {
            try {
              const endDt = new Date(mb.maturity_date.substring(0, 10));
              const nowDt = new Date();
              nowDt.setHours(0, 0, 0, 0);
              dDay = Math.round((endDt - nowDt) / (1000 * 60 * 60 * 24));
            } catch (e) {}
          }

          allLoanItems.push({
            id: mb.id,
            is_from_bank: true,
            loan_type: "minus",
            bank_name: mb.bank_name,
            product_name: `${mb.account_name} (자유통장 연동)`,
            owner: mb.owner,
            current_balance: curBal,
            raw_balance: rawBal,
            limit_amount: limitAmt,
            interest_rate: rate,
            monthly_interest: monthlyInt,
            repayment_type: "bullet",
            maturity_date: mb.maturity_date || "",
            d_day: dDay,
            linked_account_id: mb.id,
            memo: mb.memo || (isMinus ? "자유입출금 마이너스 잔고 부채" : "자유입출금 연동 마이너스통장 (한도 대기)"),
          });
        });

        return allLoanItems.map(l => {
          const curBal = Number(l.current_balance || 0);
          const limitAmt = Number(l.limit_amount || 0);
          const monthlyInt = Number(l.monthly_interest || l.calc?.monthly_interest || 0);
          const monthlyPay = Number(l.monthly_payment || l.calc?.monthly_payment || monthlyInt);

          let utilPercent = 0;
          if (l.loan_type === 'minus' && limitAmt > 0) {
            utilPercent = Math.min(100, Math.round((curBal / limitAmt) * 100));
          }

          const linkedAccountText = l.linked_account_id ? (bankMap.get(l.linked_account_id) || "연결통장") : "미지정";
          const isUnusedMinus = l.is_from_bank && curBal === 0;
          return { l, curBal, limitAmt, monthlyInt, monthlyPay, utilPercent, linkedAccountText, isUnusedMinus };
        });
      }

      return { createSavingsRows, createBankRows, createLoanRows };
    }

    return { summary, prepareRows };
  }

  window.WealthBankingListModel = Object.freeze({ prepareBankingLists });
})();
