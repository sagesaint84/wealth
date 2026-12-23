/* Read-only simulation using the same current FX valuation as the portfolio. */
(() => {
  'use strict';
  function positive(value) {
    if (value == null || value === '' || !Number.isFinite(Number(value)) || Number(value) <= 0) return null;
    return Number(value);
  }
  function prepare(portfolio, accountId) {
    const account = portfolio?.accounts?.find(a => String(a.id) === String(accountId));
    if (!account) return null;
    const fx = positive(portfolio.fxRates?.USD);
    const cash = window.WealthDashboardAccountScope.accountCashKrw(account, portfolio.fxRates);
    const holdings = (portfolio.holdings || []).filter(h => String(h.account_id) === String(accountId)).map(h => {
      const quantity = positive(h.quantity);
      const price = positive(h.current_price), average = positive(h.avg_price);
      const currency = String(h.currency || 'KRW').toUpperCase();
      const rate = currency === 'KRW' ? 1 : currency === 'USD' ? fx : null;
      const available = h.sellable_quantity ?? h.available_quantity;
      const limit = available == null ? quantity : Math.min(quantity ?? 0, Math.max(0, Number(available) || 0));
      return {id:String(h.id), name:h.name || h.code || '종목', code:h.code || '', currency,
        quantity, price, average, rate, limit, valid:!!(quantity && price && average && rate)};
    });
    return {account, cash, holdings};
  }
  function calculate(snapshot, quantities = {}, feePercent = 0, taxPercent = 0) {
    const rate = value => Math.min(100, Math.max(0, Number(value) || 0)) / 100;
    let proceeds=0, gain=0, loss=0, costs=0, market=0, unrealized=0, remaining=0, complete=true;
    const rows = snapshot.holdings.map(h => {
      if (!h.valid) { complete=false; return {id:h.id, quantity:0, realized:null}; }
      const qty=Math.min(h.limit, Math.max(0, Number(quantities[h.id]) || 0));
      const value=qty*h.price*h.rate, raw=qty*(h.price-h.average)*h.rate;
      const profile=typeof feePercent==='function' ? feePercent(h.id) : {sell:feePercent,tax:taxPercent};
      const cost=value*(rate(profile.sell)+rate(profile.tax));
      market+=h.quantity*h.price*h.rate;
      unrealized+=h.quantity*(h.price-h.average)*h.rate;
      remaining+=(h.quantity-qty)*(h.price-h.average)*h.rate;
      proceeds+=value; gain+=Math.max(0,raw); loss+=Math.min(0,raw); costs+=cost;
      return {id:h.id, quantity:qty, realized:raw, cost, net:raw-cost, beforeValue:h.quantity*h.price*h.rate, afterValue:(h.quantity-qty)*h.price*h.rate};
    });
    const cashKnown=snapshot.cash != null && Number.isFinite(snapshot.cash);
    return {rows, complete, gain, loss, costs, proceeds, net:gain+loss-costs,
      unrealized:complete ? unrealized : null, remaining:complete ? remaining : null,
      equity:complete && cashKnown ? market+snapshot.cash : null,
      afterEquity:complete && cashKnown ? market+snapshot.cash-costs : null,
      afterCash:cashKnown ? snapshot.cash+proceeds-costs : null};
  }
  window.WealthExitSimulationModel=Object.freeze({prepare,calculate});
})();
