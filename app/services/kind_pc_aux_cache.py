"""Read validated, public KIND snapshots delivered by the owner's Windows PC."""
from datetime import date, datetime, timedelta
import json
import os
from pathlib import Path
import re
from zoneinfo import ZoneInfo

from app.services.financial_json import FinancialStorageError, financial_lock
from app.services.test_safety import TestSafetyError

SOURCE = "https://kind.krx.co.kr"
_CODE = re.compile(r"[0-9A-Z]{6}\Z")


def _today():
    return datetime.now(ZoneInfo("Asia/Seoul")).date()


def directory():
    root = Path(os.getenv("WEALTH_DATA_DIR", "").strip() or Path(__file__).resolve().parents[2] / "data")
    return root / "system"


def _read(name, max_age_days, day=None):
    try:
        value = json.loads((directory() / name).read_text(encoding="utf-8"))
        checked = date.fromisoformat(value["checked_at"])
        if not 0 <= ((day or _today()) - checked).days <= max_age_days or value.get("source") != SOURCE:
            return None
        return value
    except (OSError, ValueError, KeyError, TypeError):
        return None


def ipo_schedule(from_date, to_date, *, day=None):
    value = _read("kind_ipo_schedule.json", 2, day=day)
    if value is None or not isinstance(value.get("items"), list):
        return None
    try:
        requested_from = date.fromisoformat(from_date)
        requested_to = date.fromisoformat(to_date)
        covered_from = date.fromisoformat(value["from_date"])
        covered_to = date.fromisoformat(value["to_date"])
    except (ValueError, KeyError, TypeError):
        return None
    if requested_from < covered_from - timedelta(days=2) or requested_to > covered_to + timedelta(days=2):
        return None
    if any(not isinstance(item, dict) or not item.get("company_name") for item in value["items"]):
        return None
    return list(value["items"])


def corp_master(*, day=None):
    value = _read("kind_corp_master.json", 14, day=day)
    if value is None or not isinstance(value.get("items"), list) or len(value["items"]) < 1000:
        return None
    if any(not isinstance(row, dict) or not re.fullmatch(r"\d[0-9A-Z]{5}", str(row.get("stock_code") or ""))
           or not row.get("company_name") for row in value["items"]):
        return None
    return list(value["items"])


def etf_events(code, *, day=None):
    if not _CODE.fullmatch(str(code)):
        return None
    value = _read("kind_etf_distributions.json", 2, day=day)
    if value is None or not isinstance(value.get("items"), dict):
        return None
    row = value["items"].get(code)
    if not isinstance(row, dict) or row.get("status") not in {"ok", "no_official_filing", "no_structured_distribution"}:
        return None
    try:
        row_checked = date.fromisoformat(row["checked_at"])
        if not 0 <= ((day or _today()) - row_checked).days <= 2:
            return None
    except (KeyError, TypeError, ValueError):
        return None
    if not isinstance(row.get("events"), list) or any(not isinstance(event, dict)
                                                      or event.get("short_code") != code for event in row["events"]):
        return None
    return {**row, "events": [dict(event) for event in row["events"]], "cached": True,
            "cache_source": "pc_kind_snapshot", "snapshot_checked_at": value["checked_at"]}


def remember_etf_code(code):
    """Keep only public ETF codes; never export a position, owner or account."""
    if not _CODE.fullmatch(str(code)):
        return
    path = directory() / "kind_etf_requested_codes.json"
    try:
        with financial_lock(path):
            try:
                value = json.loads(path.read_text(encoding="utf-8"))
                codes = value.get("codes", []) if isinstance(value, dict) else []
            except (OSError, ValueError):
                codes = []
            selected = {item for item in codes if isinstance(item, str) and _CODE.fullmatch(item)}
            selected.add(code)
            if len(selected) > 500:
                selected = set(sorted(selected)[:500])
            from app.services.secure_files import atomic_write_private_json
            atomic_write_private_json(path, {"codes": sorted(selected)})
    except (OSError, ValueError, FinancialStorageError, TestSafetyError):
        return
