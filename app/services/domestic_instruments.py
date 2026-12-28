"""Shared domestic security identifiers and official listing indexes."""
import re


def stock_code(value: object) -> str:
    """Preserve leading zeros and alphanumeric ETF codes."""
    code = str(value or "").strip().upper()
    return code if re.fullmatch(r"[0-9A-Z]{6}", code) else ""


def name_key(value: object) -> str:
    return re.sub(r"[^a-zA-Z0-9가-힣]", "", str(value or "")).upper()


def listing_indexes(rows):
    """Index validated KIND listings by security code and searchable name."""
    names, codes = {}, {}
    for row in rows:
        if not isinstance(row, dict):
            continue
        code = stock_code(row.get("stock_code"))
        name = str(row.get("company_name") or "").strip()
        if code and name:
            codes[code] = name
            names[name] = code
            names[name_key(name)] = code
    return names, codes
