(() => {
  'use strict';

  function groupByDate(events) {
    const grouped = Object.create(null);
    for (const event of events) {
      if (!grouped[event.date]) grouped[event.date] = [];
      grouped[event.date].push(event);
    }
    return grouped;
  }

  function summarizeDay(dayEvents) {
    let pnlSum = 0;
    let hasPnl = false;
    let divSum = 0;
    let hasDiv = false;
    let intSum = 0;
    let hasInt = false;
    let expSum = 0;
    let hasExp = false;
    let incSum = 0;
    let hasInc = false;
    let ipoEvents = [];

    dayEvents.forEach(ev => {
      const amt = ev.amount_krw;
      if (ev.type === 'realized_pnl' && amt !== null && amt !== undefined) {
        pnlSum += amt;
        hasPnl = true;
      } else if (ev.type === 'dividend' && amt) {
        divSum += amt;
        hasDiv = true;
      } else if (ev.type === 'interest' && amt) {
        intSum += amt;
        hasInt = true;
      } else if (ev.type === 'ledger_expense' && amt) {
        expSum += Math.abs(amt);
        hasExp = true;
      } else if (ev.type === 'ledger_income' && amt) {
        incSum += amt;
        hasInc = true;
      } else if (ev.type && ev.type.startsWith('ipo_')) {
        ipoEvents.push(ev);
      }
    });

    return { pnlSum, hasPnl, divSum, hasDiv, intSum, hasInt, expSum, hasExp, incSum, hasInc, ipoEvents };
  }

  window.WealthCalendarModel = Object.freeze({ groupByDate, summarizeDay });
})();
