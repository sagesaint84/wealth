"""Shared local candidate preparation and provider result projection."""

def prepare_stock_search(query):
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

    return (q, norm_q, code, name, curr, is_found, suggestions, ipo_result)


def finish_stock_search(state, naver_items):
    import app.services.stock_master as services
    q, norm_q, code, name, curr, is_found, suggestions, ipo_result = state
    if not is_found or len(suggestions) < 3:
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


