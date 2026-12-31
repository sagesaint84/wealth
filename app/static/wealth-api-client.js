(() => {
  "use strict";

  let active = 0;
  function beginActivity() {
    const button = globalThis.document?.getElementById('refreshAllButton');
    active++;
    if (button) {
      button.disabled = true;
      button.textContent = '갱신 중…';
      button.setAttribute('aria-busy', 'true');
    }
    let ended = false;
    return () => {
      if (ended) return;
      ended = true;
      if (--active) {
        if (button) {
          button.disabled = true;
          button.textContent = '갱신 중…';
          button.setAttribute('aria-busy', 'true');
        }
        return;
      }
      if (button) {
        button.disabled = false;
        button.textContent = '갱신';
        button.removeAttribute('aria-busy');
      }
    };
  }
  globalThis.WealthRefreshActivity = Object.freeze({begin:beginActivity});

  function create({ getStartup, invalidateLedgerRead }) {
    const startupReadPending = new Map();
    const allTimeReadCache = new Map();
    let startupReadEpoch = 0;
    let startupIncomeReuse = true;

    function invalidateStartupReads() {
      startupReadEpoch++;
      allTimeReadCache.clear();
      startupReadPending.clear();
    }

    function resetStartupSessionReads() {
      invalidateStartupReads();
      startupIncomeReuse = true;
    }

    function finishStartupIncomeReads() {
      startupIncomeReuse = false;
      for (const key of allTimeReadCache.keys()) {
        if (!key.startsWith('/api/ipo/market')) allTimeReadCache.delete(key);
      }
    }

    async function api(url, options = {}) {
      const parsed = new URL(url, location.origin);
      parsed.searchParams.sort();
      const key = parsed.pathname + parsed.search;
      const isRead = !options.method || options.method.toUpperCase() === 'GET';
      if (!isRead && parsed.pathname.startsWith('/api/ledger')) invalidateLedgerRead();
      // Explicit fresh reads must not reuse an older in-flight request or app cache.
      const bypassReuse = options.freshRead === true || ['reload', 'no-cache'].includes(options.cache);
      const noStore = options.cache === 'no-store';
      const shareable = isRead && ['/api/realized-pnl', '/api/actual-dividends', '/api/family-members', '/api/ipo/market', '/api/accounts', '/api/asset-records', '/api/ledger', '/api/market-overview', '/api/dividends'].includes(parsed.pathname);
      // A caller-owned abort signal must never cancel another caller's request.
      const shared = shareable && !bypassReuse && !options.signal;
      if (shareable && bypassReuse) {
        // Prevent older requests from repopulating the cache after a fresh read.
        allTimeReadCache.delete(key);
        startupReadPending.delete(key);
      }
      const reusable = shared && !noStore && ((startupIncomeReuse && parsed.searchParams.get('year') === 'all') || parsed.pathname === '/api/ipo/market');
      // Price/snapshot writes do not change realized income or IPO market records.
      if (!isRead && !['/api/refresh-prices', '/api/planning/snapshot-all'].includes(parsed.pathname)) {
        invalidateStartupReads();
      }
      if (reusable && allTimeReadCache.has(key)) { getStartup()?.count('cache_hit'); return allTimeReadCache.get(key); }
      if (shared && startupReadPending.has(key)) { getStartup()?.count('merged_get'); return startupReadPending.get(key); }
      const epoch = startupReadEpoch;
      const pending = apiRequest(url, options);
      if (!shared) return pending;
      startupReadPending.set(key, pending);
      try {
        const result = await pending;
        if (reusable && epoch === startupReadEpoch && startupReadPending.get(key) === pending && (startupIncomeReuse || parsed.pathname === '/api/ipo/market')) allTimeReadCache.set(key, result);
        return result;
      } finally {
        if (startupReadPending.get(key) === pending) startupReadPending.delete(key);
      }
    }

    async function apiRequest(url, options = {}) {
      getStartup()?.count('request');
      const session = window.WealthAuthSession;
      const requestOwner = session?.capture();
      const endActivity = requestOwner ? beginActivity() : () => {};
      const address = new URL(url, location.origin);
      getStartup()?.request(address.pathname, address.searchParams.get('year') === 'all');
      const phase = ({'/api/auth/me':'auth', '/api/refresh-prices':'prices', '/api/planning/snapshot-all':'snapshot'})[address.pathname];
      if (phase) getStartup()?.count(`${phase}:start`);
      try {
        options.credentials = options.credentials || 'include';
        const {freshRead, ...fetchOptions} = options;
        const response = await fetch(url, fetchOptions);
        if (response.status === 401) {
          // A response from an earlier session must not redirect the current user.
          if (session && requestOwner !== session.capture()) {
            const error = new Error('이전 세션의 요청이 종료되었습니다.');
            error.name = 'AbortError';
            throw error;
          }
          window.location.href = '/login';
          throw new Error('로그인이 필요합니다.');
        }
        const result = await response.json().catch(() => ({}));
        // Discard stale reads after body parsing as well as after the HTTP response.
        // A completed write may already have committed on the server.
        const isRead = !options.method || options.method.toUpperCase() === 'GET';
        if (isRead && session && requestOwner !== session.capture()) {
          const error = new Error('이전 세션의 요청이 종료되었습니다.');
          error.name = 'AbortError';
          throw error;
        }
        if (!response.ok) throw new Error(result.detail || result.message || "요청을 처리하지 못했습니다.");
        return result;
      } finally {
        endActivity();
        if (phase) getStartup()?.count(`${phase}:end`);
      }
    }

    return {
      api, apiRequest, invalidateStartupReads, resetStartupSessionReads, finishStartupIncomeReads,
      getReadEpoch: () => startupReadEpoch,
      isStartupIncomeReuseEnabled: () => startupIncomeReuse,
      pendingReads: Object.freeze({
        get size() { return startupReadPending.size; },
        has: (key) => startupReadPending.has(key),
      }),
    };
  }

  globalThis.WealthApiClient = { create };
})();
