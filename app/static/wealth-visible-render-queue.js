/* Deferred presentation only. No API requests, financial calculations, or timers. */
(() => {
  'use strict';
  function create({visible, isCurrent = () => true}) {
    const pending = new Map();
    function flush(keys = [...pending.keys()]) {
      if (!isCurrent()) return;
      for (const key of keys) {
        if (!isCurrent()) return;
        const paint = pending.get(key);
        if (!paint) continue;
        if (pending.get(key) !== paint || !visible(key)) continue;
        paint();
        // A renderer may enqueue a newer revision while it is running.
        if (pending.get(key) === paint) pending.delete(key);
      }
    }
    return Object.freeze({
      update(key, paint) { pending.set(key, paint); flush([key]); },
      flush() { flush(); },
      clear() { pending.clear(); },
      get size() { return pending.size; },
    });
  }
  const api = Object.freeze({create});
  if (typeof window !== 'undefined') window.WealthVisibleRenderQueue = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
