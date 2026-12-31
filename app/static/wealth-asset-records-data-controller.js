(() => {
  'use strict';

  function filterOwnerRecords(records, owner) {
    const matching = records.filter(record => (record.owner || '모두') === owner);
    return owner === '모두' && !matching.length ? records : matching;
  }

  function buildPayload(fields, owner) {
    const payload = {...fields};
    const isPresent = v => v !== null && v !== undefined && String(v).trim() !== "" && !Number.isNaN(Number(String(v).replace(/,/g, "")));
    if (!isPresent(payload.total_value_krw) && isPresent(payload.total_assets_krw)) {
      payload.total_value_krw = payload.total_assets_krw;
    }
    if (!isPresent(payload.total_assets_krw) && isPresent(payload.total_value_krw)) {
      payload.total_assets_krw = payload.total_value_krw;
    }
    if (!isPresent(payload.net_worth_krw)) {
      payload.net_worth_krw = (Number(payload.total_assets_krw) || 0) - (Number(payload.total_debt_krw) || 0);
    }
    ["total_value_krw", "total_assets_krw", "total_debt_krw", "net_worth_krw", "total_cost_krw", "profit_krw", "return_rate", "day_profit_krw", "krw_value_krw", "usd_value_krw", "holding_count"].forEach(key => {
      payload[key] = isPresent(payload[key]) ? Number(String(payload[key]).replace(/,/g, "")) : 0;
    });
    payload.memo = payload.memo || "";
    payload.owner = payload.owner || owner || "모두";
    return payload;
  }

  function create({app, getAllRecords, setAllRecords, renderAssetRecords}) {
    window.WealthSavedViews?.register('recordsPanel', () => {
      const owner = app.currentOwner || '모두';
      const saved = window.WealthHomePreview?.read('asset-records', owner);
      if (Array.isArray(saved?.records)) renderAssetRecords(saved.records);
    });

    async function loadAssetRecords(owner) {
      const session = window.WealthAuthSession;
      const requestOwner = session?.capture();
      if (session && !requestOwner) return;
      // Keep main's eager record source: DAY summary calculations share these
      // records even when the stock page is hidden.
      const generation = loadAssetRecords.generation = (loadAssetRecords.generation || 0) + 1;
      const o = owner || app.currentOwner || '모두';
      const saved = window.WealthHomePreview?.read('asset-records', o);
      if (Array.isArray(saved?.records)) renderAssetRecords(saved.records);
      try {
        const allRes = await app.api('/api/asset-records');
        if ((session && !session.isCurrent(requestOwner)) || generation !== loadAssetRecords.generation || o !== app.currentOwner) { globalThis.WealthStartup?.count('stale_ignored'); return; }
        setAllRecords(allRes.records || []);
        window.WealthHomePreview?.write('asset-records', o, {
          records: filterOwnerRecords(getAllRecords(), o)
        });
        const rows = filterOwnerRecords(getAllRecords(), o).map(({date, total_value_krw, day_profit_krw}) =>
          ({date, total_value_krw, day_profit_krw}));
        window.WealthHomePreview?.write('stock-chart', o, rows);
      } catch (e) {
        // Keep the last complete view when a refresh cannot provide new records.
        return;
      }
      if ((session && !session.isCurrent(requestOwner)) || generation !== loadAssetRecords.generation || o !== app.currentOwner) return;
      renderAssetRecords(filterOwnerRecords(getAllRecords(), o));
    }

    function bindAssetRecordForm() {
      app.$("#assetRecordForm")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const payload = buildPayload(Object.fromEntries(new FormData(form)), app.currentOwner);
        try {
          const method = form.dataset.recordId ? "PUT" : "POST";
          const url = form.dataset.recordId ? `/api/asset-records/${form.dataset.recordId}` : "/api/asset-records";
          const result = await app.api(url, {
            method,
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
          });
          form.closest("dialog")?.close();
          app.toast(result.message);
          await loadAssetRecords(app.currentOwner);
        } catch (error) {
          app.toast(error.message, true);
        }
      });
    }


    return Object.freeze({loadAssetRecords, bindAssetRecordForm});
  }

  window.WealthAssetRecordsDataController = Object.freeze({create, filterOwnerRecords, buildPayload});
})();
