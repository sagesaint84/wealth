"""Rebuild public KIND evidence using an existing public stock master JSON.

Usage: python scripts/build_kind_high_dividend_snapshot.py --stock-master PATH
The master must contain code_to_name. No user portfolios are read.
"""
import argparse
from datetime import date
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import sys

import httpx

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.services.kind_proxy import kind_proxy_options

URL = "https://kind.krx.co.kr/valueup/dividend.do"


class Listing(HTMLParser):
    def __init__(self):
        super().__init__()
        self.rows, self.row, self.cell = [], None, False

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "tr":
            self.row = {}
        elif tag == "a" and self.row is not None:
            onclick = attrs.get("onclick", "")
            company = re.search(r"companysummary_open\('(\d{5})'", onclick)
            receipt = re.search(r"openDisclsViewer\('(\d{14})'", onclick)
            if company:
                self.row.update(corp=company[1], name=attrs.get("title", ""))
            if receipt:
                self.row["receipt"] = receipt[1]
        elif tag == "td" and self.row is not None:
            self.row.setdefault("cells", []).append("")
            self.cell = True

    def handle_data(self, data):
        if self.row is not None and self.cell:
            self.row["cells"][-1] += data

    def handle_endtag(self, tag):
        if tag == "td":
            self.cell = False
        if tag == "tr" and self.row is not None:
            if all(key in self.row for key in ("corp", "name", "receipt", "cells")):
                self.rows.append(self.row)
            self.row = None


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--stock-master", required=True, type=Path)
    parser.add_argument("--output", type=Path, default=Path("app/services/kind_high_dividend_snapshot.json"))
    args = parser.parse_args()
    master = json.loads(args.stock_master.read_text(encoding="utf-8"))["code_to_name"]
    result = {}
    with httpx.Client(follow_redirects=True, timeout=30, **kind_proxy_options()) as client:
        pages = 1
        for page in range(1, 1001):
            if page > pages:
                break
            response = client.get(URL, params={"method": "valueupHighDividendSub",
                "forward": "valueupHighDividend_sub", "pageIndex": page, "currentPageSize": 100})
            response.raise_for_status()
            if page == 1:
                count = re.search(r"전체\s*<em>([\d,]+)</em>", response.text)
                if not count:
                    raise RuntimeError("KIND listing count unavailable")
                pages = (int(count[1].replace(",", "")) + 99) // 100
                if not 1 <= pages <= 1000:
                    raise RuntimeError("Unexpected KIND listing size")
            listing = Listing()
            listing.feed(response.text)
            if not listing.rows:
                raise RuntimeError("Incomplete KIND listing; snapshot was not written")
            for row in listing.rows:
                code, cells, receipt = row["corp"] + "0", [v.strip() for v in row["cells"]], row["receipt"]
                if (len(cells) != 7 or not re.fullmatch(r"20\d{2}", cells[3])
                        or not cells[4].isdigit() or master.get(code, "").strip() != row["name"].strip()):
                    continue
                if code in result and receipt <= result[code]["receipt_no"]:
                    continue
                result[code] = {"status": "official_qualified", "source": "kind_high_dividend_list",
                    "source_url": URL + "?method=valueupHighDividendMain",
                    "kind_reference_url": URL + "?method=valueupHighDividendMain",
                    "receipt_no": receipt, "receipt_date": f"{receipt[:4]}-{receipt[4:6]}-{receipt[6:8]}",
                    "business_year": int(cells[3]), "fiscal_month": int(cells[4]),
                    "correction_review": "latest_kind_listing", "company_self_determination": True,
                    "wealth_inferred": False}
        # Verify the company-code mapping against KIND's exact-code filter.
        for code in ("005930", "105560", "055550", "316140", "086790"):
            response = client.get(URL, params={"method": "valueupHighDividendSub",
                "forward": "valueupHighDividend_sub", "pageIndex": 1, "currentPageSize": 100,
                "repIsuSrtCd": code})
            response.raise_for_status()
            if code not in result or result[code]["receipt_no"] not in response.text:
                raise RuntimeError("KIND code verification failed; snapshot was not written")
    args.output.write_text(json.dumps({"checked_at": date.today().isoformat(),
        "source": URL + "?method=valueupHighDividendMain", "qualifications": result},
        ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Saved {len(result)} public KIND records")


if __name__ == "__main__":
    main()
