from __future__ import annotations

import json
import logging
import re
import urllib.parse
from pathlib import Path
from typing import Any
import httpx

from app.services.ipo.identity import is_spac_ipo, normalize_ipo_stock_code, spac_name_key
from app.services.network_policy import external_network_allowed
from app.services.stock_search_parser import parse_search_results, search_currency
from app.services.stock_master_catalog import KR_STOCK_ALIAS_MAP, US_STOCK_NAME_MAP, US_STOCK_CODE_MAP
from app.services.stock_master_storage import (
    read_stock_master_cache, write_stock_master_cache, index_legacy_stock_records,
)

logger = logging.getLogger(__name__)

ROOT_DIR = Path(__file__).resolve().parents[2]
DATA_DIR = ROOT_DIR / "data"
STOCK_MASTER_CACHE_FILE = DATA_DIR / "stock_master_cache.json"

_NAME_TO_CODE_MAP: dict[str, str] = {}
_CODE_TO_NAME_MAP: dict[str, str] = {}
_INITIALIZED: bool = False


def _normalize_key(text: str) -> str:
    return re.sub(r"[^a-zA-Z0-9가-힣]", "", str(text or "")).upper()


def load_stock_master_cache() -> None:
    global _NAME_TO_CODE_MAP, _CODE_TO_NAME_MAP, _INITIALIZED
    DATA_DIR.mkdir(parents=True, exist_ok=True)

    # 1. 로컬 캐시 파일 로드
    if STOCK_MASTER_CACHE_FILE.exists():
        try:
            data = read_stock_master_cache(STOCK_MASTER_CACHE_FILE)
            name_to_code = data.get("name_to_code", {})
            code_to_name = data.get("code_to_name", {})
            for n, c in name_to_code.items():
                _NAME_TO_CODE_MAP[n] = c
                _NAME_TO_CODE_MAP[_normalize_key(n)] = c
            for c, n in code_to_name.items():
                _CODE_TO_NAME_MAP[c] = n
        except Exception as e:
            logger.warning(f"종목 마스터 캐시 파일 로드 실패: {e}")

    # 2. 국내 주요 별칭 및 미국 사전 등록 (최우선)
    for name, code in KR_STOCK_ALIAS_MAP.items():
        _NAME_TO_CODE_MAP[name] = code
        _NAME_TO_CODE_MAP[_normalize_key(name)] = code
        if code not in _CODE_TO_NAME_MAP or len(name) > len(_CODE_TO_NAME_MAP.get(code, "")):
            _CODE_TO_NAME_MAP[code] = name

    for name, ticker in US_STOCK_NAME_MAP.items():
        _NAME_TO_CODE_MAP[name] = ticker
        _NAME_TO_CODE_MAP[_normalize_key(name)] = ticker
        if ticker not in _CODE_TO_NAME_MAP:
            _CODE_TO_NAME_MAP[ticker] = name

    # 3. 대시보드 기존 holdings, dividend, pnl 데이터 인덱싱
    _index_existing_dashboard_records()
    _INITIALIZED = True


def save_stock_master_cache() -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    try:
        write_stock_master_cache(STOCK_MASTER_CACHE_FILE, _NAME_TO_CODE_MAP, _CODE_TO_NAME_MAP)
    except Exception as e:
        logger.warning(f"종목 마스터 캐시 저장 실패: {e}")


def _index_existing_dashboard_records() -> None:
    index_legacy_stock_records(DATA_DIR, _NAME_TO_CODE_MAP, _CODE_TO_NAME_MAP, _normalize_key)


