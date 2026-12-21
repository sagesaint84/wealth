/* One published dashboard revision for dependent views; rows remain source-owned. */
(() => {
  'use strict';
  function create() {
    let snapshot = null, revision = 0;
    return Object.freeze({
      commit(source, view, owner) {
        snapshot = Object.freeze({source, view, owner, revision: ++revision});
        return snapshot;
      },
      read() { return snapshot; },
      clear() { snapshot = null; revision++; },
    });
  }
  const api = Object.freeze({create});
  if (typeof window !== 'undefined') window.WealthDashboardDataState = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
