"""Shared parsing of Naver stock search responses."""

import re


def search_currency(code: str, name: str, *, domestic_item: bool = False, currency: str | None = None) -> str:
    if currency in {"KRW", "USD"}:
        return currency
    # The domestic Naver item route supports numeric and mixed KRX codes.
    if domestic_item and re.fullmatch(r"[0-9A-Z]{6}", code.upper()) and any(ch.isdigit() for ch in code):
        return "KRW"
    return "KRW" if (code.isdigit() and len(code) == 6) or any("가" <= ch <= "힣" for ch in name) else "USD"


def parse_search_results(html: str) -> list[dict[str, str]]:
    results: list[dict[str, str]] = []
    seen: set[str] = set()
    # 2. 검색 결과 테이블 파싱
    matches = re.findall(r'href="/item/main\.(?:naver|nhn)\?code=([0-9A-Za-z]+)"[^>]*>(.*?)</a>', html)
    for code, raw_name in matches:
        clean_code = code.strip()
        clean_name = re.sub(r'<[^>]+>', '', raw_name).strip()
        if clean_code not in seen and clean_name:
            seen.add(clean_code)
            curr = search_currency(clean_code, clean_name, domestic_item=True, currency="KRW")
            results.append({"code": clean_code, "name": clean_name, "currency": curr})
            if len(results) >= 10:
                break
    return results
