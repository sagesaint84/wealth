"""Read TIGER's public distribution table using actual payment dates."""
import asyncio
from datetime import date, timedelta
from html.parser import HTMLParser
import re
import time

import httpx

from app.services.network_policy import external_network_allowed

TIGER_URL = 'https://investments.miraeasset.com/tigeretf/ko/distribution/overall/list.ajax'
_cache: dict[tuple[str, str], tuple[float, list[dict]]] = {}


class _DistributionTable(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.rows = []
        self.row = None
        self.cell = None

    def handle_starttag(self, tag, attrs):
        if tag == 'tr':
            self.row = []
        elif tag == 'td' and self.row is not None:
            self.cell = []

    def handle_data(self, data):
        if self.cell is not None:
            self.cell.append(data)

    def handle_endtag(self, tag):
        if tag == 'td' and self.cell is not None and self.row is not None:
            self.row.append(' '.join(''.join(self.cell).split()))
            self.cell = None
        elif tag == 'tr' and self.row is not None:
            self.rows.append(self.row)
            self.row = None


def parse_tiger_history(html: str, code: str) -> list[dict]:
    parser = _DistributionTable()
    parser.feed(html)
    events = []
    for cells in parser.rows:
        # The first cell contains the ticker, followed by type, record date,
        # actual payment date, per-share distribution, tax base and yield.
        if len(cells) < 7 or not re.search(r'\(' + re.escape(code) + r'\)', cells[0]):
            continue
        try:
            date.fromisoformat(cells[2])
            paid = date.fromisoformat(cells[3])
            amount = float(cells[4].replace(',', ''))
            if 0 < amount < float('inf'):
                events.append({'date': paid.isoformat(), 'amount': amount, 'date_kind': 'payment_date'})
        except (ValueError, TypeError):
            continue
    return events


async def tiger_history(client: httpx.AsyncClient, code: str, as_of: date,
                        semaphore: asyncio.Semaphore | None = None) -> list[dict]:
    if not external_network_allowed() or not re.fullmatch(r'[0-9A-Z]{6}', code):
        return []
    key = (code, as_of.strftime('%Y-%m'))
    cached = _cache.get(key)
    if cached and time.monotonic() - cached[0] < 6 * 3600:
        return cached[1]
    start = as_of - timedelta(days=410)
    months = []
    year, month = start.year, start.month
    while (year, month) <= (as_of.year, as_of.month):
        months.append((year, month))
        month += 1
        if month == 13:
            year, month = year + 1, 1
    semaphore = semaphore or asyncio.Semaphore(4)

    async def fetch_month(year, month):
        found = []
        page = 1
        async with semaphore:
            while True:
                response = await client.get(TIGER_URL, params={
                    'q': code, 'selectYear': year, 'selectMonth': month,
                    'pageIndex': page, 'firstIndex': (page - 1) * 20, 'listCnt': 20,
                }, timeout=12)
                response.raise_for_status()
                html = response.content.decode('utf-8')
                found.extend(parse_tiger_history(html, code))
                total = re.search(r'data-tot-cnt=["\'](\d+)', html)
                if not total or page * 20 >= int(total.group(1)):
                    return found
                page += 1
                if page > 100:
                    raise ValueError('TIGER pagination limit exceeded')

    try:
        batches = await asyncio.gather(*(fetch_month(y, m) for y, m in months), return_exceptions=True)
        if any(isinstance(batch, BaseException) for batch in batches):
            return []
    except (httpx.HTTPError, UnicodeError, ValueError):
        return []
    events = {(event['date'], event['amount']): event for batch in batches for event in batch}
    result = list(events.values())
    if len(_cache) >= 512:
        _cache.clear()
    _cache[key] = (time.monotonic(), result)
    return result
