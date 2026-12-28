"""Implementation delegated by the public service facade.

Runtime service references retain existing integration hooks.
"""
from __future__ import annotations

def search_stock_by_name(query):
    """종목명 또는 약칭으로 최적의 종목코드와 통화를 검색한다 (네이버 증권 동기 Fallback 포함)."""
    import app.services.stock_master as services
    if not services._INITIALIZED:
        services.load_stock_master_cache()
    services.refresh_domestic_listing_index()

    q = str(query or "").strip()
    if not q:
        return {"found": False, "code": "", "name": "", "currency": "KRW", "suggestions": []}

    norm_q = services._normalize_key(q)

    # 0. 이자(원화이자, 달러이자, RP이자 등) 전용 처리 (화이자 주식 오매칭 방지)
    is_interest_query = ("이자" in norm_q or "예탁금" in norm_q or norm_q.startswith("interest")) and norm_q != "화이자" and not norm_q.startswith("화이자")
    if is_interest_query:
        if "달러" in norm_q or "외화" in norm_q or "usd" in norm_q.lower() or norm_q == "interestusd":
            return {
                "found": True,
                "code": "INTEREST_USD",
                "name": "달러이자",
                "currency": "USD",
                "suggestions": [
                    {"code": "INTEREST_USD", "name": "달러이자", "currency": "USD"},
                    {"code": "INTEREST_KRW", "name": "원화이자", "currency": "KRW"},
                ]
            }
        elif "rp" in norm_q.lower() or norm_q == "interestrp":
            return {
                "found": True,
                "code": "INTEREST_RP",
                "name": "RP이자",
                "currency": "KRW",
                "suggestions": [
                    {"code": "INTEREST_RP", "name": "RP이자", "currency": "KRW"},
                ]
            }
        elif "예탁금" in norm_q or norm_q == "interestcash":
            return {
                "found": True,
                "code": "INTEREST_CASH",
                "name": "예탁금이자",
                "currency": "KRW",
                "suggestions": [
                    {"code": "INTEREST_CASH", "name": "예탁금이자", "currency": "KRW"},
                ]
            }
        elif "원화" in norm_q or norm_q == "이자" or norm_q == "interestkrw":
            return {
                "found": True,
                "code": "INTEREST_KRW",
                "name": "원화이자",
                "currency": "KRW",
                "suggestions": [
                    {"code": "INTEREST_KRW", "name": "원화이자", "currency": "KRW"},
                    {"code": "INTEREST_USD", "name": "달러이자", "currency": "USD"},
                ]
            }
        else:
            return {
                "found": True,
                "code": "INTEREST_KRW",
                "name": q,
                "currency": "KRW",
                "suggestions": [
                    {"code": "INTEREST_KRW", "name": "원화이자", "currency": "KRW"},
                    {"code": "INTEREST_USD", "name": "달러이자", "currency": "USD"},
                ]
            }

    ipo_result, exact_ipo_match = services._search_public_ipo(q)
    if exact_ipo_match:
        return ipo_result

    code, name, curr = services.resolve_stock_info(code="", name=q)
    is_found = bool(code and code != q)

    # 부분 일치 후보 리스트 (최대 8개)
    suggestions: list[dict[str, str]] = []

    # 1. 완전 일치 후보
    if is_found:
        suggestions.append({"code": code, "name": name, "currency": curr})

    # 2. 접두사, 포함, 토큰 분리 일치 후보군 탐색
    matches: list[tuple[int, int, str, str]] = []
    seen_codes = {code} if is_found else set()
    tokens = [services.re.sub(r'[^a-zA-Z0-9가-힣]', '', t).upper() for t in services.re.findall(r'[a-zA-Z0-9]+|[가-힣]+', q)]
    tokens = [t for t in tokens if t]

    for c, n in services._CODE_TO_NAME_MAP.items():
        if c in seen_codes:
            continue
        norm_n = services._normalize_key(n)
        norm_c = services._normalize_key(c)
        if norm_n.startswith(norm_q) or norm_c.startswith(norm_q):
            matches.append((0, len(norm_n), c, n))
            seen_codes.add(c)
        elif norm_q in norm_n or norm_q in norm_c:
            matches.append((1, len(norm_n), c, n))
            seen_codes.add(c)
        elif tokens and all(t in norm_n for t in tokens):
            matches.append((2, len(norm_n), c, n))
            seen_codes.add(c)
        if len(matches) >= 30:
            break

    matches.sort()
    for _, _, c, n in matches[:5]:
        _, _, item_curr = services.resolve_stock_info(code=c, name=n)
        suggestions.append({"code": c, "name": n, "currency": item_curr})

    # 네이버 증권 실시간 검색 연동 (로컬에서 미발견되었거나 추천 수가 부족한 경우)
    if not is_found or len(suggestions) < 3:
        naver_items = services.search_naver_finance(q)
        is_found, best_code, best_name, best_curr, suggestions = services._merge_naver_results(
            q, norm_q, naver_items, suggestions, is_found, code, name, curr
        )
    else:
        best_code = code if is_found else (suggestions[0]["code"] if suggestions else "")
        best_name = name if is_found else (suggestions[0]["name"] if suggestions else q)
        best_curr = curr if is_found else (suggestions[0]["currency"] if suggestions else "KRW")

    if ipo_result:
        by_code = {item["code"]: item for item in suggestions}
        for item in ipo_result["suggestions"]:
            by_code.setdefault(item["code"], item)
        suggestions = list(by_code.values())[:8]
    return {
        "found": bool(best_code),
        "code": best_code,
        "name": best_name,
        "currency": best_curr,
        "suggestions": suggestions,
    }


