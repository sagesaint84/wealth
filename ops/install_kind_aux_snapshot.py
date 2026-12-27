"""Validate and atomically install public PC-synced KIND auxiliary snapshots."""
from datetime import date
import json
import os
from pathlib import Path
import re
import sys
import tempfile

ROOT = Path("/docker/wealth/data/system")
SOURCE = "https://kind.krx.co.kr"
NAMES = {"kind_ipo_schedule.json", "kind_corp_master.json", "kind_etf_distributions.json"}


def validate(name, value):
    if name not in NAMES or not isinstance(value, dict) or value.get("source") != SOURCE:
        raise ValueError("invalid KIND source")
    checked = date.fromisoformat(value["checked_at"])
    if abs((date.today() - checked).days) > 1:
        raise ValueError("KIND snapshot is not current")
    if name == "kind_ipo_schedule.json":
        rows = value.get("items")
        start = date.fromisoformat(value["from_date"])
        end = date.fromisoformat(value["to_date"])
        if end != checked or (end - start).days < 300:
            raise ValueError("IPO filing window is incomplete")
        if not isinstance(rows, list) or len(rows) < 10 or any(not isinstance(row, dict)
                                                                or not row.get("company_name") for row in rows):
            raise ValueError("invalid IPO snapshot")
    elif name == "kind_corp_master.json":
        rows = value.get("items")
        if not isinstance(rows, list) or len(rows) < 1000 or any(not isinstance(row, dict)
            or not re.fullmatch(r"\d[0-9A-Z]{5}", str(row.get("stock_code") or ""))
            or not row.get("company_name") for row in rows):
            raise ValueError("invalid company master")
    else:
        rows = value.get("items")
        if not isinstance(rows, dict) or not rows or any(not re.fullmatch(r"[0-9A-Z]{6}", code)
            or not isinstance(row, dict) or row.get("status") not in
            {"ok", "no_official_filing", "no_structured_distribution"}
            or row.get("checked_at") != value["checked_at"]
            or not isinstance(row.get("events"), list)
            or any(not isinstance(event, dict) or event.get("short_code") != code
                   for event in row["events"]) for code, row in rows.items()):
            raise ValueError("invalid ETF distribution snapshot")
    return checked


def install(name, source, root=ROOT):
    value = json.loads(Path(source).read_text(encoding="utf-8"))
    checked = validate(name, value)
    target = root / name
    if target.exists():
        previous = json.loads(target.read_text(encoding="utf-8"))
        previous_checked = date.fromisoformat(previous["checked_at"])
        if checked < previous_checked:
            raise ValueError("older KIND snapshot")
        if name == "kind_corp_master.json" and len(value["items"]) < len(previous.get("items", [])) * 0.8:
            raise ValueError("company master unexpectedly shrank")
        if name == "kind_ipo_schedule.json" and len(value["items"]) < len(previous.get("items", [])) * 0.5:
            raise ValueError("IPO schedule unexpectedly shrank")
        if name == "kind_etf_distributions.json":
            value["items"] = {**previous.get("items", {}), **value["items"]}
    root.mkdir(parents=True, exist_ok=True)
    temporary = None
    try:
        with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=root,
                                         prefix=".kind-aux-", suffix=".tmp", delete=False) as stream:
            temporary = Path(stream.name)
            json.dump(value, stream, ensure_ascii=False, indent=2)
            stream.write("\n")
            stream.flush()
            os.fsync(stream.fileno())
        temporary.chmod(0o644)
        os.replace(temporary, target)
    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)
    return len(value["items"])


if __name__ == "__main__":
    if len(sys.argv) != 3:
        raise SystemExit("usage: install_kind_aux_snapshot.py NAME SOURCE")
    print(f"Installed {sys.argv[1]}: {install(sys.argv[1], sys.argv[2])} records")
