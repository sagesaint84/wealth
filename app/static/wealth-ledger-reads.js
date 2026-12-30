(() => {
  'use strict';

  function create({ window, api, getOwner, getUsername, getReadEpoch, getKstYearMonth, getPeriod, setScopedData, renderLedger }) {
    let pendingRead = null;
    let readSequence = 0;

    function invalidateRead() {
      readSequence++;
      pendingRead = null;
    }

    function readScope() {
      return {
        owner: getOwner() || "모두",
        username: getUsername(),
        year: Number(getPeriod().year) || getKstYearMonth().year,
        month: Number(getPeriod().month) || 1,
        annual: getPeriod().annual,
        dateScope: window.WealthDateScope?.get('ledger') || null,
        epoch: getReadEpoch(),
      };
    }

    function isVisible() {
      return window.WealthStartup?.visible('ledgerSectionPanel') !== false;
    }

    function previewKeyFor(scope) {
      return `ledger:${scope.year}:${scope.month}:${scope.annual}:${JSON.stringify(scope.dateScope)}`;
    }
    window.WealthSavedViews?.register('ledgerSectionPanel', () => {
      const scope = readScope();
      const preview = window.WealthHomePreview?.read(previewKeyFor(scope), scope.owner);
      if (preview?.response) renderLedger(preview.response);
    });

    async function loadLedger() {
      if (!isVisible()) {
        window.WealthStartup?.count('inactive_skipped');
        return;
      }
      const scope = readScope();
      const key = JSON.stringify(scope);
      if (pendingRead?.key === key) return pendingRead.promise;

      const entry = { key, sequence: ++readSequence, promise: null };
      pendingRead = entry;
      const isCurrent = () => entry.sequence === readSequence && isVisible() && key === JSON.stringify(readScope());
      const { owner, year, month, annual } = scope;
      const previewKey = previewKeyFor(scope);
      const preview = window.WealthHomePreview?.read(previewKey, owner);
      if (preview?.response) {
        renderLedger(preview.response);
      }
      entry.promise = (async () => {
        try {
          const data = await window.WealthLedgerData.loadSelection({ api, scope, isCurrent, setScopedData, window });
          if (!isCurrent()) {
            window.WealthStartup?.count('stale_ignored');
            return;
          }
          if (!data) return;
          window.WealthHomePreview?.write(previewKey, owner, {at:Date.now(), response:data});
          renderLedger(data);
          return data;
        } catch (err) {
          console.error("가계부 로드 오류:", err);
        } finally {
          if (pendingRead === entry) pendingRead = null;
        }
      })();
      return entry.promise;
    }

    return { loadLedger, invalidateRead };
  }

  window.WealthLedgerReads = Object.freeze({ create });
})();
