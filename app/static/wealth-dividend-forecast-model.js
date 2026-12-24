(() => {
  'use strict';
  function kstToday() {
    const parts = new Intl.DateTimeFormat('en-CA', {timeZone:'Asia/Seoul', year:'numeric', month:'2-digit', day:'2-digit'}).formatToParts(new Date());
    const part = type => parts.find(p => p.type === type)?.value;
    return `${part('year')}-${part('month')}-${part('day')}`;
  }
  function key(item) {
    return `${String(item.code || '').toUpperCase()}|${String(item.currency || 'KRW').toUpperCase()}`;
  }
  function futureSchedule(data, today = kstToday()) {
    const [year, month] = today.split('-').map(Number);
    if (!year || !month || month > 12) return [];
    const holdings = new Map((data?.holding_dividends || []).map(row => [key(row), row]));
    const raw = window.WealthDividendSummaryView.normalizeMonthlyDividendSchedule(data?.monthly_schedule);
    const byMonth = new Map(raw.map(row => [Number(row.month), row]));
    return Array.from({length:12}, (_, offset) => {
      const date = new Date(Date.UTC(year, month - 1 + offset, 1));
      const y = date.getUTCFullYear(), m = date.getUTCMonth() + 1;
      const period = `${y}-${String(m).padStart(2, '0')}`;
      const items = (byMonth.get(m)?.items || []).filter(item => {
        const payment = typeof item.payment_date === 'string' ? item.payment_date.slice(0, 10) : '';
        if (payment) return /^\d{4}-\d{2}-\d{2}$/.test(payment) && payment >= today && payment.startsWith(period);
        // A recurring month cannot establish whether this month's payment has passed.
        return offset > 0;
      }).map(item => {
        const source = holdings.get(key(item))?.forecast_source || {};
        const numeric = item.forecast_source || source.numeric_source || 'unknown';
        const dated = Boolean(item.payment_date);
        const labels = {
          kind_etf_distribution:'KIND ETF 분배금', opendart_confirmed_disclosure:'OpenDART 공시',
          opendart_historical_fill:'OpenDART 과거 배당 이력', yahoo_history:'Yahoo 배당 이력',
          naver:'네이버 시장 자료', legacy_fallback:'기존 배당 추정', unknown:'근거 확인 불가'
        };
        const disclosure = source.structured_decision_disclosure || source.recent_decision_disclosure || {};
        const kind = (source.kind_etf_distributions || []).find(event => event.receipt_no && event.receipt_no === item.receipt_no) || {};
        const url = kind.viewer_url || kind.source_url || disclosure.viewer_url || source.kind_reference_url || source.opendart_reference_url;
        return {...item, basis_label: labels[numeric] || numeric,
          basis_url: typeof url === 'string' && url.startsWith('https://') ? url : null,
          dated, period, per_share_orig: Number(item.quantity) > 0 ? Number(item.payout_orig) / Number(item.quantity) : null};
      });
      return {year:y, month:m, period, items, total_krw:items.reduce((sum, item) => sum + Number(item.payout_krw || 0), 0)};
    });
  }
  window.WealthDividendForecastModel = Object.freeze({kstToday, futureSchedule});
})();
