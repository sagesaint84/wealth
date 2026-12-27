"""Read the exchange's official high-dividend company listing by exact stock code."""
import asyncio
from datetime import date
from html.parser import HTMLParser
import json
from pathlib import Path
import re

import httpx

KIND_LIST_URL = "https://kind.krx.co.kr/valueup/dividend.do"


def recent_kind_snapshot(codes, *, as_of):
    """Return only positive, recent official-list records when live KIND fails."""
    try:
        snapshot = json.loads(Path(__file__).with_name("kind_high_dividend_snapshot.json").read_text(encoding="utf-8"))
        checked = date.fromisoformat(snapshot["checked_at"])
        if not 0 <= (as_of - checked).days <= 30:
            return {}
        return {code: {**snapshot["qualifications"][code], "snapshot_checked_at": checked.isoformat(),
                       "live_lookup_failed": True}
                for code in codes if code in snapshot["qualifications"]
                and snapshot["qualifications"][code]["receipt_date"] <= as_of.isoformat()}
    except (OSError, ValueError, KeyError, TypeError):
        return {}


class _ListingParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.rows = []
        self.cells = None
        self.cell = None
        self.receipts = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "tr":
            self.cells, self.receipts = [], []
        elif tag == "td" and self.cells is not None:
            self.cell = []
        elif tag == "a" and self.cells is not None:
            match = re.search(r"openDisclsViewer\('([0-9]{14})'", attrs.get("onclick", ""))
            if match:
                self.receipts.append(match.group(1))

    def handle_data(self, data):
        if self.cell is not None:
            self.cell.append(data)

    def handle_endtag(self, tag):
        if tag == "td" and self.cell is not None:
            self.cells.append(" ".join(self.cell).strip())
            self.cell = None
        elif tag == "tr" and self.cells is not None:
            if len(self.cells) == 7 and len(self.receipts) == 1 and re.fullmatch(r"20\d{2}", self.cells[3]):
                fiscal_month = int(self.cells[4]) if self.cells[4].isdigit() else None
                self.rows.append((self.receipts[0], int(self.cells[3]), fiscal_month))
            self.cells, self.cell = None, None


def parse_kind_listing(html):
    parser = _ListingParser()
    parser.feed(html)
    return max(parser.rows, default=None, key=lambda row: row[0])


async def fetch_kind_qualifications(codes, *, as_of, client=None):
    """Only positive rows from the exact-code filtered official list are evidence."""
    result, _ = await fetch_kind_qualifications_with_status(codes, as_of=as_of, client=client)
    return result


async def fetch_kind_qualifications_with_status(codes, *, as_of, client=None):
    own = client is None
    http = client or httpx.AsyncClient(follow_redirects=True, timeout=5,
        headers={"User-Agent": "Mozilla/5.0", "Accept": "text/html,*/*", "Accept-Language": "ko-KR,ko;q=0.9"})
    result = {}
    checked, failed = set(), set()
    try:
        # The listing accepts GET directly. Avoid making the entire lookup
        # depend on a separate session page or an outbound POST request.
        semaphore = asyncio.Semaphore(5)

        async def fetch(code):
            async with semaphore:
                try:
                    params = {
                        "method": "valueupHighDividendSub", "forward": "valueupHighDividend_sub",
                        "pageIndex": "1", "currentPageSize": "100", "repIsuSrtCd": code,
                    }
                    headers = {"Referer": KIND_LIST_URL + "?method=valueupHighDividendMain",
                               "X-Requested-With": "XMLHttpRequest"}
                    try:
                        response = await http.get(KIND_LIST_URL, params=params, headers=headers)
                        response.raise_for_status()
                        valid = 'list type-00' in response.text
                    except httpx.HTTPError:
                        valid = False
                    if not valid:
                        response = await http.post(KIND_LIST_URL, data=params, headers=headers)
                        response.raise_for_status()
                    if 'list type-00' not in response.text:
                        failed.add(code)
                        return
                    row = parse_kind_listing(response.text)
                    checked.add(code)
                    if not row:
                        return
                    receipt, year, fiscal_month = row
                    published = receipt[:4] + "-" + receipt[4:6] + "-" + receipt[6:8]
                    if published > as_of.isoformat():
                        return
                    result[code] = {"status": "official_qualified", "label": "공식 공시 · 고배당기업 해당",
                        "source": "kind_high_dividend_list", "source_url": KIND_LIST_URL + "?method=valueupHighDividendMain",
                        "kind_reference_url": KIND_LIST_URL + "?method=valueupHighDividendMain",
                        "receipt_no": receipt, "receipt_date": published, "business_year": year,
                        "fiscal_month": fiscal_month,
                        "correction_review": "latest_kind_listing", "company_self_determination": True,
                        "wealth_inferred": False}
                except (httpx.HTTPError, ValueError):
                    failed.add(code)
                    return
        tasks = [asyncio.create_task(fetch(code)) for code in codes if re.fullmatch(r"\d[0-9A-Z]{5}", code)]
        if tasks:
            done, pending = await asyncio.wait(tasks, timeout=8)
            for task in pending:
                task.cancel()
            await asyncio.gather(*tasks, return_exceptions=True)
            failed.update(code for code in codes if code not in checked)
    except httpx.HTTPError:
        failed.update(codes)
    finally:
        if own:
            await http.aclose()
    return result, {"checked": len(checked), "failed": len(failed), "qualified": len(result),
                    "checked_codes": sorted(checked)}
