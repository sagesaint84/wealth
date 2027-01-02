from __future__ import annotations

import re
from typing import Any, Iterable

def clean_text(value: Any) -> str:
    return "" if value is None else str(value).strip()


DEFAULT_SECTOR_MAP = {
    # 반도체
    "005930": "반도체", "005935": "반도체", "000660": "반도체", "0193T0": "반도체", "0193W0": "반도체",
    "091160": "반도체", "240810": "반도체", "353200": "반도체", "395160": "반도체", "471990": "반도체",
    "NVDA": "반도체", "AVGO": "반도체", "TSM": "반도체", "NVDL": "반도체",

    # IT·빅테크
    "AAPL": "IT·빅테크", "MSFT": "IT·빅테크", "035420": "IT·빅테크", "030000": "IT·빅테크",

    # 커뮤니케이션
    "GOOGL": "커뮤니케이션", "GOOG": "커뮤니케이션", "META": "커뮤니케이션",

    # 2차전지·모빌리티
    "364980": "2차전지", "TSLA": "모빌리티·2차전지", "005380": "자동차·운송",

    # 금융·지주
    "0089D0": "금융·지주", "039490": "금융·지주", "055550": "금융·지주", "086790": "금융·지주",
    "091170": "금융·지주", "102970": "금융·지주", "105560": "금융·지주", "138040": "금융·지주", "316140": "금융·지주",

    # 전력·인프라·건설
    "015760": "전력·인프라", "117700": "건설·인프라", "267260": "전력·인프라",
    "487130": "전력·인프라", "487240": "전력·인프라",

    # 방산·조선
    "449450": "방산·우주", "466920": "조선·기계",

    # 바이오·헬스케어
    "244580": "바이오·헬스케어",

    # 소비재·엔터·유통
    "228790": "소비재·뷰티", "475050": "엔터·미디어", "KO": "음료·소비재", "WMT": "도소매·유통",

    # 리츠·부동산
    "481850": "리츠·부동산",

    # 미국 대표지수·ETF
    "QQQM": "미국 대표지수", "SPYG": "미국 대표지수", "QLD": "미국 대표지수", "TQQQ": "미국 대표지수",
    "QNDX": "미국 대표지수", "IVV": "미국 대표지수", "0015B0": "미국 대표지수", "0026S0": "미국 대표지수",
    "0069M0": "미국 대표지수", "0104H0": "미국 대표지수", "0190M0": "미국 대표지수", "379810": "미국 대표지수",

    # 국내 대표지수·ETF
    "069500": "국내 대표지수", "0163Y0": "국내 대표지수", "0088N0": "국내 대표지수",

    # 채권·안전자산
    "TLT": "채권·안전자산",
}


def get_default_sector(code: str, name: str = "") -> str:
    c = str(code).strip().upper()
    if c in DEFAULT_SECTOR_MAP:
        return DEFAULT_SECTOR_MAP[c]
    n = name.upper()
    if any(k in n for k in ["반도체", "SEMICONDUCTOR", "CHIP"]): return "반도체"
    if any(k in n for k in ["2차전지", "배터리", "BATTERY"]): return "2차전지"
    if any(k in n for k in ["금융", "은행", "증권", "지주", "FINANCIAL", "BANK"]): return "금융·지주"
    if any(k in n for k in ["전력", "인프라", "에너지", "ENERGY", "POWER"]): return "전력·인프라"
    if any(k in n for k in ["바이오", "헬스케어", "PHARMA", "BIO", "HEALTH"]): return "바이오·헬스케어"
    if any(k in n for k in ["나스닥", "S&P", "다우", "INDEX", "200", "코스닥"]): return "대표지수·ETF"
    return "기타"


SECTOR_CONFLICT = "분류 확인 필요"


def stock_sector_key(row: dict[str, Any]) -> tuple[str, str, str]:
    market = clean_text(row.get("market")).upper().replace(" ", "")
    if market in {"KR", "KRX", "KOSPI", "KOSDAQ"}:
        market = "KR"
    elif market in {"US", "TOSS_US", "NAS", "NYS", "AMX", "NASDAQ", "NYSE", "AMEX"}:
        market = "US"
    return market, clean_text(row.get("currency")).upper(), clean_text(row.get("code")).upper()


def sector_label(value: Any) -> str:
    return re.sub(r"\s*\((?:보유종목|분류|계획)\)\s*$", "", clean_text(value)).strip()


def stock_sector_index(holdings: Iterable[dict[str, Any]], fallback: Iterable[dict[str, Any]] = ()) -> dict[tuple[str, str, str], set[str]]:
    index: dict[tuple[str, str, str], set[str]] = {}
    for holding in holdings:
        key = stock_sector_key(holding)
        sector = sector_label(holding.get("sector"))
        if key[0] and key[1] and key[2] and sector and sector != SECTOR_CONFLICT:
            index.setdefault(key, set()).add(sector)
    historical: dict[tuple[str, str, str], set[str]] = {}
    for row in fallback:
        key = stock_sector_key(row)
        sector = sector_label(row.get("sector"))
        if all(key) and key not in index and sector and sector != SECTOR_CONFLICT:
            historical.setdefault(key, set()).add(sector)
    index.update(historical)
    return index


def resolve_stock_sector(index: dict, row: dict[str, Any]) -> str:
    sectors = index.get(stock_sector_key(row), set())
    specific = sectors - {"기타"}
    if len(specific) > 1:
        return SECTOR_CONFLICT
    if specific:
        return next(iter(specific))
    if sectors:
        return "기타"
    return sector_label(row.get("sector")) or get_default_sector(row.get("code", ""), row.get("name") or "")


def apply_stock_sector(holdings: Iterable[dict[str, Any]], row: dict[str, Any], sector: str) -> None:
    """Apply an explicitly edited classification to this user's matching instrument."""
    key = stock_sector_key(row)
    if not all(key) or not sector or sector == SECTOR_CONFLICT:
        return
    for holding in holdings:
        if stock_sector_key(holding) == key:
            holding["sector"] = sector
