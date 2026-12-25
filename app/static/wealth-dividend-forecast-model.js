(() => {
  'use strict';
  function kstToday() {
    const parts = new Intl.DateTimeFormat('en-CA', {timeZone:'Asia/Seoul', year:'numeric', month:'2-digit', day:'2-digit'}).formatToParts(new Date());
    const part = type => parts.find(p => p.type === type)?.value;
    return [part('year'),part('month'),part('day')].join('-');
  }
  function key(item) {
    return String(item.code || '').toUpperCase() + '|' + String(item.currency || 'KRW').toUpperCase();
  }
  function confirmedItems(holding) {
    const source = holding.forecast_source || {};
    const quantity = Number(holding.quantity);
    if (!(quantity > 0) || String(holding.currency || 'KRW').toUpperCase() !== 'KRW') return [];
    const dart = source.structured_decision_disclosure;
    const events = [];
    for (const decision of [dart, ...(source.additional_structured_decisions || [])]) {
      if (decision?.structured_verification === true && decision.confirmed_amount === true && decision.confirmed_payment_date === true) {
        events.push({date:decision.payment_date, record:decision.record_date, amount:decision.ordinary_cash_dps_krw,
          receipt:decision.receipt_no, url:decision.viewer_url, source:'opendart_confirmed_disclosure'});
      }
    }
    const seen = new Set();
    return events.flatMap(event => {
      if (typeof event.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(event.date) || !(Number(event.amount) > 0)) return [];
      const identity = event.date + '|' + (event.record || '');
      if (seen.has(identity)) return [];
      seen.add(identity);
      const amount = Number(event.amount);
      return [{account_id:holding.account_id, code:holding.code, name:holding.name, currency:'KRW', quantity,
        payout_orig:quantity * amount, payout_krw:Math.round(quantity * amount),
        forecast_source:event.source, payment_date:event.date, receipt_no:event.receipt,
        record_date:event.record,
        source_url:event.url, per_share_orig:amount}];
    });
  }
  function paymentWindowItems(data, today = kstToday()) {
    return (data?.holding_dividends || []).flatMap(holding => {
      if (String(holding.currency || 'KRW').toUpperCase() !== 'KRW' || !(Number(holding.quantity) > 0)) return [];
      const source = holding.forecast_source || {};
      const seen = new Set();
      return [source.structured_decision_disclosure, ...(source.additional_structured_decisions || [])].flatMap(d => {
        const w = d?.payment_window;
        if (d?.structured_verification !== true || d.confirmed_amount !== true || d.confirmed_payment_date === true
            || !w || !/^\d{4}-\d{2}-\d{2}$/.test(w.start) || !/^\d{4}-\d{2}-\d{2}$/.test(w.end)
            || w.end < today || !d.record_date || seen.has(d.record_date) || !(Number(d.ordinary_cash_dps_krw) > 0)) return [];
        seen.add(d.record_date);
        const amount = Number(d.ordinary_cash_dps_krw);
        return [{account_id:holding.account_id, code:holding.code, name:holding.name, quantity:Number(holding.quantity), currency:'KRW',
          payout_krw:Math.round(Number(holding.quantity) * amount), per_share_orig:amount,
          timing_label:`배당기준일 ${w.start} · 지급기한 ${w.end} (계산)`, record_date:d.record_date,
          window_end:w.end, period:w.end.slice(0, 7),
          basis_label:'OpenDART 지급기한 공시', basis_url:d.viewer_url}];
      });
    });
  }
  function futureSchedule(data, today = kstToday(), {includeEstimates = false} = {}) {
    const [year, month] = today.split('-').map(Number);
    if (!year || !month || month > 12) return [];
    const holdingRows = data?.holding_dividends || [];
    const holdings = new Map(holdingRows.map(row => [key(row), row]));
    const raw = window.WealthDividendSummaryView.normalizeMonthlyDividendSchedule(data?.monthly_schedule);
    const byMonth = new Map(raw.map(row => [Number(row.month), row]));
    const confirmed = holdingRows.flatMap(confirmedItems);
    const confirmedEvents = new Set(confirmed.filter(item => item.record_date)
      .map(item => key(item) + '|' + item.record_date));
    // A disclosed payment deadline is a planning date, never a confirmed payment date.
    const windowEstimates = paymentWindowItems(data, today)
      .filter(item => !confirmedEvents.has(key(item) + '|' + item.record_date)).map(item => ({
      ...item, payout_orig:item.payout_krw, forecast_source:'opendart_payment_window_estimate',
      estimated_payment_date:item.window_end, timing_label:`${item.window_end} 예상 · 지급기한 기준`,
      source_url:item.basis_url
    }));
    return Array.from({length:12}, (_, offset) => {
      const date = new Date(Date.UTC(year, month - 1 + offset, 1));
      const y = date.getUTCFullYear(), m = date.getUTCMonth() + 1;
      const period = String(y) + '-' + String(m).padStart(2, '0');
      const official = confirmed.filter(item => item.payment_date >= today && item.payment_date.startsWith(period));
      const officialKeys = new Set(official.map(key));
      const planned = windowEstimates.filter(item => item.period === period && !officialKeys.has(key(item)));
      const plannedKeys = new Set(planned.map(key));
      const monthItems = byMonth.get(m)?.items || [];
      const datedKeys = new Set(monthItems.filter(item =>
        typeof item.payment_date === 'string' && item.payment_date >= today && item.payment_date.startsWith(period)
      ).map(key));
      const estimates = !includeEstimates ? [] : monthItems.filter(item => {
        if (officialKeys.has(key(item)) || plannedKeys.has(key(item))) return false;
        const payment = typeof item.payment_date === 'string' ? item.payment_date.slice(0, 10) : '';
        if (payment) return /^\d{4}-\d{2}-\d{2}$/.test(payment) && payment >= today && payment.startsWith(period);
        // A month-only estimate has no confirmed day. Keep this month
        // available for planning until it ends.
        return !datedKeys.has(key(item));
      });
      const items = [...official, ...planned, ...estimates].map(item => {
        const source = holdings.get(key(item))?.forecast_source || {};
        const numeric = item.forecast_source || source.numeric_source || 'unknown';
        const labels = {
          opendart_confirmed_disclosure:'OpenDART 공시',
          opendart_payment_window_estimate:'OpenDART 지급기한 기준 예상',
          opendart_historical_fill:'OpenDART 과거 배당 이력', yahoo_history:'Yahoo 배당 이력',
          kodex_distribution_history:'KODEX 분배금 지급 이력',
          naver:'네이버 시장 자료', legacy_fallback:'기존 배당 추정', unknown:'근거 확인 불가'
        };
        const url = item.source_url || (numeric === 'naver' && item.code
          ? 'https://finance.naver.com/item/main.naver?code=' + encodeURIComponent(item.code)
          : numeric === 'yahoo_history' && item.code
            ? 'https://finance.yahoo.com/quote/' + encodeURIComponent(item.code) + '/history/'
            : source.structured_decision_disclosure?.viewer_url || null);
        const stale = (numeric === 'opendart_confirmed_disclosure' && source.cache_stale);
        return {...item, basis_label:(labels[numeric] || numeric) + (stale ? ' · 갱신 실패' : ''),
          basis_url:typeof url === 'string' && url.startsWith('https://') ? url : null,
          dated:Boolean(item.payment_date), period,
          per_share_orig:item.per_share_orig ?? (Number(item.quantity) > 0 ? Number(item.payout_orig) / Number(item.quantity) : null)};
      });
      return {year:y, month:m, period, items, total_krw:items.reduce((sum, item) => sum + Number(item.payout_krw || 0), 0)};
    });
  }
  window.WealthDividendForecastModel = Object.freeze({kstToday, futureSchedule, confirmedItems, paymentWindowItems});
})();