async def async_search_stock_by_name(query):
    """종목명 또는 약칭으로 최적의 종목코드와 통화를 비동기로 검색한다 (네이버 증권 비동기 실시간 검색 포함)."""
    import app.services.stock_master as services
    if not services._INITIALIZED:
        services.load_stock_master_cache()
    services.refresh_domestic_listing_index()

    q = str(query or "").strip()
    if not q:
        return {"found": False, "code": "", "name": "", "currency": "KRW", "suggestions": []}

    norm_q = services._normalize_key(q)

    # 0. 이자(원화이자, 달러이자, RP이자 등) 전용 처리 (화이자 주식 오매칭 방지)
    is_interest_query = ("이자" in norm_q or "예탁금" in norm_q or norm_q.startswith("interest")) and norm_q != "화이자" and not norm_q.startswith("화이자")
    if is_interest_query:
        if "달러" in norm_q or "외화" in norm_q or "usd" in norm_q.lower() or norm_q == "interestusd":
            return {
                "found": True,
                "code": "INTEREST_USD",
                "name": "달러이자",
                "currency": "USD",
                "suggestions": [
                    {"code": "INTEREST_USD", "name": "달러이자", "currency": "USD"},
                    {"code": "INTEREST_KRW", "name": "원화이자", "currency": "KRW"},
                ]
            }
        elif "rp" in norm_q.lower() or norm_q == "interestrp":
            return {
                "found": True,
                "code": "INTEREST_RP",
                "name": "RP이자",
                "currency": "KRW",
                "suggestions": [
                    {"code": "INTEREST_RP", "name": "RP이자", "currency": "KRW"},
                ]
            }
        elif "예탁금" in norm_q or norm_q == "interestcash":
            return {
                "found": True,
                "code": "INTEREST_CASH",
                "name": "예탁금이자",
                "currency": "KRW",
                "suggestions": [
                    {"code": "INTEREST_CASH", "name": "예탁금이자", "currency": "KRW"},
                ]
            }
        elif "원화" in norm_q or norm_q == "이자" or norm_q == "interestkrw":
            return {
                "found": True,
                "code": "INTEREST_KRW",
                "name": "원화이자",
                "currency": "KRW",
                "suggestions": [
                    {"code": "INTEREST_KRW", "name": "원화이자", "currency": "KRW"},
                    {"code": "INTEREST_USD", "name": "달러이자", "currency": "USD"},
                ]
            }
        else:
            return {
                "found": True,
                "code": "INTEREST_KRW",
                "name": q,
                "currency": "KRW",
                "suggestions": [
                    {"code": "INTEREST_KRW", "name": "원화이자", "currency": "KRW"},
                    {"code": "INTEREST_USD", "name": "달러이자", "currency": "USD"},
                ]
            }

    ipo_result, exact_ipo_match = services._search_public_ipo(q)
    if exact_ipo_match:
        return ipo_result

    code, name, curr = services.resolve_stock_info(code="", name=q)
    is_found = bool(code and code != q)

    # 부분 일치 후보 리스트 (최대 8개)
    suggestions: list[dict[str, str]] = []

    # 1. 완전 일치 후보
    if is_found:
        suggestions.append({"code": code, "name": name, "currency": curr})

    # 2. 접두사, 포함, 토큰 분리 일치 후보군 탐색
    matches: list[tuple[int, int, str, str]] = []
    seen_codes = {code} if is_found else set()
    tokens = [services.re.sub(r'[^a-zA-Z0-9가-힣]', '', t).upper() for t in services.re.findall(r'[a-zA-Z0-9]+|[가-힣]+', q)]
    tokens = [t for t in tokens if t]

    for c, n in services._CODE_TO_NAME_MAP.items():
        if c in seen_codes:
            continue
        norm_n = services._normalize_key(n)
        norm_c = services._normalize_key(c)
        if norm_n.startswith(norm_q) or norm_c.startswith(norm_q):
            matches.append((0, len(norm_n), c, n))
            seen_codes.add(c)
        elif norm_q in norm_n or norm_q in norm_c:
            matches.append((1, len(norm_n), c, n))
            seen_codes.add(c)
        elif tokens and all(t in norm_n for t in tokens):
            matches.append((2, len(norm_n), c, n))
            seen_codes.add(c)
        if len(matches) >= 30:
            break

    matches.sort()
    for _, _, c, n in matches[:5]:
        _, _, item_curr = services.resolve_stock_info(code=c, name=n)
        suggestions.append({"code": c, "name": n, "currency": item_curr})

    # 네이버 증권 비동기 실시간 검색 연동 (로컬에서 미발견되었거나 추천 수가 부족한 경우)
    if not is_found or len(suggestions) < 3:
        naver_items = await services.search_naver_finance_async(q)
        is_found, best_code, best_name, best_curr, suggestions = services._merge_naver_results(
            q, norm_q, naver_items, suggestions, is_found, code, name, curr
        )
    else:
        best_code = code if is_found else (suggestions[0]["code"] if suggestions else "")
        best_name = name if is_found else (suggestions[0]["name"] if suggestions else q)
        best_curr = curr if is_found else (suggestions[0]["currency"] if suggestions else "KRW")

    if ipo_result:
        by_code = {item["code"]: item for item in suggestions}
        for item in ipo_result["suggestions"]:
            by_code.setdefault(item["code"], item)
        suggestions = list(by_code.values())[:8]
    return {
        "found": bool(best_code),
        "code": best_code,
        "name": best_name,
        "currency": best_curr,
        "suggestions": suggestions,
    }


