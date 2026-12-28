"""Parse official KIND ETF distribution search and document HTML."""
from __future__ import annotations

from datetime import date
from html.parser import HTMLParser
import math
import re
from typing import Any

KIND_BASE_URL = "https://kind.krx.co.kr"
KIND_VIEWER_URL = KIND_BASE_URL + "/common/disclsviewer.do"
KIND_ETF_DISTRIBUTION_TITLE = "ETF이익금분배신고(분배금안내)(일괄공시)"


def _stock_code(value: object) -> str:
    from app.services.domestic_instruments import security_code_text
    return security_code_text(value)


def _money(value: object) -> float | None:
    if value is None or isinstance(value, bool):
        return None
    text = str(value).strip().replace(",", "").replace("원", "")
    if not text or text in {"-", "--", "N/A", "n/a", "미정"}:
        return None
    try:
        result = float(text)
    except (TypeError, ValueError):
        return None
    if not math.isfinite(result) or result < 0:
        return None
    return result


def _date_value(value: object) -> date | None:
    text = str(value or "").strip()
    if not text or text in {"-", "--", "미정", "N/A", "n/a"}:
        return None
    match = re.search(r"(20\d{2})\D?(\d{1,2})\D?(\d{1,2})", text)
    if not match:
        return None
    try:
        return date(int(match.group(1)), int(match.group(2)), int(match.group(3)))
    except ValueError:
        return None


def short_code_from_isin(value: object) -> str | None:
    """Convert a Korean ISIN such as KR7379800006 to KRX short code 379800.

    New Korean security short codes may contain letters (for example
    KR70005G0001 -> 0005G0), so this must not be digit-only.
    """
    isin = str(value or "").strip().upper()
    if not re.fullmatch(r"KR[A-Z0-9]{10}", isin):
        return None
    return isin[3:9]


class _RowsParser(HTMLParser):
    """Small table parser used for both KIND result and external documents."""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.rows: list[dict[str, Any]] = []
        self._row: dict[str, Any] | None = None
        self._cell: list[str] | None = None

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        attrs_dict = dict(attrs)
        if tag.lower() == "tr":
            self._row = {"cells": [], "anchors": []}
        elif self._row is not None and tag.lower() in {"td", "th"}:
            self._cell = []
        elif self._row is not None and tag.lower() == "a":
            self._row["anchors"].append(
                {
                    "href": attrs_dict.get("href") or "",
                    "onclick": attrs_dict.get("onclick") or "",
                    "title": attrs_dict.get("title") or "",
                }
            )

    def handle_data(self, data: str) -> None:
        if self._cell is not None:
            self._cell.append(data)

    def handle_endtag(self, tag: str) -> None:
        lower = tag.lower()
        if lower in {"td", "th"} and self._row is not None and self._cell is not None:
            text = " ".join("".join(self._cell).split())
            self._row["cells"].append(text)
            self._cell = None
        elif lower == "tr" and self._row is not None:
            if self._row["cells"] or self._row["anchors"]:
                self.rows.append(self._row)
            self._row = None
            self._cell = None


def parse_kind_etf_search_results(html_text: str) -> list[dict[str, Any]]:
    parser = _RowsParser()
    parser.feed(str(html_text or ""))
    results: list[dict[str, Any]] = []
    seen: set[str] = set()
    for row in parser.rows:
        cells = row.get("cells") or []
        if len(cells) < 4:
            continue
        for anchor in row.get("anchors") or []:
            onclick = str(anchor.get("onclick") or "")
            match = re.search(r"openDisclsViewer\(['\"](\d{14})['\"]", onclick)
            if not match:
                continue
            title = str(anchor.get("title") or "").strip()
            normalized = "".join(title.split()).replace("[정정]", "")
            if "ETF이익금분배신고" not in normalized or "분배금안내" not in normalized:
                continue
            receipt = match.group(1)
            if receipt in seen:
                continue
            seen.add(receipt)
            results.append(
                {
                    "receipt_no": receipt,
                    "filing_datetime": str(cells[1] if len(cells) > 1 else "").strip(),
                    "title": title or KIND_ETF_DISTRIBUTION_TITLE,
                    "viewer_url": (
                        f"{KIND_VIEWER_URL}?method=search&acptno={receipt}"
                    ),
                }
            )
    results.sort(
        key=lambda item: (item.get("filing_datetime") or "", item["receipt_no"]),
        reverse=True,
    )
    return results


def extract_external_document_paths(viewer_html: str) -> list[str]:
    """Return unique official /external/*.htm document paths from a viewer."""
    text = str(viewer_html or "")
    paths: list[str] = []
    for match in re.finditer(r"[\"'](/external/[^\"']+?\.html?)[\"']", text, re.I):
        path = match.group(1)
        if path not in paths:
            paths.append(path)
    return paths



def extract_kind_viewer_document_number(viewer_html: str) -> str | None:
    """Read the main document number from KIND's mainDoc selector."""
    selector = re.search(r'<select\b[^>]*\bid=["\']mainDoc["\'][^>]*>(.*?)</select>', viewer_html, re.I | re.S)
    if not selector:
        return None
    option = re.search(r'<option\b[^>]*\bvalue=["\'](\d+)\|', selector.group(1), re.I)
    return option.group(1) if option else None


def extract_kind_setpath_document_paths(text: str) -> list[str]:
    """Accept only KIND external document paths from viewer setPath calls."""
    from urllib.parse import urlsplit
    paths = []
    for match in re.finditer(r"parent\.setPath\(\s*['\"][^'\"]*['\"]\s*,\s*['\"]([^'\"]+)['\"]", text, re.I):
        url = urlsplit(match.group(1))
        if url.scheme not in ('http', 'https') or url.hostname != 'kind.krx.co.kr':
            continue
        if re.fullmatch(r'/external/[A-Za-z0-9_/-]+\.html?', url.path, re.I) and url.path not in paths:
            paths.append(url.path)
    return paths


def parse_kind_distribution_document(
    html_text: str,
    *,
    target_short_code: str | None = None,
) -> list[dict[str, Any]]:
    """Parse structurally complete ETF distribution rows from official HTML."""
    parser = _RowsParser()
    parser.feed(str(html_text or ""))
    target = _stock_code(target_short_code) if target_short_code else None
    events: list[dict[str, Any]] = []
    for row in parser.rows:
        cells = row.get("cells") or []
        if len(cells) < 5:
            continue
        isin = str(cells[0]).strip().upper()
        short_code = short_code_from_isin(isin)
        if not short_code or (target and short_code != target):
            continue
        record_date = _date_value(cells[2])
        payment_date = _date_value(cells[3])
        amount = _money(cells[4])
        if record_date is None or payment_date is None or amount is None or amount <= 0:
            continue
        events.append(
            {
                "isin": isin,
                "short_code": short_code,
                "name": str(cells[1]).strip(),
                "record_date": record_date.isoformat(),
                "payment_date": payment_date.isoformat(),
                "amount_per_unit_krw": amount,
                "confirmed_amount": True,
                "confirmed_payment_date": True,
                "source": "kind_etf_distribution",
            }
        )
    return events