async def sync_stock_master_online() -> None:
    global _NAME_TO_CODE_MAP, _CODE_TO_NAME_MAP
    if not _INITIALIZED:
        load_stock_master_cache()
    network_allowed = external_network_allowed()

    headers = {"User-Agent": "Mozilla/5.0"}
    
    # 1. 국내 상장 ETF 전체 수집 (네이버 증권 ETF API)
    try:
        if network_allowed:
            async with httpx.AsyncClient(timeout=8.0) as client:
                resp = await client.get("https://finance.naver.com/api/sise/etfItemList.nhn", headers=headers)
                if resp.status_code == 200:
                    data = json.loads(resp.content.decode("cp949", errors="ignore"))
                    items = data.get("result", {}).get("etfItemList", [])
                    for item in items:
                        c = str(item.get("itemcode", "")).strip()
                        n = str(item.get("itemname", "")).strip()
                        if c and n:
                            _CODE_TO_NAME_MAP[c] = n
                            _NAME_TO_CODE_MAP[n] = c
                            _NAME_TO_CODE_MAP[_normalize_key(n)] = c
                    logger.info(f"국내 ETF 마스터 동기화 완료: {len(items)}개")
    except Exception as e:
        logger.warning(f"ETF 마스터 동기화 실패: {e}")

    # 2. KRX 상장법인목록 전체 수집 (KIND)
    try:
        from app.services.kind_pc_aux_cache import corp_master
        pc_rows = corp_master()
        if pc_rows is not None:
            for row in pc_rows:
                n, c = row["company_name"], row["stock_code"]
                _CODE_TO_NAME_MAP[c] = n
                _NAME_TO_CODE_MAP[n] = c
                _NAME_TO_CODE_MAP[_normalize_key(n)] = c
            logger.info("PC KIND 상장법인 마스터 동기화 완료: %d개", len(pc_rows))
        elif network_allowed:
            async with httpx.AsyncClient(timeout=10.0, follow_redirects=True) as client:
                resp = await client.get("https://kind.krx.co.kr/corpgeneral/corpList.do?method=download&searchType=13", headers=headers)
                if resp.status_code == 200:
                    text = resp.content.decode("euc-kr", errors="ignore")
                    rows = re.findall(r"<tr>(.*?)</tr>", text, re.DOTALL)
                    krx_count = 0
                    for row in rows[1:]:
                        cols = [re.sub(r"<[^>]+>", "", td).strip() for td in re.findall(r"<td[^>]*>(.*?)</td>", row, re.DOTALL)]
                        if len(cols) >= 3:
                            n = cols[0]
                            c = cols[2].zfill(6)
                            if n and c:
                                _CODE_TO_NAME_MAP[c] = n
                                _NAME_TO_CODE_MAP[n] = c
                                _NAME_TO_CODE_MAP[_normalize_key(n)] = c
                                krx_count += 1
                    logger.info(f"KRX 상장법인 마스터 동기화 완료: {krx_count}개")
    except Exception as e:
        logger.warning(f"KRX 상장법인 마스터 동기화 실패: {e}")

    # 3. 미국 종목 사전 재보강 (덮어쓰기 방지)
    for name, ticker in US_STOCK_NAME_MAP.items():
        _NAME_TO_CODE_MAP[name] = ticker
        _NAME_TO_CODE_MAP[_normalize_key(name)] = ticker
        _CODE_TO_NAME_MAP[ticker] = name

    save_stock_master_cache()


def search_naver_finance(query: str) -> list[dict[str, str]]:
    """네이버 증권에서 종목명 또는 코드로 실시간 검색하여 (code, name, currency) 목록을 반환한다."""
    q = str(query or "").strip()
    if not external_network_allowed():
        return []
    if not q or len(q) < 2:
        return []

    headers = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"}
    results: list[dict[str, str]] = []

    try:
        try:
            q_enc = urllib.parse.quote(q.encode("euc-kr"))
        except Exception:
            q_enc = urllib.parse.quote(q)

        url = f"https://finance.naver.com/search/search.naver?query={q_enc}"
        with httpx.Client(timeout=3.5, follow_redirects=True) as client:
            resp = client.get(url, headers=headers)
            html = resp.content.decode("cp949", errors="ignore")

            # 1. 단일 종목 즉시 일치 스크립트 체크 (<SCRIPT>parent.location.href='/item/main.naver?code=XXXXXX';</SCRIPT>)
            redirect_match = re.search(r"code=([0-9A-Za-z]+)", html)
            if len(html) < 350 and redirect_match:
                code = redirect_match.group(1).strip()
                name = q
                try:
                    det_resp = client.get(f"https://finance.naver.com/item/main.naver?code={code}", headers=headers, timeout=2.0)
                    det_html = det_resp.content.decode("utf-8", errors="ignore")
                    m = re.search(r'<h2><a[^>]*>(.*?)</a></h2>', det_html) or re.search(r'<title>(.*?)\s*:', det_html)
                    if m:
                        name = m.group(1).strip()
                except Exception:
                    pass
                curr = search_currency(code, name, domestic_item=True, currency="KRW")
                return [{"code": code, "name": name, "currency": curr}]

            results = parse_search_results(html)
    except Exception as e:
        logger.debug(f"네이버 증권 검색 오류 ({q}): {e}")

    return results


