from __future__ import annotations

import math

from app.services.dividend_event_identity import normalize_dividend_code

def _number(value: object, default: float = 0.0) -> float:
    if value is None or value == "" or isinstance(value, bool):
        return default
    try:
        number = float(value)
    except (TypeError, ValueError):
        return default
    return number if math.isfinite(number) else default

def _won(value: object) -> int:
    return int(round(max(_number(value), 0.0)))

def _pct(numerator: float, denominator: float) -> float | None:
    return round((numerator / denominator) * 100.0, 4) if denominator > 0 else None

def _instrument_key(code: object, currency: object) -> tuple[str, str] | None:
    normalized = normalize_dividend_code(code)
    currency_text = str(currency or "").strip().upper()
    if normalized is None or not currency_text:
        return None
    return normalized, currency_text

def _https_url(value: object) -> str | None:
    text = str(value or "").strip()
    return text if text.startswith("https://") else None

def _source_evidence(row: dict[str, Any]) -> dict[str, Any]:
    source = row.get("forecast_source")
    source = source if isinstance(source, dict) else {}
    numeric = str(source.get("numeric_source") or "legacy_fallback").strip()
    confirmed_applied = source.get("confirmed_numeric_override") is True
    confirmed_evidence = source.get("confirmed_amount") is True
    official_available = source.get("official_data_available") is True

    if confirmed_applied:
        level, label = "official_confirmed_applied", "공식 확정금액 반영"
    elif confirmed_evidence:
        level, label = "official_confirmed_evidence", "공식 확정 근거 · 금액 미반영"
    elif official_available:
        level, label = "official_evidence", "공식 근거 확인"
    elif numeric == "opendart_historical_fill":
        level, label = "official_history_estimate", "공식 과거이력 기반 추정"
    elif numeric == "yahoo_history":
        level, label = "history_estimate", "최근 배당이력 기반 추정"
    elif numeric == "naver":
        level, label = "market_estimate", "시장 데이터 기반 추정"
    else:
        level, label = "heuristic", "휴리스틱 추정"

    url = None
    receipt_no = None
    for candidate in (
        source.get("structured_decision_disclosure"),
        source.get("recent_decision_disclosure"),
    ):
        if not isinstance(candidate, dict):
            continue
        if url is None:
            url = _https_url(candidate.get("viewer_url"))
        receipt_no = receipt_no or str(candidate.get("receipt_no") or "").strip() or None

    if url is None:
        url = _https_url(source.get("opendart_reference_url"))

    return {
        "level": level,
        "label": label,
        "numeric_source": numeric,
        "official_data_available": official_available,
        "confirmed_amount": confirmed_evidence,
        "confirmed_numeric_override": confirmed_applied,
        "evidence_url": url,
        "receipt_no": receipt_no,
    }

def _best_evidence(rows: list[dict[str, Any]]) -> dict[str, Any]:
    fallback = {
        "level": "unknown",
        "label": "근거 확인 불가",
        "numeric_source": "unknown",
        "official_data_available": False,
        "confirmed_amount": False,
        "confirmed_numeric_override": False,
        "evidence_url": None,
        "receipt_no": None,
    }
    if not rows:
        return fallback
    rank = {
        "official_confirmed_applied": 6,
        "official_confirmed_evidence": 5,
        "official_evidence": 4,
        "official_history_estimate": 3,
        "history_estimate": 2,
        "market_estimate": 1,
        "heuristic": 0,
    }
    return max(
        (_source_evidence(row) for row in rows),
        key=lambda item: rank.get(item["level"], -1),
    )

def _group_rows(rows: object) -> dict[tuple[str, str], list[dict[str, Any]]]:
    grouped: dict[tuple[str, str], list[dict[str, Any]]] = {}
    if not isinstance(rows, list):
        return grouped
    for row in rows:
        if not isinstance(row, dict):
            continue
        key = _instrument_key(row.get("code"), row.get("currency") or "KRW")
        if key is not None:
            grouped.setdefault(key, []).append(row)
    return grouped
