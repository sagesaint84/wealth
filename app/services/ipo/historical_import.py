"""Official-file-only historical IPO import.

This deliberately does not call KRX, KIND, KIS, or DART. Historical data is
accepted only from an operator-uploaded official KRX/KIND export and is first
held in an opaque, user-bound preview before it can be committed.
"""
from __future__ import annotations

import csv
import hashlib
from html.parser import HTMLParser
import io
import json
import math
import re
import secrets
import threading
from copy import deepcopy
from datetime import date, datetime
from decimal import Decimal, InvalidOperation
from pathlib import Path
from typing import Any

from openpyxl import load_workbook

from app.services.ipo.market_date import current_market_date as _current_kst_date
from app.services.ipo.identity import generate_ipo_id, is_spac_ipo, normalize_company_name
from app.services.ipo.store import _STORE_LOCK, _read_market_store_unlocked, _write_market_store_unlocked

from app.services.ipo.historical_import_candidates import (
    _header,
    _stock_code,
    _date,
    _decimal,
    _positive_number,
    _same_number,
    _same_date,
    _market,
    _lead_managers,
    _offering_amount,
    _candidate,
    _merge_official_historical_provenance,
    _classify,
    _merge_compatible_duplicate,
)

MAX_UPLOAD_BYTES = 16 * 1024 * 1024
PREVIEW_TTL_SECONDS = 15 * 60
MAX_SERVER_PREVIEWS = 128
_HEADER_SCAN_ROWS = 20

_PREVIEWS: dict[str, dict[str, Any]] = {}
_PREVIEW_LOCK = threading.RLock()

SOURCE_KRX = "KRX_NEW_LISTINGS_EXPORT"
SOURCE_KIND = "KIND_NEW_LISTING_COMPANIES_EXPORT"

ALIASES = {
    "company_name": {"종목명", "회사명", "법인명", "기업명"},
    "stock_code": {"종목코드", "단축코드", "주식종목코드"},
    "actual_listing_date": {"상장일", "신규상장일", "상장일자"},
    "final_offer_price": {"공모가", "공모가(원)", "공모가격", "확정공모가", "공모가격(원)"},
    "offering_amount": {
        "공모금액",
        "공모총액",
        "공모금액(원)",
        "공모금액(천원)",
        "공모금액(백만원)",
        "공모금액(억원)",
    },
    "market": {"시장구분", "시장", "소속시장", "시장명"},
    "shares": {"공모주식수", "공모주수", "공모수량"},
    "listing_type": {"상장유형"},
    "lead_manager": {
        "상장주선인",
        "상장주선인(지정자문인)",
        "상장주선인/지정자문인",
        "대표주관회사",
        "주관사",
        "지정자문인",
    },
}

# These signatures are intentionally stricter than the field aliases. They are
# used only to identify an official export family, not to infer arbitrary files.
_KRX_SOURCE_MARKERS = {
    "증권구분",
    "주식종류",
    "상장유형",
    "상장주선인(지정자문인)",
    "공모주식수",
    "최초상장주식수",
    "현재상장주식수",
}
_KIND_SOURCE_MARKERS = {
    "신규상장일",
    "대표주관회사",
    "주요제품",
    "공모금액",
    "공모금액(원)",
    "공모금액(천원)",
    "공모금액(백만원)",
    "공모금액(억원)",
    "상장주선인/지정자문인",
    "지정자문인",
}


class HistoricalImportError(ValueError):
    def __init__(self, code: str, message: str = "공식 과거 공모주 파일을 확인할 수 없습니다."):
        super().__init__(message)
        self.code = code


def _digest(value: object) -> str:
    return hashlib.sha256(
        json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode()
    ).hexdigest()


def _market_digest(market: dict[str, Any]) -> str:
    """Digest canonical market content without timestamp-only false staleness."""
    return _digest(
        {
            "schema_version": market.get("schema_version"),
            "ipos": market.get("ipos") if isinstance(market.get("ipos"), list) else [],
        }
    )


def _safe_filename(filename: str | None) -> str:
    return Path(str(filename or "official-export")).name[:180]


def _mapping_for_headers(headers: list[str]) -> dict[str, int]:
    normalized = [_header(x) for x in headers]
    mapping: dict[str, int] = {}
    for field, aliases in ALIASES.items():
        aliases_n = {_header(alias) for alias in aliases}
        matches = [index for index, value in enumerate(normalized) if value in aliases_n]
        if len(matches) > 1:
            raise HistoricalImportError("SOURCE_UNRECOGNIZED", f"'{field}' 열을 하나로 식별할 수 없습니다.")
        if matches:
            mapping[field] = matches[0]
    return mapping


