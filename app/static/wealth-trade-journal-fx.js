(() => {
  'use strict';
  function create({base,visible,session,visiblePanel,render}) {
    let fxController = null, generation = 0;
    const fxAttempted = new Set();
    function invalidate() {
      generation++;
      fxController?.abort();
      fxController = null;
      fxAttempted.clear();
    }
    async function resolve() {
      if (fxController || !visiblePanel()) return;
      const auth = session.capture();
      if (!auth) return;
      const controller = fxController = new AbortController(), version = generation;
      let changedSinceRender = false, lastRender = Date.now();
      try {
        while (version === generation && session.isCurrent(auth) &&
               visiblePanel()) {
          const batch = visible().filter(r => r.currency === 'USD' && r.filled_at && !fxAttempted.has(r.id)).slice(0,5);
          if (!batch.length) break;
          batch.forEach(r => fxAttempted.add(r.id));
          const response = await fetch(base + 'fx/resolve',{method:'POST',cache:'no-store',signal:controller.signal,
            headers:{'Content-Type':'application/json'},body:JSON.stringify({ids:batch.map(r => r.id)})});
          if (!response.ok || version !== generation || !session.isCurrent(auth)) break;
          const data = await response.json();
          if (version !== generation || !session.isCurrent(auth)) break;
          let changed = false;
          for (const row of batch) {
            const quote = data.quotes?.[row.id];
            if (quote?.display_fx_source === 'TOSS' && Number(quote.display_fx_rate) > 0) {
              Object.assign(row,quote); changed = true;
            }
          }
          changedSinceRender ||= changed;
          if (changedSinceRender && Date.now() - lastRender >= 1000) {
            changedSinceRender = false; lastRender = Date.now(); render();
          }
        }
      } catch (_) {
        // The daily cached rate remains available when Toss cannot be reached.
      } finally {
        if (fxController === controller) {
          fxController = null;
          if (changedSinceRender && version === generation && visiblePanel()) render();
        }
      }
    }
    return Object.freeze({resolve,invalidate});
  }
  window.WealthTradeJournalFx = Object.freeze({create});
})();
