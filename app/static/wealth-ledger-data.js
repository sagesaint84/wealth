(() => {
  'use strict';

  function loadMonth(api, year, month, owner) {
    return api(`/api/ledger?year=${encodeURIComponent(year)}&month=${encodeURIComponent(month)}&owner=${encodeURIComponent(owner)}`);
  }

  function loadCards(api, owner) {
    return api(`/api/ledger/cards?owner=${encodeURIComponent(owner)}`);
  }

  const moneyNumber = (value) => Number.isFinite(Number(value)) ? Number(value) : 0;

  function selectDay(data, day) {
    return selectDates(data, row => String(row.date || '').slice(0,10) === day, {__day_scope:day});
  }

  function selectDates(data, matches, metadata) {
    const transactions = (data.transactions || []).filter(matches);
    const sum = type => transactions.filter(row => row.type === type).reduce((n,row) => n + moneyNumber(row.amount),0);
    const income = sum('income'), expense = sum('expense'), net = income - expense;
    const categories = type => aggregateCategories([{[type === 'expense' ? 'category_expenses' : 'category_incomes']:
      transactions.filter(row => row.type === type).map(row => ({category:row.category,amount:row.amount}))}],
      type === 'expense' ? 'category_expenses' : 'category_incomes', type === 'expense' ? expense : income,
      value => String(value || '').trim());
    return {...data, ...metadata, transactions, record_count:transactions.length,
      total_income:income,total_expense:expense,total_transfer:sum('transfer'),net_savings:net,
      savings_rate:income > 0 ? Math.round(net / income * 1000) / 10 : 0,
      category_expenses:categories('expense'),category_incomes:categories('income')};
  }

  function selectRange(rows, scope, owner) {
    const last=rows.at(-1) || {};
    const data={...last, owner, year:Number(scope.from.slice(0,4)), month:Number(scope.from.slice(5,7)),
      transactions:rows.flatMap(row=>row.transactions || [])
        .sort((a,b)=>String(b.date || '').localeCompare(String(a.date || '')))};
    return selectDates(data, row=>globalThis.WealthDateScope.contains(scope,row.date), {__date_scope:scope});
  }

  function aggregateCategories(months, key, total, normalizeText) {
    const sums = new Map();
    months.forEach((item) => {
      (item?.[key] || []).forEach((row) => {
        const category = normalizeText(row?.category) || (key === 'category_expenses' ? '기타지출' : '기타수입');
        sums.set(category, (sums.get(category) || 0) + moneyNumber(row?.amount));
      });
    });
    return [...sums.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([category, amount]) => ({
        category,
        amount,
        ...(key === 'category_expenses' ? { percent: total > 0 ? Math.round((amount / total) * 1000) / 10 : 0 } : {}),
      }));
  }

  function mergeAnnualLedger(months, owner, year) {
    const { text: normalizeText, compareRecordDatesNewestFirst } = globalThis.WealthPeriodFilter;
    const monthRows = months.filter(Boolean);
    const totalIncome = monthRows.reduce((sum, row) => sum + moneyNumber(row.total_income), 0);
    const totalExpense = monthRows.reduce((sum, row) => sum + moneyNumber(row.total_expense), 0);
    const totalTransfer = monthRows.reduce((sum, row) => sum + moneyNumber(row.total_transfer), 0);
    const netSavings = totalIncome - totalExpense;
    const last = monthRows.at(-1) || {};
    const transactions = monthRows
      .flatMap((row) => Array.isArray(row.transactions) ? row.transactions : [])
      .sort(compareRecordDatesNewestFirst);

    return {
      ...last,
      year,
      month: null,
      owner,
      period_mode: 'annual',
      total_income: totalIncome,
      total_expense: totalExpense,
      total_transfer: totalTransfer,
      net_savings: netSavings,
      savings_rate: totalIncome > 0 ? Math.round((netSavings / totalIncome) * 1000) / 10 : 0,
      recurring_expense_total: moneyNumber(last.recurring_expense_total),
      category_expenses: aggregateCategories(monthRows, 'category_expenses', totalExpense, normalizeText),
      category_incomes: aggregateCategories(monthRows, 'category_incomes', totalIncome, normalizeText),
      monthly_trend: Array.from({ length: 12 }, (_, idx) => {
        const month = idx + 1;
        const row = monthRows.find((item) => Number(item.month) === month) || {};
        const income = moneyNumber(row.total_income);
        const expense = moneyNumber(row.total_expense);
        return { year, month, label: `${month}월`, income, expense, savings: income - expense };
      }),
      transactions,
      record_count: transactions.length,
      __ledger_annual_view: true,
    };
  }

  async function loadSelection({ api, scope, isCurrent, setScopedData, window }) {
    const { owner, year, month, annual } = scope;
    let data;
    if (scope.dateScope) {
      const rows=[];
      let parts=window.WealthDateScope.months(scope.dateScope);
      if (parts.length>12) {
        const available=await api(`/api/ledger/periods?owner=${encodeURIComponent(owner)}`);
        if (!isCurrent()) return;
        const wanted=new Set(parts.map(p=>`${p.year}-${p.month}`));
        parts=available.filter(p=>wanted.has(`${p.year}-${p.month}`));
        if (!parts.length) parts=[{year,month}];
      }
      for (const part of parts) {
        const row=await loadMonth(api,part.year,part.month,owner);
        if (!isCurrent()) return;
        rows.push(row);
      }
      if (!rows.length) return;
      data=rows.at(-1);
      setScopedData(selectRange(rows,scope.dateScope,owner));
    } else if (annual) {
      const rows = [];
      for (let monthIndex = 1; monthIndex <= 12; monthIndex++) {
        const row = await loadMonth(api, year, monthIndex, owner);
        if (!isCurrent()) return;
        rows.push(row);
      }
      data = mergeAnnualLedger(rows, owner, year);
    } else {
      data = await loadMonth(api, year, month, owner);
    }
    return data;
  }

  globalThis.WealthLedgerData = Object.freeze({ loadSelection, loadMonth, loadCards, mergeAnnualLedger, selectDay, selectRange });
})();
