(() => {
  'use strict';

  function create({getOwner, getEpoch, today, api, ensureWtsReady, onChange}) {
    let receiptRead = null, receipts = null;
    let reportRead = null, reports = null;

    const current = (read, active) => read === active &&
      read.owner === getOwner() && read.epoch === getEpoch();

    async function loadReceipts({force = false} = {}) {
      const owner = getOwner(), epoch = getEpoch(), year = today().slice(0, 4);
      if (!force && receiptRead?.owner === owner && receiptRead.epoch === epoch &&
          receiptRead.year === year) return;
      const read = {owner, epoch, year};
      receiptRead = read;
      try {
        const data = await api(`/api/actual-dividends?owner=${encodeURIComponent(owner)}&year=${year}&include_tax_evidence=false`, {cache:'no-store'});
        if (!current(read, receiptRead)) {
          if (receiptRead === read) receiptRead = null;
          return;
        }
        receipts = {owner, epoch, records:data.records || []};
        onChange();
      } catch {
        if (receiptRead === read) receiptRead = null;
      }
    }

    async function loadReports({force = false} = {}) {
      const owner = getOwner(), epoch = getEpoch(), year = Number(today().slice(0, 4));
      if (!force && reportRead?.owner === owner && reportRead.epoch === epoch &&
          reportRead.year === year) return;
      const read = {owner, epoch, year};
      reportRead = read;
      try {
        if (force) {
          const readiness = await ensureWtsReady();
          if (!readiness.confirmed) throw new Error('WTS unavailable');
        }
        if (!current(read, reportRead)) {
          if (reportRead === read) reportRead = null;
          return;
        }
        const result = await Promise.all([year, year + 1].map(y =>
          api(`/api/toss/wts-dividend-report?year=${y}${force ? "&refresh=true" : ""}`, {cache:'no-store'})
            .catch(() => ({status:'lookup_failed', year:y}))));
        if (!current(read, reportRead)) {
          if (reportRead === read) reportRead = null;
          return;
        }
        const previous = reports?.owner === owner && reports.epoch === epoch ? reports.reports : [];
        const displayed = force ? await Promise.all(result.map(async (row, index) => {
          if (row.status === 'ok') return row;
          const old = previous.find(r => r.year === year + index && r.status === 'ok');
          if (old) return old;
          try {
            const cached = await api(`/api/toss/wts-dividend-report?year=${year + index}`, {cache:'no-store'});
            return cached.status === 'ok' ? cached : row;
          } catch { return row; }
        })) : result;
        if (!current(read, reportRead)) {
          if (reportRead === read) reportRead = null;
          return;
        }
        reports = {owner, epoch, reports:displayed};
        onChange();
        return result;
      } catch {
        if (reportRead !== read) return;
        const stillCurrent = current(read, reportRead);
        reportRead = null;
        if (stillCurrent) onChange();
        return [{status:'runtime_confirmation_required', year}];
      }
    }

    return Object.freeze({
      loadReceipts, loadReports,
      receiptsFor: owner => owner === getOwner() && receipts?.owner === owner && receipts.epoch === getEpoch() ? receipts.records : [],
      reportsFor: owner => owner === getOwner() && reports?.owner === owner && reports.epoch === getEpoch() ? reports.reports : [],
    });
  }

  window.WealthDividendReadState = Object.freeze({create});
})();
