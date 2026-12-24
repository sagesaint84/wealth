"""Extract review candidates from a KODEX notice body supplied by the caller.

This is not a confirmed-distribution provider. The caller must establish the
notice identity, publication date, scope and correction history separately.
Image-only schedules deliberately yield no candidates.
"""
from html.parser import HTMLParser
import re
from datetime import date


class _NoticeTables(HTMLParser):
    def __init__(self):
        super().__init__()
        self.tables = []
        self.rows = None
        self.row = None
        self.cell = None
        self.text = []
        self.hidden = 0

    def handle_starttag(self, tag, attrs):
        if tag in ("script", "style"):
            self.hidden += 1
        if self.hidden:
            return
        if tag == "table":
            if self.rows is not None:
                # Nested tables make row attribution ambiguous.
                self.rows = None
            else:
                self.rows = []
        elif tag == "tr" and self.rows is not None:
            self.row = []
        elif tag in ("td", "th") and self.row is not None:
            self.cell = []
        elif tag == "br":
            self.handle_data(" ")

    def handle_endtag(self, tag):
        if tag in ("script", "style") and self.hidden:
            self.hidden -= 1
            return
        if self.hidden:
            return
        if tag in ("td", "th") and self.cell is not None:
            self.row.append(" ".join("".join(self.cell).split()))
            self.cell = None
        elif tag == "tr" and self.row is not None:
            if self.rows is not None:
                self.rows.append(self.row)
            self.row = None
        elif tag == "table" and self.rows is not None:
            self.tables.append(self.rows)
            self.rows = None

    def handle_data(self, data):
        if not self.hidden:
            self.text.append(data)
            if self.cell is not None:
                self.cell.append(data)


def extract_notice_candidates(body_html: str) -> list[dict]:
    """Return review-only rows when one explicit full payment date exists."""
    parser = _NoticeTables()
    parser.feed(body_html)
    text = " ".join(parser.text)
    dates = set()
    pattern = r"지급일(?:\s*\(예정\))?\s*[:：]?\s*(\d{4})[.\-/년]\s*(\d{1,2})[.\-/월]\s*(\d{1,2})"
    for match in re.finditer(pattern, text):
        try:
            dates.add(date(*map(int, match.groups())).isoformat())
        except ValueError:
            continue
    if len(dates) != 1:
        return []
    payment_date = dates.pop()
    candidates = []
    for rows in parser.tables:
        if not rows:
            continue
        headers = [re.sub(r"\s+", "", cell) for cell in rows[0]]
        code_idx = next((i for i, h in enumerate(headers) if h == "종목코드"), None)
        amount_idx = next((i for i, h in enumerate(headers)
                           if h in ("분배금(좌당,원)", "좌당분배금(원)")), None)
        if code_idx is None or amount_idx is None:
            continue
        for row in rows[1:]:
            if len(row) <= max(code_idx, amount_idx):
                continue
            code = row[code_idx].strip().upper()
            amount = row[amount_idx].replace(",", "").strip()
            if re.fullmatch(r"[0-9A-Z]{6}", code) and re.fullmatch(r"[0-9]+", amount) and int(amount) > 0:
                candidates.append({"code": code, "dps_krw": int(amount),
                                   "scheduled_payment_date": payment_date,
                                   "status": "requires_review"})
    return candidates
