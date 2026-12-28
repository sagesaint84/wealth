(() => {
  'use strict';
  function bind({app, loadActualDividends, getYear, refreshDividends}) {
    app.$('#dividendTaxRefreshBtn')?.addEventListener('click', event => {
      const button = event.currentTarget;
      void app.action(button, async () => {
        const result = await app.api('/api/dividend-tax-evidence/refresh?owner=' + encodeURIComponent(app.currentOwner) + '&year=2026', {method:'POST'});
        if (result.status !== 'ok') throw new Error('KIND 공시 조회 실패 · ' + (result.status || '응답 확인 필요'));
        await loadActualDividends(app.currentOwner, getYear());
        button.title = '공시 갱신 ' + (result.checked_at || '') + ' · ' + result.count + '종목';
        return {message:'KIND 공시 확인 · 해당 ' + (result.qualified ?? 0) + '종목'
          + (result.snapshot_count ? ' · 최근 공식 자료 ' + result.snapshot_count + '종목' : '')
          + (result.failed ? ' · 실시간 조회 실패 ' + result.failed + '종목' : '')};
      });
    });

    app.$('#dividendRefreshBtn')?.addEventListener('click', event => {
      void refreshDividends(event.currentTarget);
    });

  }
  window.WealthDividendRefreshEvents = Object.freeze({bind});
})();
