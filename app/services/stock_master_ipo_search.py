"""Public IPO search projection using the shared domestic name index."""
from typing import Any
from app.services.domestic_instruments import name_key as _normalize_key
from app.services.ipo.identity import is_spac_ipo, normalize_ipo_stock_code, spac_name_key
from app.services.stock_master_catalog import US_STOCK_CODE_MAP


def search_public_ipo(query: str, name_to_code, code_to_name) -> tuple[dict[str, Any] | None, bool]:
    """Return public IPO matches and whether the result represents an exact query."""
    from app.services.ipo.store import IpoStorageError, read_market_store_read_only

    code = normalize_ipo_stock_code(query)
    key = _normalize_key(query)
    if not code and (query.isascii() or len(key) < 2):
        return None, False
    if code and code in US_STOCK_CODE_MAP:
        return None, False
    if code and code.isdigit() and code in code_to_name:
        row = {"code": code, "name": code_to_name[code], "currency": "KRW"}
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
    local_code = name_to_code.get(query) or name_to_code.get(key)
    if exact_name and local_code:
        exact_name.setdefault(local_code, {
            "code": local_code,
            "name": code_to_name.get(local_code, query),
            "currency": "USD" if local_code in US_STOCK_CODE_MAP else "KRW",
        })
    if not exact and not partial:
        return None, False
    suggestions = list((exact or partial).values())
    if len(exact) == 1:
        return {"found": True, **next(iter(exact.values())), "suggestions": suggestions[:8]}, True
    # An ambiguous or partial IPO name is a suggestion, not an autofill decision.
    return {"found": False, "code": "", "name": query, "currency": "KRW", "suggestions": suggestions[:8]}, bool(exact)

