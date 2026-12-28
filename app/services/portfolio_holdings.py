from __future__ import annotations

import re
import uuid
from typing import Any

from app.services.stock_sectors import clean_text, get_default_sector


def to_number(value: Any, default: float = 0.0) -> float:
    if value is None or value == "":
        return default
    if isinstance(value, (int, float)):
        return float(value)
    cleaned = re.sub(r"[^0-9.\-]", "", str(value).replace(",", ""))
    try:
        return float(cleaned) if cleaned not in {"", "-", "."} else default
    except ValueError:
        return default


def normalize_currency(value: Any) -> str:
    value = clean_text(value).upper()
    return {"원": "KRW", "₩": "KRW", "달러": "USD", "미국달러": "USD", "$": "USD", "US$": "USD"}.get(value, value or "KRW")


def normalize_market(value: Any, code: str, currency: str) -> str:
    value = clean_text(value).upper().replace(" ", "")
    aliases = {"코스피": "KRX", "코스닥": "KRX", "국내": "KRX", "NASDAQ": "NAS", "나스닥": "NAS", "NYSE": "NYS", "뉴욕": "NYS", "AMEX": "AMX", "아멕스": "AMX"}
    if value in aliases:
        return aliases[value]
    if value:
        return value
    return "KRX" if currency == "KRW" and code.isdigit() else ""


def normalize_holding(raw: dict[str, Any], account_id: str, broker: str, account_name: str, source: str = "manual") -> dict[str, Any]:
    from app.services.stock_master import resolve_stock_info
    raw_code = clean_text(raw.get("code"))
    raw_name = clean_text(raw.get("name"))
    raw_curr = normalize_currency(raw.get("currency"))

    code, name, currency = resolve_stock_info(raw_code, raw_name, raw_curr)
    if not name:
        name = code
    return {
        "id": clean_text(raw.get("id")) or str(uuid.uuid4()),
        "account_id": account_id,
        "broker": broker,
        "account_name": account_name,
        "code": code,
        "name": name,
        "quantity": to_number(raw.get("quantity")),
        "avg_price": to_number(raw.get("avg_price")),
        "current_price": to_number(raw.get("current_price")),
        "currency": currency,
        "market": normalize_market(raw.get("market"), code, currency),
        "source": source,
        "sector": clean_text(raw.get("sector")) or get_default_sector(code, name),
        "price_updated_at": raw.get("price_updated_at"),
    }