def resolve_stock_info(code, name, currency):
    import app.services.stock_master as services
    if not services._INITIALIZED:
        services.load_stock_master_cache()
    services.refresh_domestic_listing_index()

    code = str(code or "").strip()
    name = str(name or "").strip()
    curr = str(currency or "").strip().upper()

    if not code and not name:
        return ("", "", curr or "KRW")

    norm_name = services._normalize_key(name)
    norm_code = services._normalize_key(code)

    # 0. 이자(원화이자, 달러이자, RP이자, 예탁금이자 등) 전용 항목 처리 (화이자 주식 오매칭 방지)
    is_interest_item = (
        ("이자" in norm_name or "예탁금" in norm_name or code.startswith("INTEREST_"))
        and norm_name != "화이자"
        and not norm_name.startswith("화이자")
    )
    if is_interest_item:
        if "달러" in norm_name or "외화" in norm_name or "usd" in norm_name.lower() or code == "INTEREST_USD":
            return (code or "INTEREST_USD", name or "달러이자", "USD")
        elif "rp" in norm_name.lower() or code == "INTEREST_RP":
            return (code or "INTEREST_RP", name or "RP이자", curr or "KRW")
        elif "예탁금" in norm_name or code == "INTEREST_CASH":
            return (code or "INTEREST_CASH", name or "예탁금이자", curr or "KRW")
        elif "원화" in norm_name or norm_name == "이자" or code == "INTEREST_KRW":
            return (code or "INTEREST_KRW", name or "원화이자", curr or "KRW")
        else:
            return (code or "INTEREST_KRW", name, curr or "KRW")

    # 1. code가 없고 name만 있는 경우
    if not code and name:
        # A. 미국 사전 및 영문 티커 우선 매칭
        if name in services.US_STOCK_NAME_MAP or norm_name in services._NAME_TO_CODE_MAP:
            matched = services._NAME_TO_CODE_MAP.get(name) or services._NAME_TO_CODE_MAP.get(norm_name)
            if matched:
                code = matched

        if not code:
            # B. 종목명 자체가 미국 티커인 경우 (예: "TQQQ", "NVDA", "SPY")
            if name.isupper() and 1 <= len(name) <= 6 and name.isalpha():
                code = name
            else:
                # C. 국내 별칭/약칭 및 마스터 직접 매칭
                matched_code = (
                    services.KR_STOCK_ALIAS_MAP.get(name)
                    or services.KR_STOCK_ALIAS_MAP.get(norm_name)
                    or services._NAME_TO_CODE_MAP.get(name)
                    or services._NAME_TO_CODE_MAP.get(norm_name)
                )
                if matched_code:
                    code = matched_code
                else:
                    # D. 부분 일치 및 토큰 일치
                    tokens = [services.re.sub(r'[^a-zA-Z0-9가-힣]', '', t).upper() for t in services.re.findall(r'[a-zA-Z0-9]+|[가-힣]+', name)]
                    tokens = [t for t in tokens if t]
                    prefix_matches = []
                    contains_matches = []
                    token_matches = []
                    for c, n in services._CODE_TO_NAME_MAP.items():
                        norm_n = services._normalize_key(n)
                        if norm_n.startswith(norm_name):
                            prefix_matches.append((len(norm_n), c, n))
                        elif norm_name in norm_n:
                            contains_matches.append((len(norm_n), c, n))
                        elif tokens and all(t in norm_n for t in tokens):
                            token_matches.append((len(norm_n), c, n))

                    if prefix_matches:
                        prefix_matches.sort()
                        code = prefix_matches[0][1]
                        name = prefix_matches[0][2]
                    elif contains_matches:
                        contains_matches.sort()
                        code = contains_matches[0][1]
                        name = contains_matches[0][2]
                    elif token_matches:
                        token_matches.sort()
                        code = token_matches[0][1]
                        name = token_matches[0][2]
                    else:
                        # D-2. 네이버 증권 실시간 검색 폴백
                        naver_items = services.search_naver_finance(name)
                        if naver_items:
                            code = naver_items[0]["code"]
                            name = naver_items[0]["name"]
                            curr = naver_items[0].get("currency", "KRW")
                            services._NAME_TO_CODE_MAP[name] = code
                            services._NAME_TO_CODE_MAP[services._normalize_key(name)] = code
                            services._CODE_TO_NAME_MAP[code] = name
                            try:
                                services.save_stock_master_cache()
                            except Exception:
                                pass
                        else:
                            code = name

    # 2. code가 있고 name이 없거나 보정이 필요한 경우
    if code and (not name or name == code):
        matched_name = services._CODE_TO_NAME_MAP.get(code) or services._CODE_TO_NAME_MAP.get(code.zfill(6))
        if matched_name:
            name = matched_name
        else:
            if code.upper() in services.US_STOCK_CODE_MAP:
                name = services.US_STOCK_CODE_MAP[code.upper()]
            elif code.upper() in services.US_STOCK_NAME_MAP:
                name = services.US_STOCK_NAME_MAP[code.upper()]
            elif code.isdigit() and len(code) == 6 and services.external_network_allowed():
                # 네이버 상세 페이지에서 종목명 실시간 조회 폴백
                try:
                    headers = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"}
                    with services.httpx.Client(timeout=2.0) as client:
                        r = client.get(f"https://finance.naver.com/item/main.naver?code={code}", headers=headers)
                        if r.status_code == 200:
                            m = services.re.search(r'<h2><a[^>]*>(.*?)</a></h2>', r.content.decode("utf-8", errors="ignore")) or services.re.search(r'<title>(.*?)\s*:', r.content.decode("utf-8", errors="ignore"))
                            if m:
                                name = m.group(1).strip()
                                services._CODE_TO_NAME_MAP[code] = name
                                services._NAME_TO_CODE_MAP[name] = code
                                services._NAME_TO_CODE_MAP[services._normalize_key(name)] = code
                                try:
                                    services.save_stock_master_cache()
                                except Exception:
                                    pass
                except Exception:
                    pass
            if not name or name == code:
                name = code

    # 3. 통화(currency) 자동 결정
    if not curr:
        code_upper = code.upper()
        if (code.isdigit() and len(code) == 6) or (len(code) == 6 and not code.isalpha()):
            curr = "KRW"
        elif code_upper in services.US_STOCK_NAME_MAP.values() or (code_upper.isalpha() and 1 <= len(code_upper) <= 5):
            curr = "USD"
        else:
            if any("가" <= ch <= "힣" for ch in (code + name)):
                curr = "KRW"
            else:
                curr = "USD"

    return (code, name, curr)