def _find_header_row(rows: list[list[Any]]) -> tuple[list[str], list[list[Any]], int]:
    required = {"company_name", "stock_code", "actual_listing_date", "final_offer_price"}
    for index, row in enumerate(rows[:_HEADER_SCAN_ROWS]):
        headers = [str(value or "") for value in row]
        try:
            mapping = _mapping_for_headers(headers)
        except HistoricalImportError:
            continue
        if required.issubset(mapping):
            # Excel/CSV row numbers are 1-based, so the first data row follows
            # the detected header row.
            return headers, rows[index + 1 :], index + 2
    raise HistoricalImportError(
        "SOURCE_UNRECOGNIZED",
        "공식 KRX 또는 KIND 신규상장 파일의 필수 열을 찾을 수 없습니다.",
    )


def _decode_csv(content: bytes) -> str:
    for encoding in ("utf-8-sig", "cp949"):
        try:
            return content.decode(encoding)
        except UnicodeDecodeError:
            continue
    raise HistoricalImportError("MALFORMED_WORKBOOK", "CSV 문자 인코딩을 확인할 수 없습니다.")


class _HtmlTableParser(HTMLParser):
    """Minimal parser for KIND's official HTML-disguised-as-XLS export."""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.rows: list[list[str]] = []
        self._table_depth = 0
        self._row: list[str] | None = None
        self._cell: list[str] | None = None

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        del attrs
        tag = tag.lower()
        if tag == "table":
            self._table_depth += 1
        elif self._table_depth and tag == "tr":
            self._row = []
        elif self._row is not None and tag in {"th", "td"}:
            self._cell = []
        elif self._cell is not None and tag == "br":
            self._cell.append(" ")

    def handle_data(self, data: str) -> None:
        if self._cell is not None:
            self._cell.append(data)

    def handle_endtag(self, tag: str) -> None:
        tag = tag.lower()
        if tag in {"th", "td"} and self._cell is not None:
            value = re.sub(r"\s+", " ", "".join(self._cell)).strip()
            if self._row is not None:
                self._row.append(value)
            self._cell = None
        elif tag == "tr" and self._row is not None:
            if any(str(value).strip() for value in self._row):
                self.rows.append(self._row)
            self._row = None
            self._cell = None
        elif tag == "table" and self._table_depth:
            self._table_depth -= 1


def _decode_kind_html(content: bytes) -> str:
    for encoding in ("utf-8-sig", "cp949"):
        try:
            return content.decode(encoding)
        except UnicodeDecodeError:
            continue
    raise HistoricalImportError(
        "MALFORMED_WORKBOOK",
        "KIND XLS 문자 인코딩을 확인할 수 없습니다.",
    )


def _read_kind_html_rows(content: bytes) -> list[list[str]]:
    text = _decode_kind_html(content)
    head = text[:65536].lower()
    if (
        "<html" not in head
        or "<table" not in head
        or "신규상장기업현황" not in text[:65536]
    ):
        raise HistoricalImportError(
            "MALFORMED_WORKBOOK",
            "KIND 신규상장기업현황 XLS 형식을 확인할 수 없습니다.",
        )

    parser = _HtmlTableParser()
    parser.feed(text)
    parser.close()
    if not parser.rows:
        raise HistoricalImportError("MALFORMED_WORKBOOK")
    return parser.rows


def _read_rows(filename: str, content: bytes) -> tuple[list[str], list[list[Any]], int]:
    suffix = Path(filename).suffix.lower()
    if suffix not in {".xlsx", ".xlsm", ".xls", ".csv"}:
        raise HistoricalImportError(
            "UNSUPPORTED_FILE_TYPE",
            "xlsx, xlsm, xls 또는 CSV 파일만 가져올 수 있습니다.",
        )
    if not content:
        raise HistoricalImportError("EMPTY_FILE", "비어 있는 파일은 가져올 수 없습니다.")
    if len(content) > MAX_UPLOAD_BYTES:
        raise HistoricalImportError("FILE_TOO_LARGE", "파일 크기가 16MB 제한을 초과했습니다.")

    try:
        if suffix == ".csv":
            rows = list(csv.reader(io.StringIO(_decode_csv(content))))
        elif suffix == ".xls":
            rows = _read_kind_html_rows(content)
        else:
            workbook = load_workbook(
                io.BytesIO(content),
                read_only=True,
                data_only=True,
                keep_links=False,
            )
            try:
                sheet = workbook.active
                # Some official KRX exports contain an incorrect worksheet
                # dimension ("A1") even though the XML contains the full table.
                # openpyxl read-only mode trusts that metadata unless reset.
                if sheet.calculate_dimension() == "A1:A1":
                    sheet.reset_dimensions()
                rows = [list(row) for row in sheet.iter_rows(values_only=True)]
            finally:
                workbook.close()
    except HistoricalImportError:
        raise
    except Exception as exc:
        raise HistoricalImportError("MALFORMED_WORKBOOK") from exc

    if not rows:
        raise HistoricalImportError("MALFORMED_WORKBOOK")
    return _find_header_row(rows)


