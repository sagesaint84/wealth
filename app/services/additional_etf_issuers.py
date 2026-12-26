"""Official KIWOOM, PLUS and WON ETF payment tables."""
from datetime import date
import re
from html import unescape

import httpx

from app.services.etf_kind_distributions import _RowsParser

KIWOOM = "https://www.kiwoometf.com/service/etf/KO02010200M"
PLUS = "https://www.plusetf.co.kr/product/detail"
WON_LIST = "https://www.wooriam.kr/investment/etf-list"
WON_BASE = "https://www.wooriam.kr/investment/etf-view/"
# PLUS uses an internal product number, distinct from the KRX ticker.
PLUS_PRODUCTS = {"449450": "006192"}


def _paid_date(value):
    match = re.fullmatch(r"\s*(\d{4})[.\-/](\d{1,2})[.\-/](\d{1,2})\s*\.?", value)
    if not match:
        return None
    try:
        return date(*(int(part) for part in match.groups()))
    except ValueError:
        return None


def parse_payment_table(html, as_of, source_url):
    parser = _RowsParser()
    parser.feed(html)
    columns = None
    events = {}
    for row in parser.rows:
        cells = row["cells"]
        labels = [re.sub(r"\s+", "", cell) for cell in cells]
        payment = next((i for i, label in enumerate(labels)
                        if label in ("분배금지급일", "실지급일")), None)
        amount = next((i for i, label in enumerate(labels)
                       if label in ("주당분배금", "주당분배금액(원)", "분배금(원)")), None)
        if payment is not None and amount is not None:
            columns = payment, amount
            continue
        if not columns or max(columns) >= len(cells):
            continue
        paid = _paid_date(cells[columns[0]])
        raw = cells[columns[1]].replace(",", "").strip()
        if not paid or not re.fullmatch(r"\d+(?:\.\d+)?", raw):
            continue
        value = float(raw)
        if value <= 0 or not 0 <= (as_of - paid).days <= 400:
            continue
        events[paid] = {"date": paid.isoformat(), "amount": value,
                        "date_kind": "payment_date", "source_url": source_url}
    return list(events.values())


def won_products(html):
    products = {}
    for match in re.finditer(r'<a\b[^>]*href="etf-view/([A-Za-z0-9]+)"[^>]*>(.*?)</a>', html, re.S):
        title = re.search(r'<h2\b[^>]*>(.*?)</h2>', match[2], re.S)
        if title:
            code = re.search(r'\(([0-9A-Z]{6})\)', unescape(re.sub(r"<[^>]+>", "", title[1])))
            if code:
                products[code[1]] = match[1]
    return products


async def fetch_kiwoom(client: httpx.AsyncClient, code, as_of):
    response = await client.get(KIWOOM, params={"gcode": code}, timeout=12)
    response.raise_for_status()
    html = response.text
    if not re.search(r'class="fund-code"[^>]*>\s*\(종목코드\s*:\s*' + re.escape(code) + r'\s*\)', html):
        return []
    return parse_payment_table(html, as_of, str(response.url))


async def fetch_plus(client: httpx.AsyncClient, code, as_of):
    product = PLUS_PRODUCTS.get(code)
    if not product:
        return []
    response = await client.get(PLUS, params={"n": product}, timeout=12)
    response.raise_for_status()
    # Redirects to the home page and unidentifiable pages cannot supply data.
    if response.url.path.rstrip("/") != "/product/detail" or not re.search(
            r'>\s*' + re.escape(code) + r'\s*<', response.text):
        return []
    return parse_payment_table(response.text, as_of, str(response.url))


async def fetch_won(client: httpx.AsyncClient, code, as_of, products):
    uid = products.get(code)
    if not uid:
        return []
    response = await client.get(WON_BASE + uid, timeout=12)
    response.raise_for_status()
    html = response.text
    if not re.search(r'<h1\b[^>]*>[^<]*\(' + re.escape(code) + r'\)\s*</h1>', html):
        return []
    return parse_payment_table(html, as_of, str(response.url))