async def search_naver_finance_async(query: str) -> list[dict[str, str]]:
    """네이버 증권에서 종목명 또는 코드로 비동기 실시간 검색하여 (code, name, currency) 목록을 반환한다."""
    q = str(query or "").strip()
    if not external_network_allowed():
        return []
    if not q or len(q) < 2:
        return []

    headers = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"}
    results: list[dict[str, str]] = []

    try:
        try:
            q_enc = urllib.parse.quote(q.encode("euc-kr"))
        except Exception:
            q_enc = urllib.parse.quote(q)

        url = f"https://finance.naver.com/search/search.naver?query={q_enc}"
        async with httpx.AsyncClient(timeout=3.5, follow_redirects=True) as client:
            resp = await client.get(url, headers=headers)
            html = resp.content.decode("cp949", errors="ignore")

            # 1. 단일 종목 즉시 일치 스크립트 체크 (<SCRIPT>parent.location.href='/item/main.naver?code=XXXXXX';</SCRIPT>)
            redirect_match = re.search(r"code=([0-9A-Za-z]+)", html)
            if len(html) < 350 and redirect_match:
                code = redirect_match.group(1).strip()
                name = q
                try:
                    det_resp = await client.get(f"https://finance.naver.com/item/main.naver?code={code}", headers=headers, timeout=2.0)
                    det_html = det_resp.content.decode("utf-8", errors="ignore")
                    m = re.search(r'<h2><a[^>]*>(.*?)</a></h2>', det_html) or re.search(r'<title>(.*?)\s*:', det_html)
                    if m:
                        name = m.group(1).strip()
                except Exception:
                    pass
                curr = search_currency(code, name, domestic_item=True, currency="KRW")
                return [{"code": code, "name": name, "currency": curr}]

            results = parse_search_results(html)
    except Exception as e:
        logger.debug(f"네이버 증권 비동기 검색 오류 ({q}): {e}")

    return results


def _merge_naver_results(
    q: str,
    norm_q: str,
    naver_items: list[dict[str, str]],
    suggestions: list[dict[str, str]],
    is_found: bool,
    code: str,
    name: str,
    curr: str,
) -> tuple[bool, str, str, str, list[dict[str, str]]]:
    if not naver_items:
        best_code = code if is_found else (suggestions[0]["code"] if suggestions else "")
        best_name = name if is_found else (suggestions[0]["name"] if suggestions else q)
        best_curr = curr if is_found else (suggestions[0]["currency"] if suggestions else "KRW")
        return (is_found, best_code, best_name, best_curr, suggestions)

    cache_updated = False
    seen_codes = {s["code"] for s in suggestions}

    for item in naver_items:
        c = item["code"]
        n = item["name"]
        item_curr = item.get("currency", "KRW")
        if c not in seen_codes:
            seen_codes.add(c)
            suggestions.append({"code": c, "name": n, "currency": item_curr})

        # 동적 로컬 캐시 확장
        if c not in _CODE_TO_NAME_MAP:
            _CODE_TO_NAME_MAP[c] = n
            _NAME_TO_CODE_MAP[n] = c
            _NAME_TO_CODE_MAP[_normalize_key(n)] = c
            cache_updated = True

    if cache_updated:
        try:
            save_stock_master_cache()
        except Exception as e:
            logger.debug(f"캐시 저장 실패: {e}")

    if not is_found and suggestions:
        matched_item = None
        for item in suggestions:
            if item["name"] == q or _normalize_key(item["name"]) == norm_q:
                matched_item = item
                break
        if not matched_item:
            matched_item = suggestions[0]

        best_code = matched_item["code"]
        best_name = matched_item["name"]
        best_curr = matched_item["currency"]
        is_found = bool(best_code)
    else:
        best_code = code if is_found else (suggestions[0]["code"] if suggestions else "")
        best_name = name if is_found else (suggestions[0]["name"] if suggestions else q)
        best_curr = curr if is_found else (suggestions[0]["currency"] if suggestions else "KRW")

    return (is_found, best_code, best_name, best_curr, suggestions[:8])


