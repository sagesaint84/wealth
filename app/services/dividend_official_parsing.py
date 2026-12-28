"""Parse OpenDART and official dividend data without network access."""
from __future__ import annotations

import io
import math
import xml.etree.ElementTree as ET
import zipfile
from typing import Any
from app.services.domestic_instruments import stock_code as domestic_stock_code

DART_VIEWER_URL = "https://dart.fss.or.kr/dsaf001/main.do?rcpNo={rcept_no}"

def _money(value: object) -> float | None:
    if value is None or isinstance(value, bool):
        return None
    text = str(value).strip().replace(",", "").replace("원", "")
    if not text or text in {"-", "--", "N/A", "n/a"}:
        return None
    try:
        number = float(text)
    except (TypeError, ValueError):
        return None
    if not math.isfinite(number) or number < 0:
        return None
    return number


def _stock_code(value: object) -> str:
    return str(value or "").strip().upper()


def _is_domestic_stock_code(code: str, currency: str) -> bool:
    return currency.upper() == "KRW" and len(code) == 6 and not code.isalpha()


def _parse_corp_code_xml(xml_bytes: bytes) -> dict[str, str]:
    """Return listed stock-code -> OpenDART corp-code mapping."""
    root = ET.fromstring(xml_bytes)
    mapping: dict[str, str] = {}
    for node in root.findall(".//list"):
        stock_code = domestic_stock_code(node.findtext("stock_code"))
        corp_code = (node.findtext("corp_code") or "").strip()
        if stock_code and corp_code:
            mapping[stock_code] = corp_code
    return mapping


def _parse_corp_code_zip(raw: bytes) -> dict[str, str]:
    with zipfile.ZipFile(io.BytesIO(raw)) as archive:
        xml_names = [name for name in archive.namelist() if name.lower().endswith(".xml")]
        if not xml_names:
            return {}
        return _parse_corp_code_xml(archive.read(xml_names[0]))


def _normalize_label(value: object) -> str:
    return "".join(str(value or "").split()).lower()


def _extract_ordinary_cash_dps(rows: object) -> float | None:
    """Extract current-term ordinary-share cash DPS from alotMatter rows."""
    if not isinstance(rows, list):
        return None
    candidates: list[float] = []
    for raw in rows:
        if not isinstance(raw, dict):
            continue
        label = _normalize_label(raw.get("se"))
        if "주당현금배당금" not in label:
            continue
        stock_kind = _normalize_label(raw.get("stock_knd"))
        if stock_kind and "보통" not in stock_kind and "ordinary" not in stock_kind:
            continue
        value = _money(raw.get("thstrm"))
        if value is not None:
            candidates.append(value)
    if not candidates:
        return None
    return max(candidates)


def _latest_dividend_decision(rows: object) -> dict[str, Any] | None:
    if not isinstance(rows, list):
        return None
    matches: list[dict[str, Any]] = []
    for raw in rows:
        if not isinstance(raw, dict):
            continue
        report_name = str(raw.get("report_nm") or "").strip()
        normalized = _normalize_label(report_name)
        if "배당" not in normalized or "결정" not in normalized:
            continue
        receipt = str(raw.get("rcept_no") or "").strip()
        receipt_date = str(raw.get("rcept_dt") or "").strip()
        if not receipt:
            continue
        matches.append(
            {
                "report_name": report_name,
                "receipt_no": receipt,
                "receipt_date": receipt_date,
                "viewer_url": DART_VIEWER_URL.format(rcept_no=receipt),
                "confirmed_amount": False,
            }
        )
    if not matches:
        return None
    return max(matches, key=lambda item: (item.get("receipt_date") or "", item["receipt_no"]))