def detect_source(headers: list[str]) -> tuple[str, dict[str, int]]:
    normalized = [_header(x) for x in headers]
    mapping = _mapping_for_headers(headers)
    required = {"company_name", "stock_code", "actual_listing_date", "final_offer_price"}
    if not required.issubset(mapping):
        raise HistoricalImportError(
            "SOURCE_UNRECOGNIZED",
            "공식 KRX 또는 KIND 신규상장 파일의 필수 열을 찾을 수 없습니다.",
        )

    header_set = set(normalized)
    # KRX Data Marketplace [20001] uses "종목명"; KIND 신규상장기업현황
    # uses "회사명". Secondary markers prevent a generic user-created sheet
    # from being accepted only because four business columns happen to match.
    krx = (
        "종목명" in header_set
        and "회사명" not in header_set
        and bool(header_set & {_header(x) for x in _KRX_SOURCE_MARKERS})
    )
    kind = (
        "회사명" in header_set
        and "종목명" not in header_set
        and bool(header_set & {_header(x) for x in _KIND_SOURCE_MARKERS})
    )
    if krx == kind:
        raise HistoricalImportError(
            "SOURCE_UNRECOGNIZED",
            "공식 KRX 또는 KIND 파일 출처를 열 제목만으로 안전하게 식별할 수 없습니다.",
        )
    return (SOURCE_KRX if krx else SOURCE_KIND), mapping


def _purge_expired_previews_unlocked(now: float) -> None:
    expired = [ticket for ticket, state in _PREVIEWS.items() if float(state.get("expires") or 0) < now]
    for ticket in expired:
        _PREVIEWS.pop(ticket, None)

    if len(_PREVIEWS) >= MAX_SERVER_PREVIEWS:
        oldest = sorted(
            _PREVIEWS,
            key=lambda ticket: float(_PREVIEWS[ticket].get("expires") or 0),
        )
        for ticket in oldest[: max(1, len(_PREVIEWS) - MAX_SERVER_PREVIEWS + 1)]:
            _PREVIEWS.pop(ticket, None)


def create_preview(filename: str, content: bytes, username: str, market: dict[str, Any]) -> dict[str, Any]:
    headers, rows, first_data_row = _read_rows(filename, content)
    source, mapping = detect_source(headers)
    existing = market.get("ipos") if isinstance(market.get("ipos"), list) else []

    issues: list[dict[str, Any]] = []
    parsed_by_code: dict[str, list[tuple[int, dict[str, Any]]]] = {}
    summary = {
        "total_rows": 0,
        "valid_rows": 0,
        "new": 0,
        "enrichable": 0,
        "already_present": 0,
        "conflict": 0,
        "review_required": 0,
        "invalid": 0,
        "duplicate_rows": 0,
    }
    safe_name = _safe_filename(filename)

    for row_number, row in enumerate(rows, first_data_row):
        if not any(str(value or "").strip() for value in row):
            continue
        summary["total_rows"] += 1
        candidate, error = _candidate(row, headers, mapping, source, safe_name)
        if error:
            summary["invalid"] += 1
            issues.append({"row_number": row_number, "reason": error})
            continue
        assert candidate is not None
        summary["valid_rows"] += 1
        parsed_by_code.setdefault(candidate["stock_code"], []).append((row_number, candidate))

    candidates: list[dict[str, Any]] = []
    for stock_code, grouped in parsed_by_code.items():
        first_row, merged = grouped[0][0], deepcopy(grouped[0][1])
        duplicate_conflict: str | None = None

        for _, duplicate in grouped[1:]:
            compatible, reason = _merge_compatible_duplicate(merged, duplicate)
            if not compatible:
                duplicate_conflict = reason or "DUPLICATE_STOCK_CODE_IN_FILE"
                break

        if duplicate_conflict:
            summary["review_required"] += len(grouped)
            for row_number, candidate in grouped:
                issues.append(
                    {
                        "row_number": row_number,
                        "company_name": candidate["company_name"],
                        "stock_code": stock_code,
                        "reason": duplicate_conflict,
                    }
                )
            continue

        if len(grouped) > 1:
            summary["duplicate_rows"] += len(grouped) - 1

        classification, reason, _ = _classify(merged, existing)
        summary[classification.lower()] += 1
        candidates.append(
            {
                "row_number": first_row,
                "classification": classification,
                "reason": reason,
                "record": merged,
            }
        )
        if classification in {"CONFLICT", "REVIEW_REQUIRED"}:
            issues.append(
                {
                    "row_number": first_row,
                    "company_name": merged["company_name"],
                    "stock_code": stock_code,
                    "reason": reason,
                }
            )

    ticket = secrets.token_urlsafe(32)
    now = datetime.now().timestamp()
    with _PREVIEW_LOCK:
        _purge_expired_previews_unlocked(now)
        _PREVIEWS[ticket] = {
            "username": username,
            "expires": now + PREVIEW_TTL_SECONDS,
            "market_digest": _market_digest(market),
            "candidate_digest": _digest(candidates),
            "source": source,
            "candidates": candidates,
            "in_use": False,
        }

    return {
        "source": source,
        "summary": summary,
        "issues": issues[:20],
        "issues_truncated": max(0, len(issues) - 20),
        "preview_ticket": ticket,
    }


