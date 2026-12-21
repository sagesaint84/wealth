(() => {
  'use strict';
  function create({signal,current,label,onDenied}) {
    return async function request(url, payload, method = 'POST') {
      const response = await fetch(url,{signal,cache:'no-store',method:payload ? method : 'GET',
        headers:payload ? {'Content-Type':'application/json'} : {},body:payload ? JSON.stringify(payload) : undefined});
      const result = await response.json().catch(() => null);
      if (response.ok && !result) throw new Error(label('JOURNAL_UNAVAILABLE'));
      if (!current()) throw new Error('화면 변경');
      if (!response.ok) {
        const code = response.status === 429 && result?.code !== 'ORDER_RATE_LIMITED' ?
          'REQUEST_LIMITED' : result?.code;
        if (response.status === 401 || (response.status === 403 && code !== 'ORIGIN_DENIED') || ['ACCOUNT_SCOPE_CHANGED','ORDER_AUTH_CHANGED','OPENAPI_REQUIRED'].includes(code)) onDenied(response.status);
        throw new Error(label(code));
      }
      return result;
    };
  }
  window.WealthTradeJournalReadTransport=Object.freeze({create});
})();
