"""Shared domestic security identifiers and official listing indexes."""
import re


def stock_code(value: object) -> str:
    """Preserve leading zeros and alphanumeric ETF codes."""
    code = str(value or "").strip().upper()
    return code if re.fullmatch(r"[0-9A-Z]{6}", code) else ""


def broker_stock_code(value: object) -> str:
    """Normalize a broker's A-prefixed Korean short code."""
    code = str(value or "").strip().upper()
    if len(code) == 7 and code.startswith("A") and code[1].isdigit():
        code = code[1:]
    return stock_code(code)


def security_identifier(value: object) -> str | None:
    """Normalize a security identifier used in income and tax matching.

    Strip a broker prefix only from a domestic short code beginning with a
    digit. Preserve overseas tickers and provider identifiers as supplied.
    """
    code = str(value or "").strip().upper()
    if len(code) == 7 and code.startswith("A") and re.fullmatch(r"[0-9][A-Z0-9]{5}", code[1:]):
        code = broker_stock_code(code)
    return code if re.fullmatch(r"[A-Z0-9._-]{1,24}", code) else None


def security_code_text(value: object) -> str:
    """Normalize broker prefixes while retaining non-Korean tickers."""
    code = str(value or "").strip().upper()
    if len(code) == 7 and code.startswith("A"):
        code = code[1:]
    return code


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
