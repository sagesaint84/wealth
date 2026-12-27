"""Validate a PC-generated public KIND snapshot before publishing it to app data."""
import argparse
from datetime import date
import json
import os
from pathlib import Path
import re
import tempfile

TARGET = Path("/docker/wealth/data/system/kind_high_dividend_snapshot.json")
SOURCE_URL = "https://kind.krx.co.kr/valueup/dividend.do?method=valueupHighDividendMain"


def validate(path, *, require_recent=True):
    document = json.loads(Path(path).read_text(encoding="utf-8"))
    checked = date.fromisoformat(document["checked_at"])
    if (require_recent and abs((date.today() - checked).days) > 1) or document.get("source") != SOURCE_URL:
        raise ValueError("snapshot date or source is invalid")
    rows = document["qualifications"]
    if not isinstance(rows, dict) or len(rows) < 100:
        raise ValueError("snapshot is incomplete")
    for code, row in rows.items():
        if (not re.fullmatch(r"\d[0-9A-Z]{5}", code) or not isinstance(row, dict)
                or row.get("status") != "official_qualified"
                or row.get("source") != "kind_high_dividend_list"
                or row.get("source_url") != SOURCE_URL
                or not re.fullmatch(r"\d{14}", str(row.get("receipt_no") or ""))
                or row.get("receipt_date") != "-".join((row["receipt_no"][:4], row["receipt_no"][4:6], row["receipt_no"][6:8]))
                or not isinstance(row.get("business_year"), int)
                or row.get("fiscal_month") not in range(1, 13)):
            raise ValueError("invalid qualification: " + code)
    return document, checked, len(rows)


def install(source, target=TARGET):
    document, checked, count = validate(source)
    if target.exists():
        _, previous_checked, previous_count = validate(target, require_recent=False)
        if checked < previous_checked or count < previous_count * 0.8:
            raise ValueError("snapshot is older or unexpectedly smaller than the installed version")
    target.parent.mkdir(parents=True, exist_ok=True)
    temporary = None
    try:
        with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=target.parent,
                                         prefix=".kind-", suffix=".tmp", delete=False) as stream:
            temporary = Path(stream.name)
            json.dump(document, stream, ensure_ascii=False, indent=2)
            stream.write("\n")
            stream.flush()
            os.fsync(stream.fileno())
        temporary.chmod(0o644)
        os.replace(temporary, target)
    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)
    return count


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("source", type=Path)
    args = parser.parse_args()
    print(f"Installed {install(args.source)} KIND qualifications")