def _search_public_ipo(query: str) -> tuple[dict[str, Any] | None, bool]:
    """Return public IPO matches and whether the result represents an exact query."""
    from app.services.ipo.store import IpoStorageError, read_market_store_read_only

    code = normalize_ipo_stock_code(query)
    key = _normalize_key(query)
    if not code and (query.isascii() or len(key) < 2):
        return None, False
    if code and code in US_STOCK_CODE_MAP:
        return None, False
    if code and code.isdigit() and code in _CODE_TO_NAME_MAP:
        row = {"code": code, "name": _CODE_TO_NAME_MAP[code], "currency": "KRW"}
        return {"found": True, **row, "suggestions": [row]}, True
    try:
        records = read_market_store_read_only()["ipos"]
    except (IpoStorageError, OSError):
        return None, False

    exact_code, exact_name, partial = {}, {}, {}
    for item in records:
        if not isinstance(item, dict):
            continue
        item_code = normalize_ipo_stock_code(item.get("stock_code"))
        name = str(item.get("company_name") or "").strip()
        if not item_code or not name:
            continue
        row = {"code": item_code, "name": name, "currency": "KRW"}
        name_key = _normalize_key(name)
        if code and item_code == code:
            exact_code.setdefault(item_code, row)
        elif not query.isascii() and name_key == key:
            exact_name.setdefault(item_code, row)
        elif not query.isascii() and key in name_key:
            partial.setdefault(item_code, row)

    query_ipo = {"company_name": query}
    if not code and not exact_name and is_spac_ipo(query_ipo):
        alias_key = spac_name_key(query_ipo)
        related = [
            item for item in records if isinstance(item, dict)
            and is_spac_ipo(item) and spac_name_key(item) == alias_key
        ]
        if related or "기업인수목적" in query:
            from app.services.ipo.display import display_records

            known_alias = any(_normalize_key(str(item.get("company_name") or "")) == key for item in related)

            coded = [item for item in related if normalize_ipo_stock_code(item.get("stock_code"))]
            official_codes = {normalize_ipo_stock_code(item["stock_code"]) for item in coded}
            # A spelling match only selects candidates. The existing projection
            # must prove that every candidate belongs to the same offering.
            if (not known_alias or len(official_codes) != 1 or not all(item.get("ipo_id") for item in related)
                    or len(display_records(related)) != 1):
                return {"found": False, "code": "", "name": query, "currency": "KRW", "suggestions": []}, True
            official_code = next(iter(official_codes))
            exact_name[official_code] = {
                "code": official_code,
                "name": str(coded[0]["company_name"]).strip(),
                "currency": "KRW",
            }

    exact = exact_code or exact_name
    local_code = _NAME_TO_CODE_MAP.get(query) or _NAME_TO_CODE_MAP.get(key)
    if exact_name and local_code:
        exact_name.setdefault(local_code, {
            "code": local_code,
            "name": _CODE_TO_NAME_MAP.get(local_code, query),
            "currency": "USD" if local_code in US_STOCK_CODE_MAP else "KRW",
        })
    if not exact and not partial:
        return None, False
    suggestions = list((exact or partial).values())
    if len(exact) == 1:
        return {"found": True, **next(iter(exact.values())), "suggestions": suggestions[:8]}, True
    # An ambiguous or partial IPO name is a suggestion, not an autofill decision.
    return {"found": False, "code": "", "name": query, "currency": "KRW", "suggestions": suggestions[:8]}, bool(exact)


def search_stock_by_name(query: str) -> dict[str, Any]:
    from app.services.stock_master_search import search_stock_by_name as operation
    return operation(query)


async def async_search_stock_by_name(query: str) -> dict[str, Any]:
    from app.services.stock_master_search import async_search_stock_by_name as operation
    return await operation(query)


def resolve_stock_info(code: str = "", name: str = "", currency: str = "") -> tuple[str, str, str]:
    from app.services.stock_master_search import resolve_stock_info as operation
    return operation(code, name, currency)
