(() => {
  'use strict';
  function create({document, getDashboard, getActualDividendData, getPnlData}) {
const POPULAR_STOCKS = [
  // 이자 / 현금성 배당 전용 항목 (종목코드 선택 가능)
  { code: "INTEREST_KRW", name: "원화이자", currency: "KRW" },
  { code: "INTEREST_USD", name: "달러이자", currency: "USD" },
  { code: "INTEREST_RP", name: "RP이자", currency: "KRW" },
  { code: "INTEREST_CASH", name: "예탁금이자", currency: "KRW" },

  { code: "005930", name: "삼성전자", currency: "KRW" },
  { code: "005935", name: "삼성전자우", currency: "KRW" },
  { code: "000660", name: "SK하이닉스", currency: "KRW" },
  { code: "373220", name: "LG에너지솔루션", currency: "KRW" },
  { code: "207940", name: "삼성바이오로직스", currency: "KRW" },
  { code: "005380", name: "현대차", currency: "KRW" },
  { code: "000270", name: "기아", currency: "KRW" },
  { code: "068270", name: "셀트리온", currency: "KRW" },
  { code: "035420", name: "NAVER", currency: "KRW" },
  { code: "035720", name: "카카오", currency: "KRW" },
  { code: "005490", name: "POSCO홀딩스", currency: "KRW" },
  { code: "105560", name: "KB금융", currency: "KRW" },
  { code: "055550", name: "신한지주", currency: "KRW" },
  { code: "086790", name: "하나금융지주", currency: "KRW" },
  { code: "316140", name: "우리금융지주", currency: "KRW" },
  { code: "069500", name: "KODEX 200", currency: "KRW" },
  { code: "360750", name: "TIGER 미국S&P500", currency: "KRW" },
  { code: "133690", name: "TIGER 미국나스닥100", currency: "KRW" },
  { code: "379800", name: "KODEX 미국S&P500TR", currency: "KRW" },
  { code: "379810", name: "KODEX 미국나스닥100TR", currency: "KRW" },
  { code: "360200", name: "ACE 미국S&P500", currency: "KRW" },
  { code: "449450", name: "PLUS 고배당주", currency: "KRW" },
  { code: "AAPL", name: "애플 (Apple)", currency: "USD" },
  { code: "MSFT", name: "마이크로소프트 (Microsoft)", currency: "USD" },
  { code: "NVDA", name: "엔비디아 (NVIDIA)", currency: "USD" },
  { code: "GOOGL", name: "알파벳 A (Google)", currency: "USD" },
  { code: "AMZN", name: "아마존 (Amazon)", currency: "USD" },
  { code: "META", name: "메타 (Meta)", currency: "USD" },
  { code: "TSLA", name: "테슬라 (Tesla)", currency: "USD" },
  { code: "QQQ", name: "인베스코 QQQ (Invesco QQQ)", currency: "USD" },
  { code: "QQQM", name: "인베스코 나스닥100 (QQQM)", currency: "USD" },
  { code: "SPY", name: "SPDR S&P 500 (SPY)", currency: "USD" },
  { code: "IVV", name: "iShares Core S&P 500", currency: "USD" },
  { code: "VOO", name: "Vanguard S&P 500", currency: "USD" },
  { code: "SPYG", name: "SPDR Portfolio S&P 500 Growth", currency: "USD" },
  { code: "SCHD", name: "Schwab US Dividend Equity", currency: "USD" },
  { code: "TLT", name: "iShares 20+ Year Treasury Bond", currency: "USD" },
  { code: "TQQQ", name: "ProShares UltraPro QQQ", currency: "USD" },
  { code: "QLD", name: "ProShares Ultra QQQ", currency: "USD" },
];

const POPULAR_IPO_STOCKS = [
  { code: "394420", name: "리센스메디컬", currency: "KRW" },
  { code: "493280", name: "아이엠바이오로직스", currency: "KRW" },
  { code: "408470", name: "한패스", currency: "KRW" },
  { code: "462870", name: "시프트업", currency: "KRW" },
  { code: "475560", name: "더본코리아", currency: "KRW" },
  { code: "278470", name: "에이피알", currency: "KRW" },
  { code: "443060", name: "HD현대마린솔루션", currency: "KRW" },
  { code: "454910", name: "두산로보틱스", currency: "KRW" },
  { code: "450080", name: "에코프로머티", currency: "KRW" },
  { code: "440110", name: "파두", currency: "KRW" },
];
const RECENT_SEARCHED_STOCKS = new Map();
function rememberStock(key, stock) { RECENT_SEARCHED_STOCKS.set(key, stock); }

function getAllKnownStockList() {
  const map = new Map();
  POPULAR_STOCKS.forEach(s => map.set(s.code.toUpperCase(), { ...s }));
  POPULAR_IPO_STOCKS.forEach(s => map.set(s.code.toUpperCase(), { ...s }));
  RECENT_SEARCHED_STOCKS.forEach((s, code) => {
    if (!map.has(code.toUpperCase())) map.set(code.toUpperCase(), { ...s });
  });
  (getDashboard()?.holdings || []).forEach(h => {
    if (h.code) {
      map.set(h.code.toUpperCase(), {
        code: h.code.toUpperCase(),
        name: h.name || h.code,
        currency: h.currency || (h.code.length === 6 && /^\d+$/.test(h.code) ? "KRW" : "USD"),
      });
    }
  });
  (getActualDividendData()?.records || []).forEach(r => {
    if (r.code) {
      map.set(r.code.toUpperCase(), {
        code: r.code.toUpperCase(),
        name: r.name || r.code,
        currency: r.currency || "KRW",
      });
    }
  });
  (getPnlData()?.records || []).forEach(r => {
    if (r.code) {
      map.set(r.code.toUpperCase(), {
        code: r.code.toUpperCase(),
        name: r.name || r.code,
        currency: r.currency || "KRW",
      });
    }
  });
  return [...map.values()];
}

function populateStockDatalists() {
  const list = getAllKnownStockList();
  const codeListEl = document.getElementById("holdingCodeList");
  const nameListEl = document.getElementById("holdingNameList");

  if (codeListEl) {
    window.WealthSelectOptionsView.replace(codeListEl, list.map(s => ({
      value: s.code,
      label: `${s.name} (${s.currency})`,
    })));
  }
  if (nameListEl) {
    window.WealthSelectOptionsView.replace(nameListEl, list.map(s => ({
      value: s.name,
      label: `${s.code} · ${s.currency}`,
    })));
  }
}

    return Object.freeze({getAllKnownStockList, populateStockDatalists, rememberStock});
  }
  window.WealthStockAutocompleteCatalog = Object.freeze({create});
})();
