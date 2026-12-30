/* Raw time-series data ownership. No DOM, rendering or financial aggregation. */
(() => {
  'use strict';

  function create({ api, getSession, currentOwnerValue, activePnlTradeType, activeBroker,
    getReadEpoch, getStockRecords, getLedgerData, getLedgerMonthSelection, getNetWorthReference }) {
    const cache = {
      networth: [], pnl: {key:'', raw:[]}, dividend: {key:'', dividend:[], interest:[]},
      ledgerTransactions: new Map(), ledgerMonthly: new Map(), ledgerOwner: '',
    };
    const pnlPending = new Map(), dividendPending = new Map(), ledgerPending = new Map();
    let ledgerDataVersion = 0, generation = 0;
    let previousSessionStockRecords = null, previousSessionLedgerData = null;
    let historyRequest = null, previousSessionNetWorthReference = null, netWorthOwner = null;

    function capture() {
      const session = getSession();
      return {session, requestOwner: session?.capture(), generation};
    }
    function isCurrent(ticket) {
      return !!ticket && ticket.generation === generation && (!ticket.session || ticket.session.isCurrent(ticket.requestOwner));
    }
    function stockSource() {
      if (!isCurrent(capture())) return [];
      const rows = getStockRecords();
      return rows === previousSessionStockRecords ? [] : rows;
    }
    function netWorthSource() { return isCurrent(capture()) ? cache.networth : []; }
    function clearNetWorth() { cache.networth = []; netWorthOwner = null; }
    function setNetWorthRecords(records) {
      if (!isCurrent(capture())) return false;
      netWorthOwner = currentOwnerValue();
      cache.networth = records.map(({date, net_worth, assets, debt, components}) => ({date, net_worth, assets, debt, components}));
      return true;
    }
    function captureNetWorthFromLegacy(records, ticket) {
      if (!isCurrent(ticket) || getNetWorthReference() === previousSessionNetWorthReference || !records.length) return false;
      netWorthOwner = currentOwnerValue();
      cache.networth = records.sort((a, b) => a.date.localeCompare(b.date));
      return true;
    }
    function invalidatePnl() { cache.pnl.key = ''; }
    function invalidateDividend() { cache.dividend.key = ''; }
    function hasDividendSource() {
      return isCurrent(capture()) && cache.dividend.key === currentOwnerValue() && cache.dividend.readEpoch === getReadEpoch();
    }
    function invalidateOwner() {
      generation++;
      if (netWorthOwner !== currentOwnerValue()) clearNetWorth();
      invalidatePnl(); invalidateDividend();
      pnlPending.clear(); dividendPending.clear(); ledgerPending.clear();
      ledgerDataVersion++;
      cache.ledgerOwner = '';
      historyRequest = null;
    }
    function resetSession() {
      invalidateOwner();
      cache.pnl = {key:'', raw:[]};
      cache.dividend = {key:'', dividend:[], interest:[]};
      cache.ledgerTransactions.clear(); cache.ledgerMonthly.clear();
      previousSessionNetWorthReference = getNetWorthReference();
      previousSessionStockRecords = getStockRecords();
      previousSessionLedgerData = getLedgerData();
    }
    async function pnlSource() {
      const ticket = capture();
      if (!isCurrent(ticket)) return;
      const owner = currentOwnerValue();
      const tradeType = activePnlTradeType();
      const key = `${owner}|${tradeType}`;
      let data = cache.pnl;
      if (data.key !== key) {
        if (!pnlPending.has(key)) {
          const pending = api(`/api/realized-pnl?owner=${encodeURIComponent(owner)}&year=all&trade_type=${encodeURIComponent(tradeType)}`)
            .then(response => ({ key, raw: Array.isArray(response?.records) ? response.records : [] }))
            .finally(() => { if (pnlPending.get(key) === pending) pnlPending.delete(key); });
          pnlPending.set(key, pending);
        }
        data = await pnlPending.get(key);
        if (!isCurrent(ticket)) return [];
        if (owner === currentOwnerValue() && tradeType === activePnlTradeType()) cache.pnl = data;
      }
      const broker = activeBroker('pnlBrokerFilter');
      if (broker === 'all') return data.raw;
      return data.raw.filter(record => {
        const label = String(record?.broker || '').trim();
        return broker === '__unassigned__' ? !label : label === broker;
      });
    }

    async function dividendSource() {
      const ticket = capture();
      if (!isCurrent(ticket)) return;
      const owner = currentOwnerValue();
      const key = owner;
      const readEpoch = getReadEpoch();
      const pendingKey = JSON.stringify([owner, readEpoch]);
      let data = cache.dividend;
      if (data.key !== key || data.readEpoch !== readEpoch) {
        if (!dividendPending.has(pendingKey)) {
          const pending = api(`/api/actual-dividends?owner=${encodeURIComponent(owner)}&year=all&include_tax_evidence=false`)
            .then(response => ({
              key,
              readEpoch,
              response,
              dividend: Array.isArray(response?.records) ? response.records : [],
              interest: Array.isArray(response?.interest_records) ? response.interest_records : [],
            })).finally(() => {
              if (dividendPending.get(pendingKey) === pending) dividendPending.delete(pendingKey);
            });
          dividendPending.set(pendingKey, pending);
        }
        data = await dividendPending.get(pendingKey);
        if (!isCurrent(ticket)) return;
        if (owner === currentOwnerValue()
            && readEpoch === getReadEpoch()) cache.dividend = data;
      }
      const broker = activeBroker('dividendBrokerFilter');
      const filterBroker = rows => broker === 'all' ? rows : rows.filter(record => {
        const label = String(record?.broker || '').trim();
        return broker === '__unassigned__' ? !label : label === broker;
      });
      return {
        response: data.response,
        dividend: filterBroker(data.dividend),
        interest: filterBroker(data.interest),
      };
    }

    function monthKey(year, month) {
      return `${Number(year)}-${String(Number(month)).padStart(2, '0')}`;
    }

    function currentLedgerMonthKey() {
      const selected = getLedgerMonthSelection();
      if (selected) return monthKey(selected.year, selected.month);
      const now = new Date();
      return monthKey(now.getFullYear(), now.getMonth() + 1);
    }

    function shiftMonthKey(key, delta) {
      const [yearTextValue, monthTextValue] = String(key).split('-');
      let year = Number(yearTextValue);
      let month = Number(monthTextValue) + delta;
      while (month < 1) { month += 12; year -= 1; }
      while (month > 12) { month -= 12; year += 1; }
      return monthKey(year, month);
    }

    function seedLedgerMonthly() {
      if (!isCurrent(capture())) return;
      if (getLedgerData() === previousSessionLedgerData) return;
      const owner = currentOwnerValue();
      if (cache.ledgerOwner !== owner) {
        ledgerDataVersion++;
        ledgerPending.clear();
        cache.ledgerOwner = owner;
        cache.ledgerTransactions.clear();
        cache.ledgerMonthly.clear();
      }
      try {
        const trend = Array.isArray(getLedgerData()?.monthly_trend)
          ? getLedgerData().monthly_trend : [];
        trend.forEach(row => {
          const key = monthKey(row.year, row.month);
          cache.ledgerMonthly.set(key, row);
        });
      } catch (_) {}
    }

    async function fetchLedgerMonth(key, includeTransactions = false) {
      const ticket = capture();
      if (!isCurrent(ticket)) return false;
      const owner = currentOwnerValue();
      const version = ledgerDataVersion;
      const [year, month] = key.split('-').map(Number);
      const pendingKey = JSON.stringify([owner, version, key]);
      if (!ledgerPending.has(pendingKey)) {
        const pending = api(`/api/ledger?year=${encodeURIComponent(year)}&month=${encodeURIComponent(month)}&owner=${encodeURIComponent(owner)}`)
          .finally(() => { if (ledgerPending.get(pendingKey) === pending) ledgerPending.delete(pendingKey); });
        ledgerPending.set(pendingKey, pending);
      }
      const response = await ledgerPending.get(pendingKey);
      if (!isCurrent(ticket) || owner !== currentOwnerValue() || version !== ledgerDataVersion) return false;
      (Array.isArray(response?.monthly_trend) ? response.monthly_trend : []).forEach(row => {
        const rowKey = monthKey(row.year, row.month);
        cache.ledgerMonthly.set(rowKey, row);
      });
      if (includeTransactions) {
        cache.ledgerTransactions.set(key, Array.isArray(response?.transactions) ? response.transactions : []);
      }
      return true;
    }

    async function ensureLedgerTransactionMonths(count = 6) {
      seedLedgerMonthly();
      const ticket = capture();
      const version = ledgerDataVersion;
      const owner = currentOwnerValue();
      const end = currentLedgerMonthKey();
      const keys = Array.from({ length: count }, (_, index) => shiftMonthKey(end, -(count - 1 - index)));
      const missing = keys.filter(key => !cache.ledgerTransactions.has(key));
      for (const key of missing) {
        if (!isCurrent(ticket) || version !== ledgerDataVersion || owner !== currentOwnerValue()) return false;
        if (!await fetchLedgerMonth(key, true)) return false;
      }
      return true;
    }

    function ledgerTransactionRows() {
      if (!isCurrent(capture())) return [];
      return [...cache.ledgerTransactions.entries()]
        .sort((a, b) => a[0].localeCompare(b[0]))
        .flatMap(([, rows]) => rows);
    }

    function ledgerMonthlyRows() {
      if (!isCurrent(capture())) return [];
      seedLedgerMonthly();
      return [...cache.ledgerMonthly.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([, row]) => row);
    }

    function acceptLedgerData(data) {
      if (!isCurrent(capture())) return false;
      const raw = getLedgerData();
      if (!raw || raw === previousSessionLedgerData || (raw.owner && raw.owner !== currentOwnerValue())) return false;
      if (data) {
        ledgerDataVersion++;
        ledgerPending.clear();
        seedLedgerMonthly();
        if (!data.monthly_trend?.length) {
          cache.ledgerMonthly.clear(); cache.ledgerTransactions.clear();
        }
        if (!data.__ledger_annual_view) cache.ledgerTransactions.set(monthKey(data.year, data.month), data.transactions || []);
        else cache.ledgerTransactions.clear();
      }
      return true;
    }

    async function extendLedgerHistory(usingTransactions) {
      const ticket = capture();
      if (!isCurrent(ticket) || historyRequest || getLedgerData() === previousSessionLedgerData) return false;
      const request = {};
      historyRequest = request;
      const owner = currentOwnerValue();
      try {
        seedLedgerMonthly();
        const version = ledgerDataVersion;
        const keys = usingTransactions ? [...cache.ledgerTransactions.keys()].sort() : [...cache.ledgerMonthly.keys()].sort();
        const earliest = keys[0] || currentLedgerMonthKey();
        const previousEnd = shiftMonthKey(earliest, -1);
        const older = usingTransactions
          ? Array.from({length:6}, (_, index) => shiftMonthKey(previousEnd, -(5 - index))) : [previousEnd];
        for (const key of older) {
          if (!isCurrent(ticket) || owner !== currentOwnerValue() || version !== ledgerDataVersion) return false;
          if ((!usingTransactions || !cache.ledgerTransactions.has(key)) && !await fetchLedgerMonth(key, usingTransactions)) return false;
        }
        return isCurrent(ticket) && owner === currentOwnerValue() && version === ledgerDataVersion;
      } catch (error) {
        if (isCurrent(ticket)) throw error;
        return false;
      } finally {
        if (historyRequest === request) historyRequest = null;
      }
    }

    return {stockSource, netWorthSource, clearNetWorth, setNetWorthRecords, captureNetWorthFromLegacy,
      pnlSource, dividendSource, invalidatePnl, invalidateDividend, hasDividendSource,
      seedLedgerMonthly, fetchLedgerMonth, ensureLedgerTransactionMonths, ledgerTransactionRows, ledgerMonthlyRows,
      acceptLedgerData, extendLedgerHistory, invalidateOwner, resetSession, capture, isCurrent};
  }
  window.WealthTimeseriesSources = Object.freeze({create});
})();