def commit_preview(ticket: str, username: str) -> dict[str, Any]:
    token = str(ticket or "")
    now = datetime.now().timestamp()

    with _PREVIEW_LOCK:
        state = _PREVIEWS.get(token)
        if not state or state.get("username") != username:
            _purge_expired_previews_unlocked(now)
            raise HistoricalImportError("PREVIEW_TICKET_INVALID")
        if float(state.get("expires") or 0) < now:
            _PREVIEWS.pop(token, None)
            _purge_expired_previews_unlocked(now)
            raise HistoricalImportError("PREVIEW_TICKET_EXPIRED")
        _purge_expired_previews_unlocked(now)
        if state.get("in_use"):
            raise HistoricalImportError("PREVIEW_TICKET_IN_USE", "이미 반영 중인 미리보기입니다.")
        if _digest(state.get("candidates")) != state.get("candidate_digest"):
            _PREVIEWS.pop(token, None)
            raise HistoricalImportError("PREVIEW_TICKET_INVALID")
        state["in_use"] = True

    try:
        with _STORE_LOCK:
            market = _read_market_store_unlocked()
            if _market_digest(market) != state["market_digest"]:
                with _PREVIEW_LOCK:
                    _PREVIEWS.pop(token, None)
                raise HistoricalImportError(
                    "PREVIEW_STALE",
                    "공모주 데이터가 변경되어 미리보기를 다시 실행해야 합니다.",
                )

            working = deepcopy(market)
            working.setdefault("ipos", [])
            committed_new = enriched = skipped = 0

            for item in state["candidates"]:
                incoming = item["record"]
                classification, _, existing = _classify(incoming, working["ipos"])

                if classification == "NEW":
                    working["ipos"].append(deepcopy(incoming))
                    committed_new += 1
                elif classification == "ENRICHABLE" and existing is not None:
                    for field in (
                        "actual_listing_date",
                        "final_offer_price",
                        "market",
                        "offering_amount",
                        "offer_shares",
                    ):
                        if existing.get(field) in (None, "") and incoming.get(field) not in (None, ""):
                            existing[field] = deepcopy(incoming[field])

                    if not existing.get("lead_managers") and incoming.get("lead_managers"):
                        existing["lead_managers"] = deepcopy(incoming["lead_managers"])

                    _merge_official_historical_provenance(existing, incoming)
                    enriched += 1
                else:
                    skipped += 1

            _write_market_store_unlocked(working)
    except Exception:
        with _PREVIEW_LOCK:
            if token in _PREVIEWS:
                _PREVIEWS[token]["in_use"] = False
        raise

    with _PREVIEW_LOCK:
        _PREVIEWS.pop(token, None)

    return {
        "status": "ok",
        "committed_new": committed_new,
        "enriched": enriched,
        "skipped": skipped,
        "total_after": len(working["ipos"]),
        "market": working,
    }
