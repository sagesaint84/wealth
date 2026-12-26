"""Hana Asset Management's public 1Q ETF distribution notices."""
import asyncio
from datetime import date, timedelta
from html.parser import HTMLParser
import re

import httpx

BASE = "https://api.hanaam.com/api/Notice"


class _Rows(HTMLParser):
    def __init__(self):
        super().__init__()
        self.rows = []
        self.row = None
        self.cell = None

    def handle_starttag(self, tag, attrs):
        if tag == "tr":
            self.row = []
        elif tag in ("td", "th") and self.row is not None:
            self.cell = []
        elif tag == "br" and self.cell is not None:
            self.cell.append(" ")

    def handle_data(self, data):
        if self.cell is not None:
            self.cell.append(data)

    def handle_endtag(self, tag):
        if tag in ("td", "th") and self.cell is not None and self.row is not None:
            self.row.append(" ".join("".join(self.cell).split()))
            self.cell = None
        elif tag == "tr" and self.row is not None:
            self.rows.append(self.row)
            self.row = None


def _payment_date(text, published):
    match = re.search(r"(?<!\d)(\d{1,2})/(\d{1,2})(?!\d)", text)
    if not match:
        return None
    candidates = []
    for year in (published.year - 1, published.year, published.year + 1):
        try:
            candidate = date(year, int(match[1]), int(match[2]))
            if abs((candidate - published).days) <= 45:
                candidates.append(candidate)
        except ValueError:
            pass
    return candidates[0] if len(candidates) == 1 else None


def parse_notice(data, as_of):
    """Accept only a coded amount table and an explicitly labeled payment date."""
    if not isinstance(data, dict) or "분배금" not in str(data.get("title") or ""):
        return {}
    try:
        published = date.fromisoformat(str(data["registeredDate"])[:10])
        parser = _Rows()
        parser.feed(str(data.get("content") or ""))
    except (KeyError, ValueError, TypeError):
        return {}
    rows = parser.rows
    paid_dates = set()
    for i, row in enumerate(rows):
        for j, cell in enumerate(row):
            label = re.sub(r"\s+", "", cell)
            if label != "분배금지급일":
                continue
            # Horizontal schedule has dates above labels. Vertical schedule
            # has the date in the first column of the same row.
            for text in ([rows[i - 1][j]] if i and j < len(rows[i - 1]) else []) + row[:j]:
                paid = _payment_date(text, published)
                if paid:
                    paid_dates.add(paid)
    if len(paid_dates) != 1:
        return {}
    paid = paid_dates.pop()
    if not 0 <= (as_of - paid).days <= 400:
        return {}
    result = {}
    columns = None
    for row in rows:
        labels = [re.sub(r"\s+", "", cell) for cell in row]
        if "종목코드" in labels:
            amount_col = next((i for i, label in enumerate(labels)
                               if label.startswith("분배금(") and "원" in label), None)
            columns = (labels.index("종목코드"), amount_col) if amount_col is not None else None
            continue
        if not columns or max(columns) >= len(row):
            continue
        code, amount = row[columns[0]].upper(), row[columns[1]]
        if not re.fullmatch(r"[0-9A-Z]{6}", code) or not re.fullmatch(r"[\d,]+", amount):
            continue
        value = int(amount.replace(",", ""))
        if value > 0:
            result[code] = {"date": paid.isoformat(), "amount": value, "date_kind": "payment_date"}
            seq = str(data.get("seq") or "")
            if seq.isdigit():
                result[code]["source_url"] = f"https://www.hanaam.com/1qetf/cs/notice/detail?seq={seq}"
    return result


async def fetch_hana_histories(client: httpx.AsyncClient, as_of: date):
    """Return complete recent notice history, or None on an incomplete fetch."""
    notices = []
    received = 0
    for page in range(1, 101):
        response = await client.get(BASE, params={"Category": "ETF", "TitleContains": "분배금",
                                                  "Page": page, "PageSize": 20}, timeout=12)
        response.raise_for_status()
        payload = response.json()
        if payload.get("success") is not True:
            raise ValueError("Hana notice list failed")
        rows = payload["items"]
        total = int(payload["totalCount"])
        if not isinstance(rows, list) or (not rows and received < total):
            raise ValueError("Incomplete Hana notice list")
        received += len(rows)
        notices.extend(row for row in rows if isinstance(row, dict)
                       and re.search(r"ETF 분배금 지급(?:안내|\s*\()", str(row.get("title") or ""))
                       and str(row.get("registeredDate") or "")[:10] >= (as_of - timedelta(days=445)).isoformat())
        if received >= total:
            break
    else:
        raise ValueError("Hana notice pagination exceeded")
    semaphore = asyncio.Semaphore(6)

    async def detail(row):
        seq = str(row.get("seq") or "")
        if not seq.isdigit():
            raise ValueError("Invalid Hana notice ID")
        async with semaphore:
            response = await client.get(f"{BASE}/{seq}", timeout=12)
            response.raise_for_status()
            payload = response.json()
            if payload.get("success") is not True or str(payload["data"].get("seq")) != seq:
                raise ValueError("Hana notice detail mismatch")
            return parse_notice(payload["data"], as_of)

    parsed = await asyncio.gather(*(detail(row) for row in notices), return_exceptions=True)
    for entry in parsed:
        if isinstance(entry, Exception):
            raise entry
    histories = {}
    for entries in parsed:
        for code, event in entries.items():
            histories.setdefault(code, {})[event["date"]] = event
    return {code: list(events.values()) for code, events in histories.items()}
