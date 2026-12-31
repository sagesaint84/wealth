(() => {
  'use strict';

  function create(app) {
    const { $, html, number } = app;

    // Display preferences are local to this browser and authenticated account.
    // Unknown/new cards are visible by default; an empty selection is intentional.
    const marketPreferences = window.WealthMarketCardPreferences.create({ getCurrentUserProfile: () => app.currentUserProfile, renderMarkets, document, window });
    const marketCardKey = marketPreferences.marketCardKey;
    const marketView = window.WealthMarketView.create({
      $, html, number, document, getCurrentMarketPeriod: () => app.currentMarketPeriod,
      getCurrentMarketAllSub: () => app.currentMarketAllSub, marketCardKey, hiddenMarketCards, marketCardSettings,
    });
    function marketPreferenceKey() { return marketPreferences.marketPreferenceKey(); }
    function hiddenMarketCards() { return marketPreferences.hiddenMarketCards(); }
    function marketCardSettings(items) { return marketPreferences.marketCardSettings(items); }

    function renderMarketFearGreed(item) { return marketView.renderMarketFearGreed(item); }

    function renderMarkets(result) { return marketView.renderMarkets(result); }

    function sparkline(points, change) { return marketView.sparkline(points, change); }

    let previousMarket = null;
    function showPreviousMarket() {
      if (previousMarket || !window.WealthAuthSession?.capture()) return;
      const cached = window.WealthHomePreview?.read('markets');
      if (!Array.isArray(cached?.markets) || !cached.markets.length) return;
      previousMarket = cached;
      app.renderMarkets(cached);
    }
    window.addEventListener('wealth:auth-session', ({detail}) => {
      if (detail?.authenticated) showPreviousMarket();
      else {
        previousMarket = null;
        rangeGeneration++;
        app.loadMarkets.generation = (app.loadMarkets.generation || 0) + 1;
        app.$('#marketGrid')?.replaceChildren();
      }
    });

    async function loadMarkets() {
      if (globalThis.WealthStartup?.visible('marketGrid') === false) { globalThis.WealthStartup.count('inactive_skipped'); return; }
      const generation = app.loadMarkets.generation = (app.loadMarkets.generation || 0) + 1;
      try {
        const data = await app.api('/api/market-overview');
        if (generation !== app.loadMarkets.generation || globalThis.WealthStartup?.visible('marketGrid') === false) { globalThis.WealthStartup?.count('stale_ignored'); return; }
        if (!data?.unavailable && Array.isArray(data?.markets) && data.markets.length) {
          if (JSON.stringify(marketView.getData()) !== JSON.stringify(data)) app.renderMarkets(data);
          previousMarket = data;
          window.WealthHomePreview?.write('markets', '모두', data);
        } else if (!previousMarket) app.renderMarkets(data);
      }
      catch (error) {
        if (generation !== app.loadMarkets.generation || globalThis.WealthStartup?.visible('marketGrid') === false) return;
        if (previousMarket) return;
        const grid = app.$("#marketGrid");
        if (grid) grid.innerHTML = `<article class="market-card"><p>시장 스냅샷을 불러오지 못했습니다.</p><small>${html(error.message)}</small></article>`;
      }
    }

    let rangeGeneration=0;
    async function loadMarketRange(scope) {
      const generation=++rangeGeneration;
      const rangeKey = 'range:' + scope.from + ':' + scope.to;
      const cached = window.WealthHomePreview?.read(rangeKey);
      marketView.renderMarkets(cached || {markets:[],exchange_rate:null,rates:[],rangeLoading:true},true);
      try {
        const query=new URLSearchParams({start:scope.from,end:scope.to});
        const data=await app.api('/api/market-overview/range?'+query);
        if (generation!==rangeGeneration || app.currentMarketPeriod!=='RANGE'
            || globalThis.WealthStartup?.visible('marketGrid')===false) return;
        if (data?.unavailable && cached) return;
        if (JSON.stringify(cached) !== JSON.stringify(data)) marketView.renderMarkets(data,true);
        if (!data?.unavailable && Array.isArray(data?.markets)) window.WealthHomePreview?.write(rangeKey, '모두', data);
      } catch (_) {
        if (!cached && generation===rangeGeneration && app.currentMarketPeriod==='RANGE')
          marketView.renderMarkets({markets:[],exchange_rate:null,rates:[],unavailable:true},true);
      }
    }

    return Object.freeze({
      marketPreferences, marketCardKey, marketView, marketPreferenceKey, hiddenMarketCards, marketCardSettings,
      sparkline, renderMarketFearGreed, renderMarkets, loadMarkets, loadMarketRange,
    });
  }

  window.WealthMarketController = Object.freeze({ create });
})();
