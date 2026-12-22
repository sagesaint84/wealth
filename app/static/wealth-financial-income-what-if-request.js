(() => {
  'use strict';
  const API_PATH = '/api/dividends/financial-income-what-if';
  async function request(payload) {
    const response = await fetch(API_PATH, {
      method: 'POST', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data?.detail?.code || `HTTP_${response.status}`);
    return data;
  }
  window.WealthFinancialIncomeWhatIfRequest = Object.freeze({ request });
})();
